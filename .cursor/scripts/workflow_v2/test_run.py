"""Операция test: единый прогон назначенной выборки (WF-06)."""

from __future__ import annotations

import json
import os
import subprocess
import uuid
from pathlib import Path
from typing import Any

from .config import CONTAINERS_FIXED
from .envelope import response_envelope
from .paths import resolve_inside_root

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


def _write_lock(root: Path, payload: dict[str, Any]) -> None:
    path = root / LOCK_REL
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")


def _clear_lock(root: Path, run_id: str) -> None:
    lock = _load_lock(root)
    if lock and lock.get("runId") == run_id:
        path = root / LOCK_REL
        if path.is_file():
            path.unlink()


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
    }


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


def handle_test(
    root: Path,
    *,
    actor: str,
    request_id: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor not in TEST_ACTORS:
        return response_envelope(status="DENIED", reason="test_actor", next_ops=[])
    selection_id = payload.get("selectionId")
    plan_path = payload.get("planPath")
    if not isinstance(plan_path, str):
        return response_envelope(status="INVALID", reason="test_plan_path", next_ops=["test"])
    resolved_plan = resolve_inside_root(root, plan_path)
    if resolved_plan is None or not resolved_plan.is_file():
        return response_envelope(status="INVALID", reason="test_plan_missing", data={"path": plan_path}, next_ops=["test"])
    try:
        plan = json.loads(resolved_plan.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return response_envelope(status="INVALID", reason="test_plan_parse", next_ops=["test"])
    plan_err = _validate_plan_shape(plan)
    if plan_err:
        return response_envelope(status="INVALID", reason=plan_err, next_ops=["test"])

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

    events_rel = payload.get("eventsPath")
    if not isinstance(events_rel, str):
        events_rel = f".cursor/tmp/test-run-{run_id}.jsonl"
    results_rel = payload.get("resultsPath")
    if not isinstance(results_rel, str):
        results_rel = f".cursor/tmp/test-run-{run_id}-results.json"
    events_path = resolve_inside_root(root, events_rel)
    results_path = resolve_inside_root(root, results_rel)
    if events_path is None or results_path is None:
        return response_envelope(status="INVALID", reason="test_output_path", next_ops=["test"])

    timeout_sec = payload.get("timeout")
    if not isinstance(timeout_sec, int) or timeout_sec < 1:
        timeout_sec = int(plan.get("timeout") or 600)

    plan = {**plan, "runId": run_id, "selectionId": selection_id}
    resolved_plan.write_text(json.dumps(plan, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")

    lock_payload = {
        "schema": 1,
        "runId": run_id,
        "ownerLabel": owner_label,
        "containerName": tests_container,
        "requestId": request_id,
    }
    inspect_before = _docker_inspect(tests_container)
    if inspect_before:
        lock_payload["containerId"] = inspect_before.get("id")

    _write_lock(root, lock_payload)

    dev_script = root / "dev" / "f-logic"
    if not dev_script.is_file():
        _clear_lock(root, run_id)
        return response_envelope(status="ERROR", reason="dev_entry_missing", next_ops=[])

    cmd = [
        str(dev_script),
        "--timeout",
        str(timeout_sec),
        "test:plan",
        "--plan",
        plan_path,
        "--events",
        events_rel,
        "--results",
        results_rel,
    ]
    env = os.environ.copy()
    env["F_LOGIC_WORKSPACE_ROOT"] = str(root)
    if isinstance(payload.get("planEnv"), dict):
        for key, value in payload["planEnv"].items():
            env[str(key)] = str(value)

    try:
        proc = subprocess.run(
            cmd,
            cwd=root,
            capture_output=True,
            text=True,
            timeout=timeout_sec + 120,
            env=env,
        )
    except subprocess.TimeoutExpired:
        _clear_lock(root, run_id)
        return response_envelope(
            status="FAILED",
            reason="test_external_timeout",
            data={"runId": run_id, "eventsPath": events_rel},
            next_ops=["test"],
        )
    except OSError as exc:
        _clear_lock(root, run_id)
        return response_envelope(status="ERROR", reason="test_spawn_failed", data={"detail": str(exc)}, next_ops=[])

    inspect_after = _docker_inspect(tests_container)
    _clear_lock(root, run_id)

    summary: dict[str, Any] = {}
    if results_path.is_file():
        try:
            summary = json.loads(results_path.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError):
            summary = {}

    ok = proc.returncode == 0 and summary.get("finished") == summary.get("total")
    status = "OK" if ok else "FAILED"
    data: dict[str, Any] = {
        "runId": run_id,
        "selectionId": selection_id,
        "eventsPath": events_rel,
        "resultsPath": results_rel,
        "exitCode": proc.returncode,
        "containerBefore": inspect_before,
        "containerAfter": inspect_after,
        "summary": summary,
        "assignedKeys": [_case_key(entry) for entry in plan.get("cases", [])],
    }
    if proc.stderr.strip():
        data["stderr"] = proc.stderr[-4000:]
    return response_envelope(
        status=status,
        reason="test_completed" if ok else "test_failed",
        action="NONE",
        data=data,
        next_ops=["test"] if not ok else [],
    )