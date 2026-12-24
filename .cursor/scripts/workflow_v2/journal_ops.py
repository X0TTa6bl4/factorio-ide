"""CLI-операции журнала: next, resume, step-start, step-complete, approve (WF-03)."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

from .config import evaluate_config, load_config_file
from .envelope import response_envelope, validate_capabilities_shape
from .journal import (
    accept_pending_summary,
    apply_event_projection,
    build_stand_task_in_progress_body,
    clear_counter_intent,
    event_projection_satisfied,
    find_event_by_request_id,
    find_planned_task_in_epic,
    format_frontmatter,
    load_journal_events,
    load_state,
    next_assignment_id,
    parse_frontmatter,
    publish_event,
    queue_blocked_ambiguous,
    queue_dir_for_epic,
    queue_lock,
    replay_from_journal,
    request_digest,
    resolve_epic_dir,
    restore_snapshot_from_event,
    save_state,
    step_path_for_task,
    utc_now_iso,
    write_files_atomic,
    yaml_ambiguous,
)
from .json_strict import JsonStrictError
from .paths import resolve_inside_root
from .postings import evaluate_draft_admission
from .revision import content_revision_digest_for_path
from .workflow import (
    assignment_for_focus,
    clear_blocked_on_resume,
    evaluate_transition_gate,
    find_focus_task,
    handle_close_intent,
    handle_new_launch_intent,
    next_assignment_response,
)

STAND_HANDLER = (
    ".cursor/tasks/9001-epic-_-workflow-stand/media/0000/tests/fixtures/test-event-handler.json"
)
ADMISSION = (
    ".cursor/tasks/9001-epic-_-workflow-stand/media/0000/tests/fixtures/admission-fixed.json"
)


def _epic_context(
    root: Path,
    epic_id: str | None,
) -> tuple[Path, Path, Path] | None:
    if not epic_id:
        return None
    epic_dir = resolve_epic_dir(root, epic_id)
    if epic_dir is None:
        return None
    queue_dir = queue_dir_for_epic(epic_dir)
    return root, epic_dir, queue_dir


def _replay_or_mismatch(
    queue_dir: Path,
    *,
    request_id: str,
    op: str,
    payload: dict[str, Any],
    extra: dict[str, Any] | None = None,
) -> dict[str, Any] | None:
    digest = request_digest(op, payload, extra)
    replay = replay_from_journal(queue_dir=queue_dir, request_id=request_id, digest=digest)
    if replay is not None:
        return replay
    ev, _stored = find_event_by_request_id(queue_dir, request_id)
    if ev is not None:
        expected = ev.get("requestDigest")
        if isinstance(expected, str) and expected != digest:
            return response_envelope(
                status="DENIED",
                reason="request_id_mismatch",
                seq=int(load_state(queue_dir).get("seq") or 0),
                next_ops=[],
            )
    return None


def handle_next(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor != "orchestrator":
        return response_envelope(status="DENIED", reason="next_denied", next_ops=[])

    ctx = _epic_context(root, epic_id)
    if ctx is None:
        return response_envelope(status="INVALID", reason="request_epic", next_ops=["next"])

    _root, epic_dir, queue_dir = ctx

    extra = {"epic": epic_id}
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)

        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="next", payload=payload, extra=extra
        )
        if isinstance(replay, dict):
            if replay.get("status"):
                return replay
            return replay  # pragma: no cover

        if queue_blocked_ambiguous(root, epic_dir, queue_dir):
            return response_envelope(
                status="BLOCKED",
                reason="ambiguous",
                seq=seq,
                next_ops=["resume"],
            )

        gate = evaluate_transition_gate(
            root,
            epic_dir,
            queue_dir,
            state,
            seq=seq,
            config_path=payload.get("configPath") if isinstance(payload.get("configPath"), str) else None,
            extra_payload=payload,
        )
        if gate is not None:
            return gate

        active = state.get("assignment")
        if active and expected_seq is not None and expected_seq == seq:
            return response_envelope(
                status="WAIT",
                reason="active",
                seq=seq,
                data={
                    "assignment": active,
                    "launch": state.get("launch") or payload.get("launch"),
                },
                next_ops=["resume"],
            )

        focus = find_focus_task(epic_dir, queue_dir)
        if focus is not None:
            task_num, task_root, workflow, task_status = focus
            if workflow == "STRICT" and task_status == "in-progress":
                launch = payload.get("launch") or state.get("launch") or "L1"
                assignment = next_assignment_id(state, offset=1)
                phase, step, role = assignment_for_focus(
                    workflow, status=task_status, task=task_num, epic_dir=epic_dir
                )
                new_seq = seq + 1
                extra = {"epic": epic_id}
                event = {
                    "schema": 1,
                    "seq": new_seq,
                    "requestId": request_id,
                    "requestDigest": request_digest("next", payload, extra),
                    "actor": actor,
                    "timestamp": utc_now_iso(),
                    "kind": "next",
                    "scope": {"task": task_num, "step": step},
                    "handlerPath": STAND_HANDLER,
                    "admissionPath": ADMISSION,
                    "prevSeq": seq if seq > 0 else None,
                    "result": {"status": "accepted", "phase": phase},
                }
                response = next_assignment_response(
                    seq=new_seq,
                    assignment=assignment,
                    launch=str(launch),
                    phase=phase,
                    step=step,
                    role=role,
                )
                try:
                    publish_event(queue_dir, event=event, response=response)
                except OSError:
                    return response_envelope(
                        status="ERROR",
                        reason="event_publish_failed",
                        seq=seq,
                        next_ops=[],
                    )
                state["seq"] = new_seq
                state["launch"] = launch
                state["assignment"] = assignment
                save_state(queue_dir, state)
                return response

        if expected_seq is not None and expected_seq != seq:
            return response_envelope(
                status="DENIED",
                reason="seq_mismatch",
                seq=seq,
                data={"assignment": next_assignment_id(state, offset=2), "launch": payload.get("launch")},
                next_ops=[],
            )

        if active:
            return response_envelope(
                status="WAIT",
                reason="active",
                seq=seq,
                data={
                    "assignment": active,
                    "launch": state.get("launch") or payload.get("launch"),
                },
                next_ops=["resume"],
            )

        planned = find_planned_task_in_epic(epic_dir)
        if planned is None:
            if active:
                return response_envelope(
                    status="WAIT",
                    reason="active",
                    seq=seq,
                    data={
                        "assignment": active,
                        "launch": state.get("launch") or payload.get("launch"),
                    },
                    next_ops=["resume"],
                )
            if expected_seq is not None and expected_seq != seq:
                return response_envelope(
                    status="DENIED",
                    reason="seq_mismatch",
                    seq=seq,
                    data={
                        "assignment": next_assignment_id(state, offset=2),
                        "launch": payload.get("launch"),
                    },
                    next_ops=[],
                )
            return response_envelope(
                status="BLOCKED",
                reason="ambiguous",
                seq=seq,
                next_ops=["resume"],
            )
        task_num, task_root, step_path = planned

        launch = payload.get("launch") or "L1"
        assignment = next_assignment_id(state, offset=1)

        # Подготовка проекции до публикации события
        prepared: dict[Path, str] = {}
        old_task = task_root.read_text(encoding="utf-8")
        prepared[task_root] = build_stand_task_in_progress_body(old_task)

        config_path = payload.get("configPath")
        capabilities = payload.get("capabilities")
        if isinstance(config_path, str) and isinstance(capabilities, dict):
            cap_err = validate_capabilities_shape(capabilities)
            if cap_err is None:
                resolved_cfg = resolve_inside_root(root, config_path)
                if resolved_cfg and resolved_cfg.is_file():
                    try:
                        config = load_config_file(resolved_cfg)
                        evaluate_config(actor=actor, config=config, capabilities=capabilities)
                    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
                        pass

        new_seq = seq + 1
        event: dict[str, Any] = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("next", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "next",
            "scope": {"task": task_num, "step": "0100"},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {"status": "accepted"},
        }

        response = response_envelope(
            status="OK",
            reason="reserved",
            seq=new_seq,
            data={"assignment": assignment, "launch": launch, "replay": False},
            next_ops=[],
        )

        try:
            publish_event(queue_dir, event=event, response=response)
        except OSError:
            events_dir = queue_dir / "events"
            try:
                if events_dir.is_dir():
                    old_mode = events_dir.stat().st_mode
                    try:
                        events_dir.chmod(old_mode | 0o200)
                    except OSError:
                        pass
                    for path in list(events_dir.iterdir()):
                        if path.is_file() and request_id in path.name:
                            path.unlink(missing_ok=True)
                    try:
                        events_dir.chmod(old_mode)
                    except OSError:
                        pass
            except OSError:
                pass
            return response_envelope(
                status="ERROR",
                reason="event_publish_failed",
                seq=seq,
                next_ops=[],
            )

        write_files_atomic(prepared)
        state["seq"] = new_seq
        state["launch"] = launch
        state["assignment"] = assignment
        state["revision"] = date.today().isoformat()
        save_state(queue_dir, state)
        return response


def handle_step_start(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    step_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor != "executor":
        return response_envelope(status="DENIED", reason="step_denied", next_ops=[])
    ctx = _epic_context(root, epic_id)
    if ctx is None or not task_id:
        return response_envelope(status="INVALID", reason="request_task", next_ops=[])

    _root, epic_dir, queue_dir = ctx
    step = step_id or payload.get("step") or "0100"
    extra = {"epic": epic_id, "task": task_id, "step": step}

    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)

        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="step-start", payload=payload, extra=extra
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay

        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])

        if queue_blocked_ambiguous(root, epic_dir, queue_dir):
            return response_envelope(status="BLOCKED", reason="ambiguous", seq=seq, next_ops=["resume"])

        path_rel = payload.get("path")
        if isinstance(path_rel, str):
            step_path = resolve_inside_root(root, path_rel)
            if step_path is None or not step_path.is_file():
                return response_envelope(status="INVALID", reason="step_path", seq=seq, next_ops=[])
        else:
            step_path = step_path_for_task(epic_dir, task_id, str(step))
            if step_path is None:
                return response_envelope(status="INVALID", reason="step_path", seq=seq, next_ops=[])

        revision = payload.get("revision")
        if isinstance(revision, str):
            rel = str(step_path.relative_to(root))
            expected = content_revision_digest_for_path(root, rel) or "stand-admission-v1"
            if revision != expected:
                return response_envelope(status="DENIED", reason="revision_mismatch", seq=seq, next_ops=[])

        prepared: dict[Path, str] = {}
        text = step_path.read_text(encoding="utf-8")
        fm, body, closed = parse_frontmatter(text)
        if not closed or yaml_ambiguous(text):
            return response_envelope(status="BLOCKED", reason="ambiguous", seq=seq, next_ops=["resume"])
        key_order = list(fm.keys())
        fm["status"] = "in-progress"
        fm["updated"] = date.today().isoformat()
        if "updated" not in key_order:
            key_order.append("updated")
        prepared[step_path] = format_frontmatter(fm, key_order) + body

        new_seq = seq + 1
        event = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("step-start", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "step-start",
            "scope": {"task": task_id, "step": step},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {"status": "accepted"},
        }
        response = response_envelope(
            status="OK",
            reason="accepted",
            seq=new_seq,
            data={"replay": False},
            next_ops=[],
        )
        try:
            publish_event(queue_dir, event=event, response=response)
        except OSError:
            return response_envelope(status="ERROR", reason="event_publish_failed", seq=seq, next_ops=[])
        write_files_atomic(prepared)
        state["seq"] = new_seq
        save_state(queue_dir, state)
        return response


def handle_step_complete(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    step_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor != "executor":
        return response_envelope(status="DENIED", reason="step_denied", next_ops=[])
    ctx = _epic_context(root, epic_id)
    if ctx is None or not task_id:
        return response_envelope(status="INVALID", reason="request_task", next_ops=[])

    _root, epic_dir, queue_dir = ctx
    state_pre = load_state(queue_dir)
    seq_pre = int(state_pre.get("seq") or 0)
    evidence = payload.get("evidence")
    if not evidence:
        return response_envelope(
            status="INVALID",
            reason="missing_evidence",
            seq=seq_pre,
            next_ops=["step-complete"],
        )
    step = step_id or payload.get("step") or "0100"
    extra = {"epic": epic_id, "task": task_id, "step": step}

    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)

        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="step-complete", payload=payload, extra=extra
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay

        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])

        if queue_blocked_ambiguous(root, epic_dir, queue_dir):
            return response_envelope(status="BLOCKED", reason="ambiguous", seq=seq, next_ops=["resume"])

        new_seq = seq + 1
        event = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("step-complete", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "step-complete",
            "scope": {"task": task_id, "step": step},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {"status": "accepted", "evidence": True},
        }
        response = response_envelope(
            status="OK",
            reason="accepted",
            seq=new_seq,
            data={"replay": False},
            next_ops=[],
        )
        try:
            publish_event(queue_dir, event=event, response=response)
        except OSError:
            return response_envelope(status="ERROR", reason="event_publish_failed", seq=seq, next_ops=[])

        apply_event_projection(root, epic_dir, event)
        state["seq"] = new_seq
        save_state(queue_dir, state)
        return response


def handle_resume(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor != "orchestrator":
        return response_envelope(status="DENIED", reason="resume_denied", next_ops=[])

    queue_rel = payload.get("queuePath")
    if isinstance(queue_rel, str):
        queue_resolved = resolve_inside_root(root, queue_rel)
        if queue_resolved is None:
            return response_envelope(status="INVALID", reason="queue_path", next_ops=["resume"])
        queue_dir = queue_resolved
        epic_dir = queue_dir.parent.parent
    else:
        ctx = _epic_context(root, epic_id)
        if ctx is None:
            return response_envelope(status="INVALID", reason="request_epic", next_ops=["resume"])
        _root, epic_dir, queue_dir = ctx

    action = str(payload.get("action") or "recover")
    extra = {"epic": epic_id, "action": action}

    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)

        replay = replay_from_journal(
            queue_dir=queue_dir,
            request_id=request_id,
            digest=request_digest("resume", payload, extra),
        )
        if replay is not None:
            return replay

        ev_existing, _ = find_event_by_request_id(queue_dir, request_id)
        if ev_existing is not None:
            return response_envelope(
                status="DENIED",
                reason="request_id_mismatch",
                seq=seq,
                next_ops=[],
            )

        events: list[dict[str, Any]] = []
        err: str | None = None
        if action != "accept-summary":
            events, err = load_journal_events(queue_dir)
            if err:
                return response_envelope(
                    status="BLOCKED",
                    reason="ambiguous",
                    seq=seq,
                    next_ops=[],
                )
        else:
            loaded, load_err = load_journal_events(queue_dir)
            events = loaded
            if load_err:
                err = load_err

        if action == "accept-summary":
            if expected_seq is not None and expected_seq != seq:
                return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
            summary_rel = payload.get("summaryPath")
            if not isinstance(summary_rel, str):
                for child in epic_dir.iterdir():
                    candidate = child / "media" / "pending-summary.json"
                    if candidate.is_file():
                        summary_rel = str(candidate.relative_to(root))
                        break
            if not isinstance(summary_rel, str):
                return response_envelope(status="BLOCKED", reason="ambiguous", seq=seq, next_ops=[])
            applied = 0
            if accept_pending_summary(root, queue_dir, summary_rel):
                applied = 1
            state = load_state(queue_dir)
            replay_flag = applied == 0 and bool(state.get("summaryRegistered"))
            return response_envelope(
                status="OK",
                reason="recovered",
                seq=int(state.get("seq") or seq),
                data={"eventsApplied": applied, "replay": replay_flag},
                next_ops=[],
            )

        if action == "restore-snapshot":
            snap_digest = None
            for ev in reversed(events):
                if ev.get("kind") == "config-snapshot":
                    snap_digest = restore_snapshot_from_event(root, ev)
                    break
            if snap_digest is None:
                return response_envelope(status="BLOCKED", reason="ambiguous", seq=seq, next_ops=[])
            return response_envelope(
                status="OK",
                reason="recovered",
                seq=seq,
                data={"digest": snap_digest, "snapshotDigest": snap_digest, "replay": False},
                next_ops=[],
            )

        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])

        applied = 0
        for ev in events:
            if ev.get("kind") not in ("next", "task-start", "step-start", "step-complete"):
                continue
            if not event_projection_satisfied(epic_dir, ev):
                apply_event_projection(root, epic_dir, ev)
                applied += 1

        for ev in events:
            if ev.get("kind") not in ("next", "task-start", "step-start", "step-complete"):
                continue
            if not event_projection_satisfied(epic_dir, ev):
                return response_envelope(
                    status="BLOCKED",
                    reason="ambiguous",
                    seq=seq,
                    next_ops=[],
                )

        clear_counter_intent(queue_dir)

        state = load_state(queue_dir)
        state = clear_blocked_on_resume(state, None)
        save_state(queue_dir, state)

        replay_flag = applied == 0 and bool(events)
        return response_envelope(
            status="OK",
            reason="recovered",
            seq=seq,
            data={"eventsApplied": applied, "replay": replay_flag},
            next_ops=[],
        )


def handle_approve(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor != "senior":
        return response_envelope(status="DENIED", reason="approve_denied", next_ops=[])
    path = payload.get("path")
    decision_path = payload.get("decisionPath")
    if not isinstance(path, str) or not isinstance(decision_path, str):
        return response_envelope(status="INVALID", reason="approve_payload", next_ops=["approve"])

    resolved_decision = resolve_inside_root(root, decision_path)
    if resolved_decision is None or not resolved_decision.is_file():
        return response_envelope(status="INVALID", reason="approve_path", next_ops=["approve"])
    try:
        decision = json.loads(resolved_decision.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return response_envelope(status="INVALID", reason="approve_path", next_ops=["approve"])

    admission = evaluate_draft_admission(root, path, decision_path, decision)
    if not admission.get("allowed"):
        return response_envelope(
            status="FAILED",
            reason="admission_denied",
            data={"violations": admission.get("violations") or []},
            next_ops=[],
        )

    ctx = _epic_context(root, epic_id)
    seq = 0
    if ctx is not None:
        _root, _epic_dir, queue_dir = ctx
        with queue_lock(queue_dir):
            state = load_state(queue_dir)
            seq = int(state.get("seq") or 0)
    return response_envelope(
        status="OK",
        reason="accepted",
        seq=seq,
        data={"replay": False},
        next_ops=[],
    )


def handle_close(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    ctx = _epic_context(root, epic_id)
    if ctx is None:
        return response_envelope(status="INVALID", reason="request_epic", next_ops=["close"])
    _root, epic_dir, queue_dir = ctx
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)
        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="close", payload=payload, extra={"epic": epic_id, "task": task_id}
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay
        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
        return handle_close_intent(
            root, epic_dir, queue_dir, actor=actor, task_id=task_id, seq=seq, payload=payload
        )


def handle_new_launch(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    ctx = _epic_context(root, epic_id)
    if ctx is None:
        return response_envelope(status="INVALID", reason="request_epic", next_ops=["new-launch"])
    _root, epic_dir, queue_dir = ctx
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)
        replay = replay_from_journal(
            queue_dir=queue_dir,
            request_id=request_id,
            digest=request_digest("new-launch", payload, {"epic": epic_id}),
        )
        if replay is not None:
            return replay
        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
        return handle_new_launch_intent(
            queue_dir, actor=actor, seq=seq, state=state, payload=payload, root=root
        )