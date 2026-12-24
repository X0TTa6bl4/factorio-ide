"""Чистый допуск draft без записи (WF-02)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .json_strict import JsonStrictError, load_strict_object_bytes
from .paths import resolve_inside_root
from .validate_task import validate_task_at


def evaluate_draft_admission(
    root: Path,
    task_path: str,
    requirements_path: str,
    decision: dict[str, Any],
) -> dict[str, Any]:
    resolved_task = resolve_inside_root(root, task_path)
    if resolved_task is None or not resolved_task.is_file():
        return {"allowed": False, "status": "draft", "violations": [{"id": "PATH-TASK"}]}

    actor = str(decision.get("actor") or "author")
    if str(decision.get("decision")) != "approve":
        return {"allowed": False, "status": "draft", "violations": [{"id": "DECISION"}]}

    req_resolved = resolve_inside_root(root, requirements_path)
    if req_resolved is None or not req_resolved.is_file():
        violations: list[dict[str, Any]] = [{"id": "REQ-MISSING"}]
    else:
        try:
            load_strict_object_bytes(req_resolved.read_bytes())
        except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
            violations = [{"id": "REQ-PARSE"}]
        else:
            violations = validate_task_at(
                root,
                task_path,
                actor=actor,
                requirements_path=requirements_path,
            )

    if violations:
        return {"allowed": False, "status": "draft", "violations": violations}

    return {"allowed": True, "status": "planned", "violations": []}