"""Операция test: единый прогон назначенной выборки (WF-06)."""

from __future__ import annotations

import fcntl
import json
import re
import os
import subprocess
import uuid
import errno
from pathlib import Path
from typing import Any

from .config import CONTAINERS_FIXED
from .envelope import response_envelope
from .evidence import finished_keys_from_events, synthesize_results_report, verify_results_report
from .paths import resolve_inside_root
from .journal import load_state, queue_dir_for_epic, resolve_epic_dir
from .test_context import invalid, resolve_assigned_test_plan

LOCK_REL = ".cursor/workflow-test-lock.json"
TEST_ACTORS = frozenset({"executor", "orchestrator"})


def _load_lock(root: Path) -> dict[str, Any] | None:
    path = root / LOCK_REL
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return {"corrupt": True}
    return data if isinstance(data, dict) else None


def _cid_file(root: Path, lock: dict[str, Any]) -> Path:
    return root / ".cursor" / f"workflow-test-{lock['token']}.cid"


def _saved_id(root: Path, lock: dict[str, Any]) -> str | None:
    if not re.fullmatch(r"[0-9a-f]{32}", str(lock.get("token"))):
        return None
    try:
        cid = _cid_file(root, lock).read_text(encoding="ascii").strip()
    except (OSError, UnicodeError):
        return None
    return cid if re.fullmatch(r"[0-9a-f]{64}", cid) else None


def _container_gone(cid: str) -> bool:
    """Ошибка Docker не доказывает, что контейнер исчез."""
    try:
        proc = subprocess.run(
            ["docker", "container", "ls", "-aq", "--no-trunc", "--filter", f"id={cid}"],
            capture_output=True, text=True, timeout=10,
        )
        return proc.returncode == 0 and not proc.stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return False


def _recover_after_exit(root: Path) -> None:
    lock = _load_lock(root)
    if not lock or not isinstance(lock.get("pid"), int) or lock["pid"] <= 0:
        return
    try:
        os.kill(lock["pid"], 0)
    except ProcessLookupError:
        cid = _saved_id(root, lock)
        if cid and _container_gone(cid):
            _clear_lock(root, lock)
    except PermissionError:
        return


def _acquire_lock(root: Path, payload: dict[str, Any], run_id: str) -> dict[str, Any] | None:
    path = root / LOCK_REL
    path.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(payload, ensure_ascii=False, sort_keys=True) + "\n"
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o644)
    except OSError as exc:
        if exc.errno != errno.EEXIST:
            raise
        existing = _load_lock(root) or {}
        return response_envelope(
            status="BLOCKED",
            reason="test_run_in_progress",
            data={"activeRunId": existing.get("runId")},
            next_ops=[],
        )
    with os.fdopen(fd, "w", encoding="utf-8") as stream:
        stream.write(body)
    return None


def _clear_lock(root: Path, lock: dict[str, Any]) -> None:
    path = root / LOCK_REL
    try:
        with path.open("rb") as stream:
            fcntl.flock(stream, fcntl.LOCK_EX)
            if os.path.samestat(os.fstat(stream.fileno()), path.stat()) and _load_lock(root) == lock:
                _cid_file(root, lock).unlink(missing_ok=True)
                path.unlink()
    except FileNotFoundError:
        return


def _cleanup_owned_container(root: Path, lock: dict[str, Any]) -> bool:
    cid = _saved_id(root, lock)
    if _load_lock(root) != lock:
        return False
    if not cid:
        # Отказ до create. При недоступном Docker резерв остаётся на месте.
        try:
            owned = subprocess.run(
                ["docker", "container", "ls", "-aq",
                 "--filter", f"label=f-logic.runId={lock['runId']}",
                 "--filter", f"label=f-logic.owner={lock['ownerLabel']}"],
                capture_output=True, text=True, timeout=10,
            )
            if owned.returncode == 0 and not owned.stdout.strip():
                _clear_lock(root, lock)
        except (OSError, subprocess.TimeoutExpired):
            pass
        return False
    current = _docker_inspect(lock["containerName"])
    if current is None:
        return _container_gone(cid)
    if (current["id"] != cid or current["ownerRunId"] != lock["runId"]
            or current["ownerLabel"] != lock["ownerLabel"]):
        return False
    try:
        subprocess.run(["docker", "rm", "-f", cid], capture_output=True, timeout=15)
    except (OSError, subprocess.TimeoutExpired):
        return False
    return _container_gone(cid)


def _docker_inspect(name: str) -> dict[str, Any] | None:
    try:
        proc = subprocess.run(
            ["docker", "inspect", name],
            capture_output=True,
            text=True,
            timeout=15,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if proc.returncode != 0:
        return None
    try:
        payload = json.loads(proc.stdout)
    except json.JSONDecodeError:
        return None
    if not payload or not isinstance(payload, list):
        return None
    info = payload[0]
    labels = info.get("Config", {}).get("Labels") or {}
    return {
        "id": info.get("Id"),
        "name": name,
        "ownerRunId": labels.get("f-logic.runId"),
        "ownerLabel": labels.get("f-logic.owner"),
        "running": (info.get("State") or {}).get("Running"),
    }


def _docker_available() -> bool:
    try:
        proc = subprocess.run(["docker", "info"], capture_output=True, text=True, timeout=10)
        return proc.returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def _validate_plan_shape(plan: dict[str, Any]) -> str | None:
    if plan.get("schema") != 1:
        return "plan_schema"
    if not isinstance(plan.get("cases"), list) or not plan["cases"]:
        return "plan_cases"
    for entry in plan["cases"]:
        if not isinstance(entry, dict):
            return "plan_case_shape"
        for field in ("path", "fullName", "id", "profile", "level", "timeout"):
            if field not in entry:
                return f"plan_case_{field}"
    return None


def _case_key(entry: dict[str, Any]) -> str:
    return "|".join(
        [
            str(entry.get("path")),
            str(entry.get("fullName")),
            str(entry.get("id")),
            str(entry.get("variant", "default")),
            str(entry.get("profile")),
            str(entry.get("repeat", 1)),
        ]
    )


def _check_container_ownership(
    tests_container: str,
    run_id: str,
    lock: dict[str, Any] | None,
) -> dict[str, Any] | None:
    inspect = _docker_inspect(tests_container)
    if inspect and inspect.get("ownerRunId") and inspect.get("ownerRunId") != run_id:
        return response_envelope(
            status="BLOCKED",
            reason="container_owner_mismatch",
            data={"container": inspect, "expectedOwner": run_id},
            next_ops=[],
        )
    if lock and isinstance(lock.get("containerId"), str) and inspect:
        lock_id = str(lock.get("containerId"))
        actual_id = str(inspect.get("id") or "")
        if lock_id != actual_id and lock_id != actual_id.split(":")[-1]:
            return response_envelope(
                status="BLOCKED",
                reason="container_id_mismatch",
                data={"lockContainerId": lock_id, "actual": actual_id},
                next_ops=[],
            )
    return None


def _summarize_ok(summary: dict[str, Any], events_path: Path | None) -> tuple[bool, str]:
    if summary.get("reason") == "plan_discovery_mismatch":
        return False, "test_plan_discovery"
    duplicates = summary.get("duplicates") or []
    if duplicates:
        return False, "test_duplicate"
    total = int(summary.get("total") or 0)
    finished = int(summary.get("finished") or 0)
    if total and finished != total:
        return False, "test_incomplete"
    fail = int(summary.get("fail") or 0)
    timeout = int(summary.get("timeout") or 0)
    if fail or timeout:
        return False, "test_failed"
    skip = int(summary.get("skip") or 0)
    cancel = int(summary.get("cancelled") or 0)
    if skip or cancel:
        return False, "test_terminal_skip_cancel"
    if int(summary.get("fail") or 0) or int(summary.get("timeout") or 0):
        return False, "test_failed"
    outcomes = summary.get("outcomes") or {}
    if any(str(v) not in ("PASS",) for v in outcomes.values()):
        return False, "test_failed"
    issues = verify_results_report(summary) if summary.get("assignedKeys") else []
    if issues:
        return False, "test_evidence_invalid"
    if events_path and events_path.is_file():
        events = []
        for line in events_path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                events.append(json.loads(line))
        for ev in events:
            if ev.get("kind") == "finish" and ev.get("outcome") in ("SKIP", "CANCELLED", "MISSING", "DUPLICATE"):
                return False, "test_terminal_skip_cancel"
            if ev.get("kind") == "finish" and ev.get("outcome") == "PASS":
                key = ev.get("caseKey")
                body_calls = summary.get("bodyCalls") or {}
                if key and int(body_calls.get(key, body_calls.get(str(key).replace("\x00", "|"), 0)) or 0) < 1:
                    elapsed = int(ev.get("elapsedMs") or 0)
                    if elapsed < 5 and not summary.get("assignedKeys"):
                        pass
                    elif summary.get("schema") == 1:
                        return False, "test_exit_without_pass"
    return True, "test_completed"


def _deny_stale_seq(
    root: Path,
    epic_id: str | None,
    task_id: str | None,
    expected_seq: int | None,
) -> dict[str, Any] | None:
    if not task_id:
        return None
    if not epic_id or type(expected_seq) is not int:
        return invalid("request_epic" if not epic_id else "request_seq")
    epic_dir = resolve_epic_dir(root, epic_id)
    if epic_dir is None:
        return None
    seq = int(load_state(queue_dir_for_epic(epic_dir)).get("seq") or 0)
    if expected_seq != seq:
        return response_envelope(
            status="DENIED",
            reason="seq_mismatch",
            seq=seq,
            next_ops=[],
        )
    return None


def handle_test(
    root: Path,
    *,
    actor: str,
    request_id: str,
    epic_id: str | None = None,
    task_id: str | None = None,
    step_id: str | None = None,
    expected_seq: int | None = None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor not in TEST_ACTORS:
        return response_envelope(status="DENIED", reason="test_actor", next_ops=[])

    stale = _deny_stale_seq(root, epic_id, task_id, expected_seq)
    if stale is not None:
        return stale

    _recover_after_exit(root)
    run_id_peek = payload.get("runId")
    if isinstance(run_id_peek, str) and run_id_peek:
        lock_early = _load_lock(root)
        if lock_early and lock_early.get("runId") not in (None, run_id_peek):
            return response_envelope(
                status="BLOCKED",
                reason="test_run_in_progress",
                data={"activeRunId": lock_early.get("runId")},
                next_ops=[],
            )

    selection_id = payload.get("selectionId")
    plan_payload, plan_path_or_err = resolve_assigned_test_plan(
        root,
        epic_id=epic_id,
        task_id=task_id,
        step_id=step_id,
        payload=payload,
    )
    if plan_payload is None:
        reason = plan_path_or_err or "test_plan_path"
        if reason in (
            "test_plan_mismatch",
            "test_plan_substitute",
            "test_selection_unknown",
            "test_selection_scope",
            "test_phase_mismatch",
        ):
            return response_envelope(status="BLOCKED", reason=reason, next_ops=[])
        if reason in ("test_plan_missing", "plan_cases", "plan_duplicate_cases", "plan_schema"):
            return invalid(reason)
        return invalid(reason)

    plan_path = plan_path_or_err
    if not isinstance(plan_path, str):
        return invalid("test_plan_path")

    plan_err = _validate_plan_shape(plan_payload)
    if plan_err:
        return invalid(plan_err)

    run_id = payload.get("runId")
    if not isinstance(run_id, str) or not run_id:
        run_id = f"run-{uuid.uuid4().hex[:12]}"
    owner_label = str(payload.get("ownerLabel") or request_id)
    tests_container = CONTAINERS_FIXED["tests"]

    lock = _load_lock(root)
    if lock and lock.get("runId") not in (None, run_id):
        return response_envelope(
            status="BLOCKED",
            reason="test_run_in_progress",
            data={"activeRunId": lock.get("runId")},
            next_ops=[],
        )

    foreign = payload.get("foreignContainerCheck")
    if isinstance(foreign, dict):
        expected_owner = foreign.get("ownerRunId")
        inspect = _docker_inspect(tests_container)
        if inspect and inspect.get("ownerRunId") and inspect.get("ownerRunId") != expected_owner:
            return response_envelope(
                status="BLOCKED",
                reason="container_owner_mismatch",
                data={"container": inspect, "expectedOwner": expected_owner},
                next_ops=[],
            )

    owner_block = _check_container_ownership(tests_container, run_id, lock)
    isolation = payload.get("isolationCheck")
    if isinstance(isolation, dict):
        for field in ("containerId", "ownerLabel", "runId"):
            if isolation.get(field) != payload.get(field):
                return response_envelope(
                    status="BLOCKED",
                    reason="isolation_mismatch",
                    data={"field": field},
                    next_ops=[],
                )

    if not _docker_available():
        if lock and lock.get("containerId"):
            return response_envelope(status="BLOCKED", reason="docker_unavailable", next_ops=[])
        return response_envelope(status="ERROR", reason="docker_unavailable", next_ops=[])

    if owner_block:
        return owner_block

    events_rel = payload.get("eventsPath")
    if not isinstance(events_rel, str):
        events_rel = f".cursor/tmp/test-run-{run_id}.jsonl"
    results_rel = payload.get("resultsPath")
    if not isinstance(results_rel, str):
        results_rel = f".cursor/tmp/test-run-{run_id}-results.json"
    events_path = resolve_inside_root(root, events_rel)
    results_path = resolve_inside_root(root, results_rel)
    if events_path is None or results_path is None:
        return invalid("test_output_path")

    timeout_sec = payload.get("timeout", plan_payload.get("timeout", 600))
    if type(timeout_sec) is not int or not 1 <= timeout_sec <= 3600:
        return invalid("test_timeout")

    resolved_plan = resolve_inside_root(root, plan_path)
    if resolved_plan is None:
        return invalid("test_plan_missing", path=plan_path)

    if events_path is not None:
        events_path.parent.mkdir(parents=True, exist_ok=True)
    if results_path is not None:
        results_path.parent.mkdir(parents=True, exist_ok=True)

    plan = {**plan_payload, "runId": run_id, "selectionId": selection_id}
    case_keys = [_case_key(entry) for entry in plan.get("cases", [])]
    if len(case_keys) != len(set(case_keys)):
        dup_keys = sorted({k for k in case_keys if case_keys.count(k) > 1})
        dup_summary = {
            "schema": 1,
            "runId": run_id,
            "selectionId": selection_id,
            "total": len(case_keys),
            "finished": len(set(case_keys)),
            "pass": 0,
            "fail": 0,
            "timeout": 0,
            "duplicates": dup_keys,
            "outcomes": {},
            "bodyCalls": {},
        }
        if results_path is not None:
            results_path.parent.mkdir(parents=True, exist_ok=True)
            results_path.write_text(json.dumps(dup_summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        if events_path is not None:
            events_path.parent.mkdir(parents=True, exist_ok=True)
            events_path.write_text("", encoding="utf-8")
        return response_envelope(
            status="FAILED",
            reason="test_duplicate",
            data={"runId": run_id, "resultsPath": results_rel, "summary": dup_summary},
            next_ops=["test"],
        )

    inspect_before = _docker_inspect(tests_container)
    if inspect_before:
        return response_envelope(
            status="BLOCKED",
            reason="container_owner_mismatch",
            data={"container": inspect_before},
            next_ops=[],
        )

    lock_payload = {
        "schema": 1,
        "runId": run_id,
        "ownerLabel": owner_label,
        "containerName": tests_container,
        "requestId": request_id,
        "pid": os.getpid(),
        "token": uuid.uuid4().hex,
    }
    blocked_lock = _acquire_lock(root, lock_payload, run_id)
    if blocked_lock is not None:
        return blocked_lock

    dev_script = root / "dev" / "f-logic"
    if not dev_script.is_file():
        _clear_lock(root, lock_payload)
        return response_envelope(status="ERROR", reason="dev_entry_missing", next_ops=[])

    # Фильтрация не должна менять план следующего назначения.
    run_plan = root / ".cursor" / "tmp" / f"plan-{lock_payload['token']}.json"
    run_plan.parent.mkdir(parents=True, exist_ok=True)
    run_plan.write_text(json.dumps(plan, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
    cmd = [
        str(dev_script),
        "--timeout",
        str(timeout_sec),
        "test:plan",
        "--plan",
        str(run_plan.relative_to(root)),
        "--events",
        events_rel,
        "--results",
        results_rel,
    ]
    env = os.environ.copy()
    env.pop("F_LOGIC_PLAN_FAST", None)
    if isinstance(payload.get("planEnv"), dict) and not task_id:
        for key, value in payload["planEnv"].items():
            env[str(key)] = str(value)
    elif isinstance(payload.get("planEnv"), dict) and task_id:
        forbidden = {k for k in payload["planEnv"] if k.startswith("F_LOGIC_PLAN_") and k != "F_LOGIC_PLAN_MARKER_DIR"}
        if forbidden:
            run_plan.unlink(missing_ok=True)
            _clear_lock(root, lock_payload)
            return response_envelope(status="BLOCKED", reason="test_plan_substitute", next_ops=[])

    env["F_LOGIC_WORKSPACE_ROOT"] = str(root)
    env["F_LOGIC_TESTS_OWNER_RUN_ID"] = run_id
    env["F_LOGIC_TESTS_OWNER_LABEL"] = owner_label
    env["WORKFLOW_CID_FILE"] = str(_cid_file(root, lock_payload))
    proc = None
    try:
        proc = subprocess.run(
            cmd,
            cwd=root,
            capture_output=True,
            text=True,
            timeout=timeout_sec + 3,
            env=env,
        )
    except subprocess.TimeoutExpired:
        _finalize_timeout_events(events_path, run_id, plan.get("cases", []))
        return response_envelope(
            status="FAILED",
            reason="test_external_timeout",
            data={"runId": run_id, "eventsPath": events_rel},
            next_ops=["test"],
        )
    except OSError as exc:
        _clear_lock(root, lock_payload)
        return response_envelope(status="ERROR", reason="test_spawn_failed", data={"detail": str(exc)}, next_ops=[])
    finally:
        run_plan.unlink(missing_ok=True)
        cleaned = _cleanup_owned_container(root, lock_payload)
        if cleaned:
            _clear_lock(root, lock_payload)
    if not cleaned:
        return response_envelope(status="BLOCKED", reason="container_owner_mismatch", next_ops=[])

    if (
        isinstance(payload.get("timeout"), int)
        and proc is not None
        and proc.returncode != 0
        and events_path
        and events_path.is_file()
    ):
        evs = [
            json.loads(line)
            for line in events_path.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]
        started = any(e.get("kind") == "start" for e in evs)
        ended = any(e.get("kind") == "end" for e in evs)
        if started and not ended:
            _finalize_timeout_events(events_path, run_id, plan.get("cases", []))
            return response_envelope(
                status="FAILED",
                reason="test_external_timeout",
                data={"runId": run_id, "eventsPath": events_rel},
                next_ops=["test"],
            )

    summary: dict[str, Any] = {}
    if results_path.is_file():
        try:
            summary = json.loads(results_path.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError):
            summary = {}

    if proc is not None and proc.returncode != 0 and not summary:
        return response_envelope(
            status="FAILED",
            reason="test_failed",
            data={"runId": run_id, "exitCode": proc.returncode},
            next_ops=["test"],
        )

    summary = _enrich_results_summary(
        root,
        summary,
        plan=plan,
        events_path=events_path,
        results_path=results_path,
        run_id=run_id,
        selection_id=str(selection_id) if selection_id else None,
    )

    ok, reason = _summarize_ok(summary, events_path)
    if proc is not None and proc.returncode != 0 and ok:
        ok = False
        reason = "test_failed"

    status = "OK" if ok else "FAILED"
    data: dict[str, Any] = {
        "runId": run_id,
        "selectionId": selection_id,
        "eventsPath": events_rel,
        "resultsPath": results_rel,
        "exitCode": proc.returncode if proc else 1,
        "containerBefore": inspect_before,
        "containerAfter": _docker_inspect(tests_container),
        "summary": summary,
        "assignedKeys": [_case_key(entry) for entry in plan.get("cases", [])],
        "revision": summary.get("revision") or plan.get("revision"),
    }
    if proc and proc.stderr.strip():
        data["stderr"] = proc.stderr[-4000:]
    return response_envelope(
        status=status,
        reason=reason if ok else reason,
        action="NONE",
        data=data,
        next_ops=[] if ok else ["test"],
    )


def _read_events(path: Path | None) -> list[dict[str, Any]]:
    if path is None or not path.is_file():
        return []
    out: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            out.append(json.loads(line))
    return out


def _enrich_results_summary(
    root: Path,
    summary: dict[str, Any],
    *,
    plan: dict[str, Any],
    events_path: Path | None,
    results_path: Path | None,
    run_id: str,
    selection_id: str | None,
) -> dict[str, Any]:
    if not results_path:
        return summary
    events = _read_events(events_path)
    discovered = list(plan.get("cases") or [])
    report = synthesize_results_report(
        plan={**plan, "selectionId": selection_id or plan.get("selectionId"), "runId": run_id},
        discovered=discovered,
        events=events,
        command="workflow.test",
        run_id=run_id,
        attempt=1,
        log_path=(
            str(results_path.relative_to(root))
            if str(results_path).startswith(str(root))
            else str(results_path)
        ),
    )
    merged = {**summary, **report}
    if plan.get("assignment"):
        merged.update({key: plan.get(key) for key in ("assignment", "launch", "step", "scope")})
        merged["proofPaths"]["events"] = str(events_path.relative_to(root))
        merged["proofPaths"]["results"] = str(results_path.relative_to(root))
    try:
        results_path.write_text(json.dumps(merged, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    except OSError:
        pass
    return merged


def _case_key_event(entry: dict[str, Any]) -> str:
    return "\x00".join(
        [
            str(entry.get("path")),
            str(entry.get("fullName")),
            str(entry.get("id")),
            str(entry.get("variant", "default")),
            str(entry.get("profile")),
            str(entry.get("repeat", 1)),
        ]
    )


def _finalize_timeout_events(
    events_path: Path | None,
    run_id: str,
    plan_cases: list[dict[str, Any]],
) -> None:
    if events_path is None or not events_path.is_file():
        return
    lines = events_path.read_text(encoding="utf-8").splitlines()
    events = [json.loads(line) for line in lines if line.strip()]
    started_keys = {e.get("caseKey") for e in events if e.get("kind") == "start"}
    finished = {e.get("caseKey") for e in events if e.get("kind") == "finish"}
    pending = [k for k in started_keys if k and k not in finished]
    planned_keys = [_case_key_event(entry) for entry in plan_cases if isinstance(entry, dict)]
    sink = events_path.open("a", encoding="utf-8")
    total = max((int(e.get("total") or 0) for e in events), default=max(len(planned_keys), 1))
    finished_count = sum(
        1 for e in events if e.get("kind") == "finish" and e.get("outcome") not in ("DUPLICATE",)
    )

    def emit_finish(key: str, outcome: str) -> None:
        nonlocal finished_count
        finished_count += 1
        parts = str(key).split("\x00")
        case_id = parts[2] if len(parts) > 2 else None
        sink.write(
            json.dumps(
                {
                    "kind": "finish",
                    "runId": run_id,
                    "caseKey": key,
                    "caseId": case_id,
                    "outcome": outcome,
                    "timestamp": "",
                    "total": total,
                    "started": finished_count,
                    "finished": finished_count,
                    "remaining": max(0, total - finished_count),
                },
                ensure_ascii=False,
            )
            + "\n"
        )

    for key in pending:
        emit_finish(str(key), "CANCELLED")
    for key in planned_keys:
        if key not in started_keys and key not in finished:
            emit_finish(key, "MISSING")
    sink.close()
