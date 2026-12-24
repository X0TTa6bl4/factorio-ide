#!/usr/bin/env python3
"""Единый вход CLI workflow V2 — python3 -B .cursor/scripts/workflow.py OP --request PATH."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_SCRIPTS = Path(__file__).resolve().parent
if str(_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS))

from workflow_v2.envelope import (  # noqa: E402
    emit_response,
    load_request,
    response_envelope,
    validate_request_envelope,
)
from workflow_v2.json_strict import JsonStrictError  # noqa: E402
from workflow_v2.operations import handle_config, handle_create_op, handle_validate  # noqa: E402
from workflow_v2.repo import WorkflowRootError, find_workflow_root  # noqa: E402

KNOWN_OPS = frozenset({"config", "create", "validate"})


class _WorkflowArgumentParser(argparse.ArgumentParser):
    def error(self, message: str) -> None:  # noqa: ARG002 — контракт CLI вместо usage
        emit_response(
            response_envelope(status="INVALID", reason="request_parse", next_ops=[])
        )


def main(argv: list[str] | None = None) -> None:
    parser = _WorkflowArgumentParser(description="Workflow V2 CLI")
    parser.add_argument("op", nargs="?", default="", help="операция (config, …)")
    parser.add_argument("--request", default=None, help="путь к JSON-запросу или - для stdin")
    args = parser.parse_args(argv)

    op = (args.op or "").strip()
    if not op or op not in KNOWN_OPS:
        emit_response(
            response_envelope(
                status="INVALID",
                reason="unknown_command",
                data={"op": op} if op else {},
                next_ops=[],
            )
        )

    if args.request is None:
        emit_response(response_envelope(status="INVALID", reason="request_parse", next_ops=[]))

    try:
        root = find_workflow_root()
    except WorkflowRootError:
        emit_response(response_envelope(status="ERROR", reason="git_root_unavailable", next_ops=[]))

    try:
        body = load_request(
            args.request,
            stdin=args.request == "-",
            root=root,
        )
    except JsonStrictError as exc:
        reason = "duplicate_key" if exc.args and exc.args[0] == "duplicate_key" else "request_parse"
        emit_response(response_envelope(status="INVALID", reason=reason, next_ops=[]))
    except (OSError, ValueError, UnicodeDecodeError, json.JSONDecodeError):
        emit_response(
            response_envelope(status="INVALID", reason="request_parse", next_ops=[])
        )

    err = validate_request_envelope(body, op=op)
    if err:
        emit_response(
            response_envelope(status="INVALID", reason=err, next_ops=[])
        )

    actor = body["actor"]
    payload = body["payload"]
    request_id = body["requestId"]

    if op == "config":
        emit_response(handle_config(root, actor=actor, payload=payload))

    if op == "create":
        emit_response(
            handle_create_op(root, actor=actor, request_id=request_id, payload=payload)
        )

    if op == "validate":
        emit_response(handle_validate(root, actor=actor, payload=payload))

    emit_response(
        response_envelope(status="ERROR", reason="unreachable", next_ops=[])
    )


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:  # noqa: BLE001 — инфраструктурный ответ CLI без утечки входа
        emit_response(
            response_envelope(
                status="ERROR",
                reason="internal",
                next_ops=[],
            )
        )