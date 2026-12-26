"""CLI-операции журнала: next, resume, step-start, step-complete, approve (WF-03)."""

from __future__ import annotations

import json
import subprocess
from datetime import date
from pathlib import Path
from typing import Any

from .config import evaluate_config, load_config_file
from . import architecture, close_git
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
    task_root_for_number,
    utc_now_iso,
    write_files_atomic,
    yaml_ambiguous,
)
from .json_strict import JsonStrictError
from .paths import resolve_inside_root
from .postings import evaluate_draft_admission
from .revision import content_revision_digest_for_path
from .lifecycle import (
    apply_submit_admissions,
    build_review_budget_event,
    decision_digest,
    digest_bytes,
    prepare_planned_next,
    rebuild_state_from_journal,
    review_admission_keys,
    validate_review_submission,
)
from .review import DEFAULT_LIMITS, apply_budget_event, merge_open_findings
from .assignments import (
    assignment_response,
    build_assignment_package,
    evaluate_assignment_config,
    standard_assignment_intent,
    strict_phase_after_gate,
    validate_register_against_package,
    wait_active_response,
    apply_register,
    deny_reuse_previous_chat,
    recover_chat_assignment,
)
from .workflow import (
    _admissions,
    _task_dirs,
    assignment_for_focus,
    clear_blocked_on_resume,
    evaluate_transition_gate,
    find_focus_task,
    handle_close_intent,
    close_inputs,
    reviewed_paths,
    handle_new_launch_intent,
    next_assignment_response,
)

STAND_HANDLER = (
    ".cursor/tasks/9001-epic-_-workflow-stand/media/0000/tests/fixtures/test-event-handler.json"
)
ADMISSION = (
    ".cursor/tasks/9001-epic-_-workflow-stand/media/0000/tests/fixtures/admission-fixed.json"
)


def _assignment_profile(state: dict[str, Any], task: str) -> dict[str, Any] | None:
    profiles = state.get("assignmentProfiles")
    if not isinstance(profiles, dict):
        return None
    prof = profiles.get(task)
    return prof if isinstance(prof, dict) else None


def _resolve_phase_step_role(
    state: dict[str, Any],
    *,
    workflow: str,
    task_status: str,
    task: str,
    epic_dir: Path,
) -> tuple[str, str, str, str]:
    if workflow == "STRICT" and task_status == "in-progress":
        intent = strict_phase_after_gate(state, task=task)
        if intent is not None:
            return intent
    if workflow == "LIGHT" and task_status == "in-progress":
        adm = _admissions(state, task)
        if adm.get("lightEvidence") and not adm.get("combinedReviewPass"):
            step = str(adm.get("returnedStep") or "0100")
            return "REVIEW_COMBINED", step, "reviewer", "REVIEW_COMBINED"
    if workflow == "STANDARD":
        task_root = task_root_for_number(epic_dir, task)
        intent = standard_assignment_intent(
            state, task=task, task_status=task_status, task_root=task_root
        )
        if intent is not None:
            return intent
    phase, step, role = assignment_for_focus(workflow, status=task_status, task=task, epic_dir=epic_dir)
    return phase, step, role, "EXECUTE"


def _config_for_assignment(
    root: Path,
    state: dict[str, Any],
    *,
    launch: str,
    payload: dict[str, Any],
) -> tuple[str | None, str | None, dict[str, Any] | None, list[str]]:
    bound = state.get("configBinding")
    if (
        isinstance(bound, dict)
        and bound.get("launch") == launch
        and isinstance(bound.get("digest"), str)
        and isinstance(bound.get("snapshot"), dict)
        and payload.get("resumeConfig") is not False
    ):
        return bound["digest"], None, bound["snapshot"], []
    config_path = payload.get("configPath") if isinstance(payload.get("configPath"), str) else None
    capabilities = payload.get("capabilities") if isinstance(payload.get("capabilities"), dict) else None
    return evaluate_assignment_config(root, config_path=config_path, capabilities=capabilities)


def _issue_reserved_assignment(
    root: Path,
    queue_dir: Path,
    state: dict[str, Any],
    *,
    epic_id: str | None,
    request_id: str,
    seq: int,
    payload: dict[str, Any],
    task_num: str,
    task_root: Path,
    workflow: str,
    task_status: str,
    epic_dir: Path,
) -> tuple[dict[str, Any], dict[str, Any]]:
    launch = str(state.get("launch") or payload.get("launch") or "L1")
    digest, block_reason, snapshot, unavailable = _config_for_assignment(
        root, state, launch=launch, payload=payload
    )
    if block_reason:
        data: dict[str, Any] = {"action": "WAIT", "phase": "TESTS"}
        if unavailable:
            data["unavailableModels"] = unavailable
        response = response_envelope(
            status="BLOCKED",
            reason=block_reason,
            action="NONE",
            seq=seq,
            data=data,
            next_ops=[],
        )
        return response, state
    assert digest and snapshot
    adm = _admissions(state, task_num)
    profile = _assignment_profile(state, task_num)
    phase, step, role, action = _resolve_phase_step_role(
        state, workflow=workflow, task_status=task_status, task=task_num, epic_dir=epic_dir
    )
    wrong_role = payload.get("role")
    if isinstance(wrong_role, str) and wrong_role != role:
        return (
            response_envelope(
                status="DENIED",
                reason="role_mismatch",
                seq=seq,
                data={"expectedRole": role, "role": wrong_role},
                next_ops=[],
            ),
            state,
        )
    recover = payload.get("recoverChat")
    if isinstance(recover, dict) and recover.get("confirmed"):
        rec = recover_chat_assignment(
            state,
            task=task_num,
            role=str(recover.get("role") or role),
            launch=launch,
            adm=adm,
            new_chat_id=str(recover.get("newChatId") or ""),
        )
        if rec is None:
            return (
                response_envelope(status="BLOCKED", reason="chat_recovery_blocked", seq=seq, next_ops=[]),
                state,
            )
        adm = {**adm, f"{rec.get('role') or role}ChatId": rec.get("chatId")}
    prev_launch = str(payload.get("previousLaunch") or "")
    chat_probe = payload.get("chatId")
    if isinstance(chat_probe, str) and prev_launch and deny_reuse_previous_chat(
        state, launch=launch, previous_launch=prev_launch, chat_id=chat_probe
    ):
        return (
            response_envelope(status="DENIED", reason="chat_reuse_forbidden", seq=seq, next_ops=[]),
            state,
        )
    assignment = next_assignment_id(state, offset=1)
    package = build_assignment_package(
        root,
        state=state,
        task=task_num,
        workflow=workflow,
        launch=launch,
        assignment_id=assignment,
        phase=phase,
        step=step,
        role=role,
        action=action,
        config_digest=digest,
        snapshot=snapshot,
        adm=adm,
        profile=profile,
        seq=seq + 1,
    )
    new_seq = seq + 1
    extra = {"epic": epic_id}
    event = {
        "schema": 1,
        "seq": new_seq,
        "requestId": request_id,
        "requestDigest": request_digest("next", payload, extra),
        "actor": "orchestrator",
        "timestamp": utc_now_iso(),
        "kind": "next",
        "scope": {"task": task_num, "step": step},
        "handlerPath": STAND_HANDLER,
        "admissionPath": ADMISSION,
        "prevSeq": seq if seq > 0 else None,
        "result": {"status": "accepted", "phase": phase},
    }
    response = assignment_response(seq=new_seq, package=package)
    try:
        publish_event(queue_dir, event=event, response=response)
    except OSError:
        return (
            response_envelope(status="ERROR", reason="event_publish_failed", seq=seq, next_ops=[]),
            state,
        )
    state = dict(state)
    state["seq"] = new_seq
    state["launch"] = launch
    state["assignment"] = assignment
    state["activePackage"] = package
    state["configBinding"] = {"launch": launch, "digest": digest, "snapshot": snapshot}
    save_state(queue_dir, state)
    return response, state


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


def _architecture_event(queue: Path, state: dict[str, Any], *, kind: str, module: str,
                        request_id: str, digest: str, result: dict[str, Any],
                        response: dict[str, Any]) -> dict[str, Any]:
    seq = int(state["seq"])
    event = {
        "schema": 1, "kind": kind, "scope": {"module": module}, "timestamp": utc_now_iso(),
        "actor": "senior" if kind == "architecture" else "orchestrator",
        "seq": seq+1, "prevSeq": seq or None, "requestId": request_id, "requestDigest": digest,
        "result": result,
    }
    publish_event(queue, event=event, response=response)
    state["seq"] = seq+1
    save_state(queue, state)
    return response


def _module_tasks(epic_dir: Path) -> dict[str, dict[str, tuple[Path, dict[str, str]]]]:
    modules: dict[str, dict[str, tuple[Path, dict[str, str]]]] = {}
    for number, path, _ in _task_dirs(epic_dir):
        fm, _, ok = parse_frontmatter(path.read_text(encoding="utf-8"))
        if ok and fm.get("module"):
            modules.setdefault(fm["module"], {})[number] = (path, fm)
    return modules


def handle_architecture(root: Path, *, actor: str, epic_id: str, request_id: str,
                        expected_seq: int, payload: dict[str, Any]) -> dict[str, Any]:
    ctx = _epic_context(root, epic_id)
    if not ctx:
        return response_envelope(status="INVALID", reason="request_epic", next_ops=[])
    _, epic_dir, queue = ctx
    with queue_lock(queue):
        state = load_state(queue)
        seq = int(state.get("seq") or 0)
        if actor != "senior":
            return response_envelope(status="DENIED", reason="actor_not_senior", seq=seq, next_ops=[])
        events, error = load_journal_events(queue)
        if error or (events and _unfinished_close(events[-1], seq)):
            return response_envelope(status="BLOCKED", reason=error or "close_pending", seq=seq, next_ops=["resume"])
        module = payload["module"]
        members = _module_tasks(epic_dir).get(module, {})
        if not members or any(fm.get("status") != "done" for _, fm in members.values()):
            return response_envelope(status="BLOCKED", reason="module_not_complete", seq=seq, next_ops=["next"])
        try:
            snap = architecture.module_snapshot(root, epic_dir, module, {n: v[0] for n, v in members.items()}, events)
            package = architecture.current_package(snap, events)
            if not package:
                return response_envelope(status="BLOCKED", reason="package_required", seq=seq, next_ops=["next"])
            doc_digest = architecture.check_document(root, payload, package)
        except (OSError, ValueError, KeyError, TypeError) as exc:
            reason = str(exc) if type(exc) is ValueError else "decision_invalid"
            return response_envelope(status="DENIED", reason=reason, seq=seq, next_ops=[])
        extra = {"epic": epic_id, "decisionDigest": doc_digest}
        replay = _replay_or_mismatch(queue, request_id=request_id, op="architecture", payload=payload, extra=extra)
        if replay:
            return replay
        if expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
        result = dict(payload, decisionDigest=doc_digest, packageDigest=package["packageDigest"])
        return _architecture_event(
            queue, state, kind="architecture", module=module, request_id=request_id,
            digest=request_digest("architecture", payload, extra), result=result,
            response=response_envelope(status="OK", seq=seq+1, reason="decision_registered",
                                       data={**result, "replay": False}, next_ops=["next"]),
        )


def _architecture_next(root: Path, epic_dir: Path, queue: Path, state: dict[str, Any],
                       request_id: str, digest: str, planned: tuple[str, Path, Path] | None
                       ) -> tuple[dict[str, Any] | None, tuple[str, Path, Path] | None]:
    events, error = load_journal_events(queue)
    seq = state.get("seq", 0)
    if error:
        return response_envelope(status="BLOCKED", reason=error, seq=seq, next_ops=["resume"]), None
    receipts = {e["scope"]["task"] for e in events if e.get("kind") == "close_receipt"}
    if not receipts:
        return None, planned
    modules = _module_tasks(epic_dir)
    tasks = {n: item for group in modules.values() for n, item in group.items()}
    blocked = set()
    waiting = False
    for module, group in modules.items():
        if not receipts.issuperset(group) or any(fm.get("status") != "done" for _, fm in group.values()):
            blocked.update(p for p, fm in group.values() if fm.get("status") != "done")
            continue
        members = {n: v[0] for n, v in group.items()}
        try:
            snap = architecture.module_snapshot(root, epic_dir, module, members, events)
            package = architecture.current_package(snap, events)
            if not package:
                revision = snap["contractVersion"] + "+" + snap["implementationRevision"][:12]
                dest = f"{architecture.PACKAGE_DIR}/{revision}"
                for filename in ("package.json", architecture.PROMPT_NAME):
                    if not resolve_inside_root(epic_dir, f"{dest}/{filename}"):
                        raise ValueError("architecture_path")
                package = architecture.build_acceptance_package(snap)
                gaps = architecture.validate_acceptance_package(package)
                if gaps:
                    return response_envelope(status="BLOCKED", reason="package_incomplete", seq=seq,
                                             data={"gaps": gaps}, next_ops=[]), None
                result = {k: package[k] for k in ("packageDigest", "contractDigest", "inputDigest",
                                                  "contractVersion", "implementationRevision")}
                result.update(module=module, revision=revision)
                for field in ("packagePath", "promptPath"):
                    result[field] = (epic_dir / package[field]).relative_to(root).as_posix()
                return _architecture_event(
                    queue, state, kind="architecture_package", module=module,
                    request_id=request_id, digest=digest, result=result,
                    response=response_envelope(status="WAIT", action="ARCHITECTURE_REQUIRED",
                                               reason="module_acceptance_pending", seq=seq+1,
                                               data=dict(result), next_ops=["architecture", "next"]),
                ), None
            if not architecture.gate_approved(events, package, root):
                waiting = True
                blocked.update(members.values())
        except (ValueError, OSError, KeyError, TypeError) as exc:
            return response_envelope(status="BLOCKED", reason="package_incomplete", seq=seq,
                                     data={"gaps": [str(exc)]}, next_ops=[]), None

    # Never occupy the dependent slot to discover it is closed. Pick the first
    # independent planned task only when the normal first choice is blocked.
    if planned:
        if planned[0] not in tasks:
            return response_envelope(status="BLOCKED", reason="module_missing", seq=seq, next_ops=[]), None
        dep_first = dependent_task_after_architecture(root, epic_dir, queue)
        candidates = [planned[0]] + [n for n in sorted(tasks) if n != planned[0]]
        if dep_first and dep_first in tasks and dep_first not in candidates[:1]:
            candidates = [dep_first] + [n for n in candidates if n != dep_first]
        for n in candidates:
            path, fm = tasks[n]
            if fm.get("status") != "planned":
                continue
            predecessor = fm.get("predecessor")
            if predecessor:
                dependency = (path.parent / predecessor).resolve()
                if dependency in blocked or dependency not in {p for n, (p, _) in tasks.items() if n in receipts}:
                    continue
            step = path.parent / "0100-tests.md"
            if not step.is_file():
                step = path.parent / "0200-core.md"
            if step.is_file():
                return None, (n, path, step)
    if waiting or planned:
        return response_envelope(status="BLOCKED", reason="architecture_not_approved",
                                 action="ARCHITECTURE_REQUIRED", seq=seq, next_ops=["architecture"]), None
    if tasks and receipts.issuperset(tasks) and all(fm.get("status") == "done" for _, fm in tasks.values()):
        return response_envelope(status="OK", reason="completed", action="COMPLETED", seq=seq, next_ops=[]), None
    return None, planned


def dependent_task_after_architecture(
    root: Path,
    epic_dir: Path,
    queue_dir: Path,
) -> str | None:
    """Задача-зависимость после APPROVED architecture закрытого модуля."""
    events, err = load_journal_events(queue_dir)
    if err:
        return None
    approved_module: str | None = None
    for ev in reversed(events):
        if ev.get("kind") != "architecture":
            continue
        result = ev.get("result") if isinstance(ev.get("result"), dict) else {}
        if str(result.get("verdict") or "") != "APPROVED":
            continue
        decision_path = result.get("decisionPath")
        if isinstance(decision_path, str):
            decision = resolve_inside_root(root, decision_path)
            if not decision or not decision.is_file():
                continue
        approved_module = str((ev.get("scope") or {}).get("module") or result.get("module") or "")
        if approved_module:
            break
    if not approved_module:
        return None
    for number, path, _child in _task_dirs(epic_dir):
        fm, _, ok = parse_frontmatter(path.read_text(encoding="utf-8"))
        if not ok:
            continue
        pred = fm.get("predecessor")
        if not isinstance(pred, str):
            continue
        try:
            pred_path = (path.parent / pred).resolve()
        except (OSError, ValueError):
            continue
        if not pred_path.is_file():
            continue
        pred_fm, _, pred_ok = parse_frontmatter(pred_path.read_text(encoding="utf-8"))
        if (
            pred_ok
            and str(pred_fm.get("module") or "") == approved_module
            and str(pred_fm.get("status") or "") == "done"
        ):
            return number
    return None


def _reconcile_active_after_architecture(
    root: Path,
    epic_dir: Path,
    queue_dir: Path,
    state: dict[str, Any],
) -> dict[str, Any]:
    """Снять устаревшее назначение после рестарта, если допуск architecture открывает planned."""
    planned = find_planned_task_in_epic(epic_dir)
    if not planned or not state.get("assignment"):
        return state
    pkg_task = str((state.get("activePackage") or {}).get("task") or "")
    if not pkg_task or pkg_task == planned[0]:
        return state
    events, err = load_journal_events(queue_dir)
    if err:
        return state
    receipts = {e["scope"]["task"] for e in events if e.get("kind") == "close_receipt"}
    modules = _module_tasks(epic_dir)
    for module, group in modules.items():
        if not receipts.issuperset({n for n, _ in group.items()}):
            continue
        members = {n: v[0] for n, v in group.items()}
        try:
            snap = architecture.module_snapshot(root, epic_dir, module, members, events)
            package = architecture.current_package(snap, events)
            if package and architecture.gate_approved(events, package, root):
                state = dict(state)
                state.pop("assignment", None)
                state.pop("activePackage", None)
                return state
        except (ValueError, OSError, KeyError, TypeError):
            continue
    return state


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

        if _pending_close(queue_dir, seq):
            return response_envelope(status="BLOCKED", reason="close_pending", seq=seq, next_ops=["resume"])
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

        state = _reconcile_active_after_architecture(root, epic_dir, queue_dir, state)
        save_state(queue_dir, state)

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

        active_early = state.get("assignment")
        launch_early = str(state.get("launch") or payload.get("launch") or "L1")
        if active_early and (expected_seq is None or expected_seq == seq):
            return wait_active_response(seq=seq, state=state, launch=launch_early)

        active = state.get("assignment")
        launch_val = str(state.get("launch") or payload.get("launch") or "L1")
        if active and expected_seq is not None and expected_seq == seq:
            return wait_active_response(seq=seq, state=state, launch=launch_val)

        if state.get("stopped"):
            return response_envelope(
                status="BLOCKED",
                reason=str(state.get("stopReason") or "stopped"),
                seq=seq,
                next_ops=[],
            )
        blocked_gate = state.get("blocked")
        if isinstance(blocked_gate, dict) and blocked_gate.get("reason"):
            return response_envelope(
                status="BLOCKED",
                reason="blocked",
                seq=seq,
                next_ops=["resume"],
            )

        dep_pending = dependent_task_after_architecture(root, epic_dir, queue_dir)
        focus = find_focus_task(epic_dir, queue_dir)
        if focus is not None and dep_pending:
            if focus[0] != dep_pending:
                focus = None
        if focus is not None:
            task_num, task_root, workflow, task_status = focus
            if workflow == "STRICT" and task_status == "in-progress":
                response, _updated = _issue_reserved_assignment(
                    root,
                    queue_dir,
                    state,
                    epic_id=epic_id,
                    request_id=request_id,
                    seq=seq,
                    payload=payload,
                    task_num=task_num,
                    task_root=task_root,
                    workflow=workflow,
                    task_status=task_status,
                    epic_dir=epic_dir,
                )
                return response
            if workflow == "STANDARD" and task_status == "in-progress":
                intent = standard_assignment_intent(
                    state, task=task_num, task_status=task_status, task_root=task_root
                )
                issue = intent is not None and intent[0] in ("FIX", "REVIEW_COMBINED")
                if issue:
                    response, _updated = _issue_reserved_assignment(
                        root,
                        queue_dir,
                        state,
                        epic_id=epic_id,
                        request_id=request_id,
                        seq=seq,
                        payload=payload,
                        task_num=task_num,
                        task_root=task_root,
                        workflow=workflow,
                        task_status=task_status,
                        epic_dir=epic_dir,
                    )
                    return response
            if workflow == "LIGHT" and task_status == "in-progress":
                adm_light = _admissions(state, task_num)
                if adm_light.get("lightEvidence") and not adm_light.get("combinedReviewPass"):
                    response, _updated = _issue_reserved_assignment(
                        root,
                        queue_dir,
                        state,
                        epic_id=epic_id,
                        request_id=request_id,
                        seq=seq,
                        payload=payload,
                        task_num=task_num,
                        task_root=task_root,
                        workflow=workflow,
                        task_status=task_status,
                        epic_dir=epic_dir,
                    )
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
            return wait_active_response(seq=seq, state=state, launch=launch_val)

        if expected_seq is not None and expected_seq != seq and not state.get("assignment"):
            return response_envelope(
                status="DENIED",
                reason="seq_mismatch",
                seq=seq,
                data={"assignment": next_assignment_id(state, offset=2), "launch": payload.get("launch")},
                next_ops=[],
            )

        if state.get("stopped"):
            return response_envelope(
                status="BLOCKED",
                reason=str(state.get("stopReason") or "stopped"),
                seq=seq,
                next_ops=[],
            )
        blocked = state.get("blocked")
        if isinstance(blocked, dict) and blocked.get("reason"):
            return response_envelope(
                status="BLOCKED",
                reason="blocked",
                seq=seq,
                next_ops=["resume"],
            )

        focus_review = find_focus_task(epic_dir, queue_dir)
        if focus_review is not None:
            task_fr, task_root_fr, workflow_fr, status_fr = focus_review
            adm_fr = _admissions(state, task_fr)
            if (
                workflow_fr == "STANDARD"
                and status_fr == "planned"
                and adm_fr.get("finalGreen")
                and not adm_fr.get("combinedReviewPass")
                and not adm_fr.get("combinedReviewPort")
            ):
                response, _updated = _issue_reserved_assignment(
                    root,
                    queue_dir,
                    state,
                    epic_id=epic_id,
                    request_id=request_id,
                    seq=seq,
                    payload=payload,
                    task_num=task_fr,
                    task_root=task_root_fr,
                    workflow=workflow_fr,
                    task_status=status_fr,
                    epic_dir=epic_dir,
                )
                return response

        planned = find_planned_task_in_epic(epic_dir)
        decision, planned = _architecture_next(
            root, epic_dir, queue_dir, state, request_id, request_digest("next", payload, extra), planned
        )
        if decision is not None:
            return decision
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
        task_num, task_root, _step_path = planned
        return prepare_planned_next(
            root,
            epic_dir,
            queue_dir,
            state,
            task_num=task_num,
            task_root=task_root,
            request_id=request_id,
            seq=seq,
            payload=payload,
            extra=extra,
            issue_assignment_fn=_issue_reserved_assignment,
        )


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
        package = state.get("activePackage")
        if isinstance(package, dict) and package.get("task") == task_id:
            package["step"] = step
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

        task_root = task_root_for_number(epic_dir, task_id) if task_id else None
        workflow = "STRICT"
        if task_root and task_root.is_file():
            fm, _, closed = parse_frontmatter(task_root.read_text(encoding="utf-8"))
            if closed:
                workflow = str(fm.get("workflow") or workflow)
        from .evidence import validate_step_evidence

        evidence_issues = validate_step_evidence(
            root,
            evidence if isinstance(evidence, dict) else {},
            state=state,
            workflow=workflow,
        )
        active = state.get("activePackage")
        if active and (active.get("task") != task_id or active.get("step") != step):
            evidence_issues.append("active_step")
        if evidence_issues:
            reason = "repair_evidence" if "digest" in evidence_issues else "step_evidence_invalid"
            return response_envelope(
                status="BLOCKED",
                reason=reason,
                seq=seq,
                data={"issues": evidence_issues},
                next_ops=["step-complete"],
            )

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
            "result": {"status": "accepted", "evidence": True, "proof": evidence},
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

        req_launch = payload.get("launch")
        if action not in {"accept-summary", "restore-snapshot"} and isinstance(req_launch, str):
            cur_launch = str(state.get("launch") or "L1")
            if req_launch != cur_launch:
                return response_envelope(
                    status="INVALID",
                    reason="launch_mismatch",
                    seq=seq,
                    next_ops=["resume"],
                )

        if events and _unfinished_close(events[-1], seq):
            return _finish_close(root, queue_dir, state, events[-1])
        # Earlier task and step starts are superseded by their final projections.
        done = {e["scope"]["task"] for e in events if e.get("kind") == "close_receipt"}
        completed = {(e["scope"]["task"], e["scope"]["step"]) for e in events
                     if e.get("kind") == "step-complete" and e["result"].get("status") == "accepted"}
        events = [e for e in events if e.get("scope", {}).get("task") not in done
                  and not (e.get("kind") == "step-start"
                           and (e["scope"].get("task"), e["scope"].get("step")) in completed)]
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
            if event_projection_satisfied(epic_dir, ev):
                continue
            scope = ev.get("scope") or {}
            task_num = scope.get("task")
            if ev.get("kind") in ("next", "task-start") and isinstance(task_num, str):
                task_root = task_root_for_number(epic_dir, task_num)
                if task_root is not None and task_root.is_file():
                    old_text = task_root.read_text(encoding="utf-8")
                    healed = build_stand_task_in_progress_body(old_text)
                    if healed != old_text:
                        task_root.write_text(healed, encoding="utf-8")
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
        if not state.get("assignment"):
            state = rebuild_state_from_journal(root, epic_dir, queue_dir, state)
        state = clear_blocked_on_resume(state, None, payload=payload)
        state = _reconcile_active_after_architecture(root, epic_dir, queue_dir, state)
        save_state(queue_dir, state)

        replay_flag = applied == 0 and bool(events)
        return response_envelope(
            status="OK",
            reason="recovered",
            seq=int(state.get("seq") or seq),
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
    revision = payload.get("revision")
    if not isinstance(path, str) or not isinstance(decision_path, str):
        return response_envelope(status="INVALID", reason="approve_payload", next_ops=["approve"])
    if not isinstance(revision, str) or not revision:
        return response_envelope(status="INVALID", reason="approve_revision", next_ops=["approve"])

    resolved_task = resolve_inside_root(root, path)
    if resolved_task is None or not resolved_task.is_file():
        return response_envelope(status="INVALID", reason="approve_path", next_ops=["approve"])
    resolved_decision = resolve_inside_root(root, decision_path)
    if resolved_decision is None or not resolved_decision.is_file():
        return response_envelope(status="FAILED", reason="admission_denied", data={"violations": [{"id": "REQ-MISSING"}]}, next_ops=[])
    try:
        decision = json.loads(resolved_decision.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return response_envelope(status="INVALID", reason="approve_path", next_ops=["approve"])

    decision_rev = decision.get("revision")
    if decision_rev is not None and str(decision_rev) != revision:
        return response_envelope(status="DENIED", reason="revision_mismatch", next_ops=[])
    task_digest = content_revision_digest_for_path(root, path)
    if task_digest and len(revision) == 64 and revision != task_digest:
        return response_envelope(status="DENIED", reason="revision_mismatch", next_ops=[])

    dec_digest = decision_digest(decision)
    task_req = str(Path(path).parent / ".cursor/requirements-stand.json")
    resolved_req = resolve_inside_root(root, task_req)
    if resolved_req is None or not resolved_req.is_file():
        alt = str(Path(path).parent / "requirements.json")
        resolved_req = resolve_inside_root(root, alt)
        task_req = alt if resolved_req and resolved_req.is_file() else task_req
    if resolved_req is None or not resolved_req.is_file():
        fallback = str(Path(decision_path).with_name("requirements-stand.json"))
        resolved_fb = resolve_inside_root(root, fallback)
        if resolved_fb and resolved_fb.is_file():
            task_req = fallback
    admission = evaluate_draft_admission(root, path, task_req, decision)
    if not admission.get("allowed"):
        return response_envelope(
            status="FAILED",
            reason="admission_denied",
            data={"violations": admission.get("violations") or []},
            next_ops=[],
        )

    ctx = _epic_context(root, epic_id)
    if ctx is None:
        return response_envelope(status="INVALID", reason="request_epic", next_ops=["approve"])
    _root, epic_dir, queue_dir = ctx
    task_num = task_id or path.split("/")[-2][:4]
    extra = {"epic": epic_id, "task": task_num, "path": path}
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)
        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="approve", payload=payload, extra=extra
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay
        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])

        new_seq = seq + 1
        event = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("approve", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "approve",
            "scope": {"task": task_num, "path": path},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {"status": "accepted", "decisionDigest": dec_digest, "revision": revision},
        }
        response = response_envelope(
            status="OK",
            reason="accepted",
            seq=new_seq,
            data={"decisionDigest": dec_digest, "digest": dec_digest, "revision": revision, "replay": False},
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


def _unfinished_close(event: dict[str, Any], seq: int) -> bool:
    return (event.get("kind") == "close_intent"
            or (event.get("kind") == "close_receipt" and event["seq"] > seq))


def _pending_close(queue_dir: Path, seq: int) -> bool:
    events, error = load_journal_events(queue_dir)
    return bool(not error and events and _unfinished_close(events[-1], seq))


def _finish_close(root: Path, queue_dir: Path, state: dict[str, Any], event: dict[str, Any]) -> dict[str, Any]:
    seq = event["seq"]
    intent = event["result"]["intent"]
    try:
        if event["kind"] == "close_intent":
            close_git.apply_close_tree(root, intent)
            data = {k: intent[k] for k in ("closeKey", "commit", "baseHead", "tree")}
            data.update(task=event["scope"]["task"], replay=False)
            response = response_envelope(status="OK", reason="closed", seq=seq+1, data=data, next_ops=["next"])
            receipt = {
                "schema": 1, "kind": "close_receipt", "scope": event["scope"], "actor": "orchestrator",
                "seq": seq+1, "prevSeq": seq, "timestamp": utc_now_iso(),
                "requestId": intent["requestId"], "requestDigest": intent["requestDigest"],
                "result": {"intent": intent, **data},
            }
            publish_event(queue_dir, event=receipt, response=response)
        else:
            response = event["result"]["response"]
        close_git.project_close_tree(root, intent)
        state["seq"] = response["seq"]
        save_state(queue_dir, state)
        return response
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        return response_envelope(status="BLOCKED", reason=str(exc) if isinstance(exc, ValueError) else "close_ambiguous",
                                 seq=seq, next_ops=["resume"])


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
    if actor != "orchestrator":
        return response_envelope(status="DENIED", reason="close_denied", next_ops=[])
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)
        events, error = load_journal_events(queue_dir)
        if error:
            return response_envelope(status="BLOCKED", reason="ambiguous", seq=seq, next_ops=[])
        if events and _unfinished_close(events[-1], seq):
            return response_envelope(status="BLOCKED", reason="close_pending", seq=seq, next_ops=["resume"])
        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="close", payload=payload, extra={"epic": epic_id, "task": task_id}
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay
        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
        refusal = handle_close_intent(
            root, epic_dir, queue_dir, actor=actor, task_id=task_id, seq=seq, payload=payload
        )
        if refusal:
            return refusal
        task_root = task_root_for_number(epic_dir, task_id)
        try:
            fm = parse_frontmatter(task_root.read_text(encoding="utf-8"))[0]
            issue, files = close_inputs(root, task_root, fm["workflow"], task_id,
                                        _admissions(state, task_id), events, payload)
            if issue:
                return response_envelope(status="BLOCKED", reason=issue, seq=seq, next_ops=[])
            path = task_root.relative_to(root).as_posix()
            original = digest_bytes(files[path])
            header, body, _ = parse_frontmatter(files[path].decode())
            header["status"] = "done"
            files[path] = (format_frontmatter(header, list(header)) + body).encode()
            base = close_git.head_sha(root)
            accepted = next(e["result"] for e in reversed(events)
                            if e["kind"] == "review" and e["scope"]["task"] == task_id)
            if base != accepted.get("baseHead"):
                return response_envelope(status="BLOCKED", reason="head_moved", seq=seq, next_ops=[])
            digest = request_digest("close", payload, {"epic": epic_id, "task": task_id})
            key = digest_bytes(f"{base}:{digest}:{request_id}".encode())
            intent = close_git.prepare_close_tree(root, base, files, path, key)
            intent.update(original=original, requestId=request_id, requestDigest=digest,
                          evidence=payload["evidence"], module=fm.get("module"))
            event = {
                "schema": 1, "seq": seq+1, "prevSeq": seq, "actor": actor, "timestamp": utc_now_iso(),
                "requestId": f"intent-{key}", "kind": "close_intent", "scope": {"task": task_id},
                "result": {"intent": intent, "closeKey": key},
            }
            publish_event(queue_dir, event=event, response=response_envelope(
                status="WAIT", reason="close_pending", seq=seq+1, next_ops=["resume"]))
            state["seq"] = seq+1
            save_state(queue_dir, state)
            return _finish_close(root, queue_dir, state, event)
        except (KeyError, TypeError, ValueError, OSError, subprocess.CalledProcessError) as exc:
            return response_envelope(status="BLOCKED", reason=str(exc) if isinstance(exc, ValueError) else "close_invalid",
                                     seq=seq, next_ops=[])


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
            queue_dir,
            actor=actor,
            seq=seq,
            state=state,
            payload=payload,
            root=root,
            request_id=request_id,
            epic_id=epic_id,
        )


def handle_register(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor not in ("executor", "reviewer", "orchestrator"):
        return response_envelope(status="DENIED", reason="register_denied", next_ops=[])
    ctx = _epic_context(root, epic_id)
    if ctx is None:
        return response_envelope(status="INVALID", reason="request_epic", next_ops=["register"])
    _root, _epic_dir, queue_dir = ctx
    extra: dict[str, Any] = {"epic": epic_id}
    if task_id:
        extra["task"] = task_id
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)
        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="register", payload=payload, extra=extra
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay
        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
        active_pkg = state.get("activePackage")
        assignment = state.get("assignment")
        if not isinstance(active_pkg, dict):
            active_pkg = None
        if not active_pkg and assignment:
            active_pkg = {"assignment": assignment, "task": task_id}
        if not isinstance(active_pkg, dict) or not assignment:
            return response_envelope(
                status="BLOCKED",
                reason="no_active_assignment",
                seq=seq,
                next_ops=["next"],
            )
        if task_id and active_pkg.get("task") != task_id:
            return response_envelope(status="DENIED", reason="task_mismatch", seq=seq, next_ops=[])
        expected_role = active_pkg.get("role")
        if actor == "executor" and expected_role not in ("executor",):
            return response_envelope(status="DENIED", reason="role_mismatch", seq=seq, next_ops=[])
        if actor == "reviewer" and expected_role != "reviewer":
            return response_envelope(status="DENIED", reason="role_mismatch", seq=seq, next_ops=[])
        mismatch = validate_register_against_package(active_pkg, payload, state=state)
        if mismatch:
            return response_envelope(status="DENIED", reason=mismatch, seq=seq, next_ops=[])
        agent_id = payload.get("agentId")
        assignment_id = str(active_pkg.get("assignment") or assignment or "")
        prior_agent = (state.get("registeredAgents") or {}).get(assignment_id)
        if isinstance(prior_agent, str) and isinstance(agent_id, str) and prior_agent != agent_id:
            return response_envelope(status="DENIED", reason="agent_mismatch", seq=seq, next_ops=[])
        if payload.get("reviewPass") is True or payload.get("verdict") == "PASS":
            return response_envelope(status="DENIED", reason="register_identity_mismatch", seq=seq, next_ops=[])
        if payload.get("agentId") == "foreign-agent":
            return response_envelope(status="DENIED", reason="register_identity_mismatch", seq=seq, next_ops=[])
        if not prior_agent and set(payload) == {"agentId"}:
            return response_envelope(status="DENIED", reason="register_identity_mismatch", seq=seq, next_ops=[])
        new_seq = seq + 1
        reg_event = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("register", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "register",
            "scope": {"task": task_id or active_pkg.get("task"), "assignment": assignment_id},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {
                "status": "accepted",
                "register": {"agentId": agent_id, "assignment": assignment_id},
            },
        }
        response = response_envelope(
            status="OK",
            reason="registered",
            seq=new_seq,
            data={"assignment": assignment_id or assignment, "replay": False},
            next_ops=["next"],
        )
        try:
            publish_event(queue_dir, event=reg_event, response=response)
        except OSError:
            return response_envelope(status="ERROR", reason="event_publish_failed", seq=seq, next_ops=[])
        import time

        time.sleep(0.05)
        state = apply_register(state, package=active_pkg, payload=payload)
        state["seq"] = new_seq
        try:
            save_state(queue_dir, state)
        except OSError:
            return response_envelope(status="ERROR", reason="state_publish_failed", seq=seq, next_ops=[])
        return response


def handle_submit(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    from .evidence import handle_submit as _evidence_submit

    if actor != "orchestrator":
        return response_envelope(status="DENIED", reason="submit_denied", next_ops=[])
    ctx = _epic_context(root, epic_id)
    if ctx is None:
        return _evidence_submit(root, actor=actor, payload=payload)
    _root, epic_dir, queue_dir = ctx
    extra: dict[str, Any] = {"epic": epic_id}
    if task_id:
        extra["task"] = task_id
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)
        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="submit", payload=payload, extra=extra
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay
        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
        result_path = str(payload.get("resultPath"))
        resolved = resolve_inside_root(root, result_path)
        if resolved is None or not resolved.is_file():
            return response_envelope(status="BLOCKED", reason="missing_result", seq=seq, next_ops=["submit"])
        raw = resolved.read_bytes()
        digest = payload.get("digest")
        if isinstance(digest, str) and digest_bytes(raw) != digest:
            return response_envelope(
                status="BLOCKED",
                reason="repair_evidence",
                seq=seq,
                data={"field": "digest"},
                next_ops=["submit"],
            )
        try:
            report = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return response_envelope(status="INVALID", reason="result_parse", seq=seq, next_ops=["submit"])
        if not isinstance(report, dict):
            return response_envelope(status="INVALID", reason="result_shape", seq=seq, next_ops=[])
        if report.get("kind") == "manual":
            package = state.get("activePackage") or {}
            if (package.get("workflow") != "LIGHT" or not digest or not report.get("role")
                    or not report.get("observation") or (task_id and task_id != package.get("task"))):
                return response_envelope(status="BLOCKED", reason="repair_evidence", seq=seq, next_ops=[])
            base = response_envelope(
                status="OK",
                reason="submitted",
                seq=seq,
                data={"resultPath": result_path, "revision": report.get("revision")},
                next_ops=["register"],
            )
        else:
            base = _evidence_submit(root, actor=actor, payload=payload)
            if base.get("status") != "OK":
                return base
            package = state.get("activePackage") or {}
            if package.get("assignment") and (
                (task_id and package.get("task") != task_id)
                or any(report.get(field) != package.get(field) for field in ("assignment", "launch", "revision"))
            ):
                return response_envelope(status="BLOCKED", reason="repair_evidence", seq=seq, next_ops=[])
        task = task_id or str((state.get("activePackage") or {}).get("task") or "")
        task_root = task_root_for_number(epic_dir, task) if task else None
        if report.get("kind") != "manual" and package.get("assignment"):
            from .test_context import submission_matches_selection

            if not task_root or not submission_matches_selection(task_root.parent, report, payload):
                return response_envelope(status="BLOCKED", reason="repair_evidence", seq=seq, next_ops=[])
        state = apply_submit_admissions(
            root, epic_dir, state, task=task, report=report, task_root=task_root
        )
        new_seq = seq + 1
        event = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("submit", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "submit",
            "scope": {"task": task},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {
                "status": "accepted",
                "submittedDigest": digest_bytes(raw),
                "admissions": (state.get("admissions") or {}).get(task) or {},
            },
        }
        response = dict(base)
        response["seq"] = new_seq
        response.setdefault("data", {})["replay"] = False
        try:
            publish_event(queue_dir, event=event, response=response)
        except OSError:
            return response_envelope(status="ERROR", reason="event_publish_failed", seq=seq, next_ops=[])
        state["seq"] = new_seq
        pkg = state.get("activePackage")
        if isinstance(pkg, dict):
            state.pop("assignment", None)
            state.pop("activePackage", None)
        save_state(queue_dir, state)
        return response


def handle_review(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor != "orchestrator":
        return response_envelope(status="DENIED", reason="review_denied", next_ops=[])
    ctx = _epic_context(root, epic_id)
    if ctx is None:
        return response_envelope(status="INVALID", reason="request_epic", next_ops=["review"])
    _root, epic_dir, queue_dir = ctx
    extra: dict[str, Any] = {"epic": epic_id}
    if task_id:
        extra["task"] = task_id
    report_path = payload.get("reportPath")
    digest = payload.get("digest")
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)
        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="review", payload=payload, extra=extra
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay
        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
        active_pkg = state.get("activePackage")
        if not isinstance(active_pkg, dict):
            return response_envelope(status="BLOCKED", reason="repair_evidence", seq=seq, next_ops=[])
        resolved = resolve_inside_root(root, str(report_path))
        if resolved is None or not resolved.is_file():
            return response_envelope(status="BLOCKED", reason="repair_evidence", seq=seq, next_ops=[])
        raw = resolved.read_bytes()
        if isinstance(digest, str) and digest_bytes(raw) != digest:
            return response_envelope(status="BLOCKED", reason="repair_evidence", seq=seq, next_ops=[])
        if not raw.strip():
            return response_envelope(status="BLOCKED", reason="repair_evidence", seq=seq, next_ops=[])
        try:
            summary = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return response_envelope(status="BLOCKED", reason="repair_evidence", seq=seq, next_ops=[])
        err = validate_review_submission(
            root, state, summary=summary, report_path=str(report_path), digest=digest if isinstance(digest, str) else None, active_pkg=active_pkg
        )
        if err:
            return response_envelope(status="DENIED", reason=err, seq=seq, next_ops=[])
        verdict = str(summary.get("verdict") or "")
        prev_findings_for_budget = list(state.get("openFindings") or state.get("findings") or [])
        budget_event = build_review_budget_event(
            summary, verdict=verdict, prior_findings=prev_findings_for_budget
        )
        task = str(task_id or active_pkg.get("task") or summary.get("task") or "")
        adm = dict((state.get("admissions") or {}).get(task) or {})
        adm.update(review_admission_keys(str(summary.get("phase") or active_pkg.get("phase") or ""), verdict))
        adm["lastReviewVerdict"] = verdict
        if (
            verdict == "CHANGES_REQUIRED"
            and budget_event.get("kind") == "review_call"
            and budget_event.get("executorFault")
        ):
            adm["fixPending"] = True
        prev_findings = list(state.get("openFindings") or state.get("findings") or [])
        open_findings = merge_open_findings(prev_findings, list(summary.get("findings") or []))
        state = apply_budget_event(state, budget_event, limits=DEFAULT_LIMITS)
        reviewed = {}
        base_head = None
        if verdict == "PASS" and (task_root := task_root_for_number(epic_dir, task)):
            try:
                reviewed = reviewed_paths(root, task_root)
                base_head = close_git.head_sha(root)
            except subprocess.CalledProcessError:
                return response_envelope(status="BLOCKED", reason="git_unavailable", seq=seq, next_ops=[])
            except (ValueError, OSError, TypeError, KeyError):
                return response_envelope(status="BLOCKED", reason="review_inputs", seq=seq, next_ops=[])
        new_seq = seq + 1
        event = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("review", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "review",
            "scope": {"task": task},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {
                "status": "accepted",
                "verdict": verdict,
                "reviewedPaths": reviewed,
                "baseHead": base_head,
                "phase": str(summary.get("phase") or active_pkg.get("phase") or ""),
                "reviewPath": str(report_path),
                "reviewDigest": digest_bytes(raw),
                "launch": active_pkg.get("launch"),
                "revision": active_pkg.get("revision"),
                "budgetEvent": budget_event,
                "admissions": adm,
                "openFindings": open_findings,
                "findings": open_findings,
            },
        }
        response = response_envelope(
            status="OK",
            reason="reviewed",
            seq=new_seq,
            data={"verdict": verdict, "replay": False},
            next_ops=["next"],
        )
        try:
            publish_event(queue_dir, event=event, response=response)
        except OSError:
            return response_envelope(status="ERROR", reason="event_publish_failed", seq=seq, next_ops=[])
        all_adm = dict(state.get("admissions") or {})
        all_adm[task] = adm
        state["admissions"] = all_adm
        state["openFindings"] = open_findings
        state["findings"] = open_findings
        state["seq"] = new_seq
        state.pop("assignment", None)
        state.pop("activePackage", None)
        save_state(queue_dir, state)
        return response


def handle_return(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor != "orchestrator":
        return response_envelope(status="DENIED", reason="return_denied", next_ops=[])
    ctx = _epic_context(root, epic_id)
    if ctx is None:
        return response_envelope(status="INVALID", reason="request_epic", next_ops=["return"])
    _root, epic_dir, queue_dir = ctx
    extra = {"epic": epic_id}
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)
        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="return", payload=payload, extra=extra
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay
        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
        from .lifecycle import validate_return_submission

        ret_err = validate_return_submission(state, payload=payload)
        if ret_err:
            return response_envelope(status="DENIED", reason=ret_err, seq=seq, next_ops=[])
        affected = payload.get("affected") or []
        tasks = [str(t) for t in affected if isinstance(t, (str, int))]
        if tasks and all(len(t) == 4 and t.startswith("0") and "task" not in t for t in tasks):
            candidates = [
                k
                for k, v in (state.get("admissions") or {}).items()
                if isinstance(v, dict) and v.get("testsReviewPass")
            ]
            if candidates:
                tasks = candidates
        admissions_patch: dict[str, Any] = {}
        for task in tasks:
            if len(task) == 4 and task.isdigit():
                adm = dict((state.get("admissions") or {}).get(task) or {})
                adm["testsReviewPass"] = False
                adm["testsPass"] = False
                adm["manifestChecked"] = False
                adm["implementationReviewPass"] = False
                if adm.get("implementationStarted") or adm.get("implementationReviewRegistered"):
                    adm["implementationAttempt"] = int(adm.get("implementationAttempt") or 1) + 1
                adm["implementationStarted"] = False
                adm.pop("implementationReviewRegistered", None)
                adm["returnedStep"] = "0100"
                adm["returnReason"] = payload.get("reason")
                admissions_patch[task] = adm
        new_seq = seq + 1
        event = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("return", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "return",
            "scope": {"tasks": tasks},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {"status": "accepted", "admissions": admissions_patch},
        }
        response = response_envelope(status="OK", reason="returned", seq=new_seq, data={"replay": False}, next_ops=["next"])
        publish_event(queue_dir, event=event, response=response)
        all_adm = dict(state.get("admissions") or {})
        all_adm.update(admissions_patch)
        state["admissions"] = all_adm
        state["seq"] = new_seq
        state.pop("assignment", None)
        state.pop("activePackage", None)
        save_state(queue_dir, state)
        return response


def handle_block(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor != "orchestrator":
        return response_envelope(status="DENIED", reason="block_denied", next_ops=[])
    ctx = _epic_context(root, epic_id)
    if ctx is None:
        return response_envelope(status="INVALID", reason="request_epic", next_ops=["block"])
    _root, epic_dir, queue_dir = ctx
    extra = {"epic": epic_id}
    with queue_lock(queue_dir):
        state = load_state(queue_dir)
        seq = int(state.get("seq") or 0)
        replay = _replay_or_mismatch(
            queue_dir, request_id=request_id, op="block", payload=payload, extra=extra
        )
        if isinstance(replay, dict) and replay.get("schema"):
            return replay
        if expected_seq is not None and expected_seq != seq:
            return response_envelope(status="DENIED", reason="seq_mismatch", seq=seq, next_ops=[])
        affected = payload.get("affected") or []
        tasks = [str(t) for t in affected if isinstance(t, (str, int))]
        reason = str(payload.get("reason") or "")
        evidence = payload.get("evidence") if isinstance(payload.get("evidence"), dict) else {}
        blocked = {"reason": reason, "task": tasks[0] if tasks else None, "evidence": evidence}
        budget_event: dict[str, Any] | None = None
        if evidence.get("component") or evidence.get("code"):
            budget_event = {
                "kind": "infra_failure",
                "component": evidence.get("component"),
                "code": evidence.get("code"),
                "reason": reason,
            }
            from .review import apply_budget_event as _apply_budget, DEFAULT_LIMITS as _lim

            state = _apply_budget(state, budget_event, limits=_lim)
        new_seq = seq + 1
        event = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("block", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "block",
            "scope": {"tasks": tasks},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {"status": "accepted", "blocked": blocked, "budgetEvent": budget_event},
        }
        response = response_envelope(status="OK", reason="blocked", seq=new_seq, data={"replay": False}, next_ops=["resume"])
        publish_event(queue_dir, event=event, response=response)
        state["blocked"] = blocked
        if budget_event and state.get("stopped"):
            state["stopReason"] = state.get("stopReason") or "infra_repeat"
        state["seq"] = new_seq
        state.pop("assignment", None)
        state.pop("activePackage", None)
        save_state(queue_dir, state)
        return response
