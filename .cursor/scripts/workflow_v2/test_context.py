"""Связь операции test с назначением, plan.json и активным шагом (WF-06)."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from .envelope import response_envelope
from .journal import load_state, queue_dir_for_epic, resolve_epic_dir, task_root_for_number
from .paths import resolve_inside_root


def _load_task_plan(task_dir: Path) -> dict[str, Any] | None:
    path = task_dir / "plan.json"
    if not path.is_file():
        return None
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return None
    return doc if isinstance(doc, dict) else None


def _selection_entry(plan: dict[str, Any], selection_id: str) -> dict[str, Any] | None:
    for item in plan.get("selections") or []:
        if isinstance(item, dict) and str(item.get("id")) == selection_id:
            return item
    return None


def _normalize_step_key(value: str) -> str:
    match = re.match(r"(\d{4})", str(value))
    return match.group(1) if match else str(value)


def _step_allows_selection(task_plan: dict[str, Any], step_key: str, selection_id: str) -> bool:
    for step in task_plan.get("steps") or []:
        if not isinstance(step, dict):
            continue
        file_name = str(step.get("file") or "")
        if not file_name.startswith(step_key):
            continue
        sels = step.get("selections") or []
        return selection_id in [str(x) for x in sels]
    return False


def _filter_plan_cases(plan: dict[str, Any], selection: dict[str, Any]) -> dict[str, Any]:
    allowed = {
        (str(item.get("id")), str(item.get("variant", "default")))
        for item in (selection.get("cases") or [])
        if isinstance(item, dict)
    }
    cases = []
    for entry in plan.get("cases") or []:
        if not isinstance(entry, dict):
            continue
        key = (str(entry.get("id")), str(entry.get("variant", "default")))
        if key in allowed:
            cases.append(entry)
    out = dict(plan)
    # Каждая назначенная пара должна встретиться ровно один раз.
    present = {(str(case.get("id")), str(case.get("variant", "default"))) for case in cases}
    if len(allowed) != len(selection.get("cases") or []) or present != allowed:
        return {}
    out["cases"] = cases
    if selection.get("profile"):
        out["profile"] = selection.get("profile")
    if selection.get("timeout"):
        out["timeout"] = selection.get("timeout")
    out["selectionId"] = selection.get("id")
    return out


def resolve_assigned_test_plan(
    root: Path,
    *,
    epic_id: str | None,
    task_id: str | None,
    step_id: str | None,
    payload: dict[str, Any],
) -> tuple[dict[str, Any] | None, str | None]:
    """Вернуть (plan_dict, rel_plan_path) или (None, error_reason)."""
    selection_id = payload.get("selectionId")
    if not isinstance(selection_id, str) or not selection_id:
        return None, "test_selection_id"

    if not isinstance(task_id, str) or not task_id:
        plan_path = payload.get("planPath")
        if not isinstance(plan_path, str):
            return None, "test_plan_path"
        plan, err = _load_plan_file(root, plan_path, payload)
        if err or plan is None:
            return None, err or "test_plan_parse"
        return plan, plan_path

    if payload.get("planPayloadPath") is not None:
        return None, "test_plan_substitute"

    if not epic_id:
        return None, "request_epic"
    epic_dir = resolve_epic_dir(root, epic_id)
    if epic_dir is None:
        return None, "request_epic"

    state = load_state(queue_dir_for_epic(epic_dir))
    pkg = state.get("activePackage") if isinstance(state.get("activePackage"), dict) else {}
    req_phase = payload.get("phase")
    if isinstance(req_phase, str) and pkg.get("phase"):
        pkg_phase = str(pkg.get("phase")).upper()
        req = req_phase.upper()
        pkg_step = str(pkg.get("step") or "")
        if req != pkg_phase and not (req == "TESTS" and pkg_step in ("0100", "0100-tests.md")):
            return None, "test_phase_mismatch"

    task_root = task_root_for_number(epic_dir, task_id)
    if task_root is None:
        return None, "request_task"
    task_dir = task_root.parent
    task_plan = _load_task_plan(task_dir)
    if task_plan is None:
        return None, "task_plan_missing"

    selection = _selection_entry(task_plan, selection_id)
    if selection is None:
        return None, "test_selection_unknown"

    active_step_key: str | None = None
    if isinstance(pkg, dict) and str(pkg.get("task")) == str(task_id):
        pkg_step = pkg.get("step")
        if isinstance(pkg_step, str) and pkg_step.strip():
            active_step_key = _normalize_step_key(pkg_step)

    if not pkg.get("assignment") or pkg.get("task") != task_id:
        return None, "test_selection_scope"

    scope = str(payload.get("scope") or "step")
    if scope == "task":
        if str(selection.get("scope") or "step") != "task":
            return None, "test_selection_scope"
    elif scope == "step":
        if not active_step_key or (step_id is not None and step_id != active_step_key):
            return None, "test_selection_scope"
        if not _step_allows_selection(task_plan, active_step_key, selection_id):
            return None, "test_selection_scope"
    else:
        return None, "test_selection_scope"

    assigned_rel = selection.get("planPath")
    if not isinstance(assigned_rel, str) or not assigned_rel:
        return None, "test_plan_missing"

    if "planPath" in payload and str(payload.get("planPath")) != assigned_rel:
        return None, "test_plan_mismatch"

    plan, err = _load_plan_file(root, assigned_rel, payload, assigned=True)
    if err or plan is None:
        return None, err or "test_plan_parse"
    filtered = _filter_plan_cases(plan, selection)
    if not filtered.get("cases"):
        return None, "plan_cases"
    filtered["assignment"] = pkg["assignment"]
    filtered["launch"] = pkg.get("launch")
    filtered["step"] = active_step_key if scope == "step" else None
    filtered["scope"] = scope
    filtered["revision"] = pkg.get("revision")
    return filtered, assigned_rel


def submission_matches_selection(task_dir: Path, report: dict[str, Any], payload: dict[str, Any]) -> bool:
    plan = _load_task_plan(task_dir)
    if not plan:
        return False
    paths = report.get("proofPaths")
    if (not isinstance(paths, dict) or ("eventsPath" in payload and paths.get("events") != payload["eventsPath"])
            or paths.get("results") != payload.get("resultPath")):
        return False
    finals = {s.get("id") for s in plan.get("selections", []) if s.get("scope") == "task"}
    return not finals or (report.get("scope") == "task" and report.get("selectionId") in finals)


def _load_plan_file(
    root: Path,
    plan_path: str,
    payload: dict[str, Any],
    *,
    assigned: bool = False,
) -> tuple[dict[str, Any] | None, str | None]:
    resolved = resolve_inside_root(root, plan_path)
    if resolved is None or not resolved.is_file():
        return None, "test_plan_missing"
    try:
        plan = json.loads(resolved.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return None, "test_plan_parse"
    if not isinstance(plan, dict):
        return None, "test_plan_parse"
    if payload.get("planPayloadPath") is not None:
        return None, "test_plan_substitute"
    if assigned and "planPath" in payload:
        sub = str(payload.get("planPath"))
        if sub != plan_path:
            return None, "test_plan_mismatch"
    return plan, None


def blocked(reason: str, **data: Any) -> dict[str, Any]:
    return response_envelope(status="BLOCKED", reason=reason, data=data, next_ops=[])


def invalid(reason: str, **data: Any) -> dict[str, Any]:
    return response_envelope(status="INVALID", reason=reason, data=data, next_ops=["test"])
