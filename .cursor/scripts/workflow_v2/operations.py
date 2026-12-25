"""Обработчики операций CLI (WF-01 config, WF-02 create/validate)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .config import CONFIG_ACTORS, evaluate_config, load_config_file
from .create import handle_create as _handle_create
from .digest import digest_for_config
from .json_strict import JsonStrictError
from .envelope import response_envelope
from .paths import resolve_inside_root
from .journal_ops import (
    handle_architecture as handle_architecture_op,
    handle_approve,
    handle_block,
    handle_close,
    handle_new_launch,
    handle_next,
    handle_register,
    handle_resume,
    handle_return,
    handle_review,
    handle_step_complete,
    handle_step_start,
    handle_submit,
)
from .statistics import handle_stats
from .test_run import handle_test
from .validate_task import validate_task_at

VALIDATE_ACTORS = frozenset({"author", "senior"})


def handle_config(
    root: Path,
    *,
    actor: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor not in CONFIG_ACTORS:
        return response_envelope(
            status="DENIED",
            reason="agent_limit_override_denied",
            next_ops=[],
        )

    config_path = payload["configPath"]
    capabilities = payload["capabilities"]
    resolved = resolve_inside_root(root, config_path)
    if resolved is None or not resolved.is_file():
        return response_envelope(
            status="INVALID",
            reason="config_path",
            data={"path": config_path},
            next_ops=["config"],
        )
    try:
        config = load_config_file(resolved)
    except JsonStrictError as exc:
        reason = "duplicate_key" if exc.args and exc.args[0] == "duplicate_key" else "config_parse"
        return response_envelope(
            status="INVALID",
            reason=reason,
            data={"path": config_path},
            next_ops=["config"],
        )
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return response_envelope(
            status="INVALID",
            reason="config_parse",
            data={"path": config_path},
            next_ops=["config"],
        )

    outcome = evaluate_config(
        actor=actor,
        config=config,
        capabilities=capabilities,
    )

    if outcome.status != "OK":
        data: dict[str, Any] = {}
        if outcome.unavailable_models:
            data["unavailableModels"] = outcome.unavailable_models
        if outcome.field_path:
            data["field"] = outcome.field_path
            data["path"] = outcome.field_path
        return response_envelope(
            status=outcome.status,
            reason=outcome.reason,
            data=data,
            next_ops=["config"] if outcome.status == "INVALID" else [],
        )

    assert outcome.snapshot is not None
    digest = digest_for_config(outcome.snapshot)
    data = {
        "snapshot": outcome.snapshot,
        "digest": digest,
        "unavailableModels": outcome.unavailable_models or [],
    }
    if outcome.resume_unavailable:
        data["resumeUnavailable"] = outcome.resume_unavailable
    return response_envelope(
        status="OK",
        reason=outcome.reason,
        data=data,
        next_ops=[],
    )


def handle_create_op(
    root: Path,
    *,
    actor: str,
    request_id: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return _handle_create(root, actor=actor, request_id=request_id, payload=payload)


def handle_next_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_next(
        root,
        actor=actor,
        epic_id=epic_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_resume_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_resume(
        root,
        actor=actor,
        epic_id=epic_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_step_start_op(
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
    return handle_step_start(
        root,
        actor=actor,
        epic_id=epic_id,
        task_id=task_id,
        step_id=step_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_step_complete_op(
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
    return handle_step_complete(
        root,
        actor=actor,
        epic_id=epic_id,
        task_id=task_id,
        step_id=step_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_close_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_close(
        root,
        actor=actor,
        epic_id=epic_id,
        task_id=task_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_register_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_register(
        root,
        actor=actor,
        epic_id=epic_id,
        task_id=task_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_new_launch_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_new_launch(
        root,
        actor=actor,
        epic_id=epic_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_approve_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_approve(
        root,
        actor=actor,
        epic_id=epic_id,
        task_id=task_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_test_op(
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
    return handle_test(
        root,
        actor=actor,
        request_id=request_id,
        epic_id=epic_id,
        task_id=task_id,
        step_id=step_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_submit_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_submit(
        root,
        actor=actor,
        epic_id=epic_id,
        task_id=task_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_review_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    task_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_review(
        root,
        actor=actor,
        epic_id=epic_id,
        task_id=task_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_return_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_return(
        root,
        actor=actor,
        epic_id=epic_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_block_op(
    root: Path,
    *,
    actor: str,
    epic_id: str | None,
    request_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_block(
        root,
        actor=actor,
        epic_id=epic_id,
        request_id=request_id,
        expected_seq=expected_seq,
        payload=payload,
    )


def handle_validate(
    root: Path,
    *,
    actor: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor not in VALIDATE_ACTORS:
        return response_envelope(status="DENIED", reason="validate_denied", next_ops=[])
    path = payload.get("path")
    if not isinstance(path, str) or not path:
        return response_envelope(status="INVALID", reason="validate_path", next_ops=["validate"])
    req_path = payload.get("requirementsPath")
    if req_path is not None and not isinstance(req_path, str):
        return response_envelope(status="INVALID", reason="validate_path", next_ops=["validate"])
    violations = validate_task_at(
        root,
        path,
        actor=actor,
        requirements_path=req_path if isinstance(req_path, str) else None,
    )
    if violations:
        return response_envelope(
            status="INVALID",
            reason="validation_failed",
            data={"violations": violations},
            next_ops=[],
        )
    return response_envelope(
        status="OK",
        reason="valid",
        data={"violations": []},
        next_ops=["approve"],
    )


def handle_stats_op(
    root: Path,
    *,
    actor: str,
    epic_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return handle_stats(root, actor=actor, epic_id=epic_id, expected_seq=expected_seq, payload=payload)
