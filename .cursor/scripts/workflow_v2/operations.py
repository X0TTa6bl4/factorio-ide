"""Обработчики операций CLI (WF-01: config)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .config import CONFIG_ACTORS, evaluate_config, load_config_file
from .digest import digest_for_config
from .json_strict import JsonStrictError
from .envelope import response_envelope
from .paths import resolve_inside_root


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