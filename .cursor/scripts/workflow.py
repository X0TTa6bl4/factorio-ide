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
from workflow_v2.operations import (  # noqa: E402
    handle_approve_op,
    handle_architecture_op,
    handle_close_op,
    handle_config,
    handle_create_op,
    handle_new_launch_op,
    handle_next_op,
    handle_register_op,
    handle_return_op,
    handle_review_op,
    handle_block_op,
    handle_resume_op,
    handle_step_complete_op,
    handle_step_start_op,
    handle_submit_op,
    handle_stats_op,
    handle_test_op,
    handle_validate,
)
from workflow_v2.repo import WorkflowRootError, find_workflow_root  # noqa: E402

KNOWN_OPS = frozenset(
    {
        "approve",
        "architecture",
        "block",
        "close",
        "config",
        "create",
        "new-launch",
        "next",
        "register",
        "resume",
        "return",
        "review",
        "step-complete",
        "step-start",
        "submit",
        "stats",
        "test",
        "validate",
    }
)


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
    expected_seq = body.get("expectedSeq")
    epic_id = body.get("epic")
    task_id = body.get("task")
    step_id = body.get("step")

    if op == "config":
        emit_response(handle_config(root, actor=actor, payload=payload))

    if op == "create":
        emit_response(
            handle_create_op(root, actor=actor, request_id=request_id, payload=payload)
        )

    if op == "test":
        emit_response(
            handle_test_op(
                root,
                actor=actor,
                request_id=request_id,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                task_id=task_id if isinstance(task_id, str) else None,
                step_id=step_id if isinstance(step_id, str) else None,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "submit":
        emit_response(
            handle_submit_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                task_id=task_id if isinstance(task_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "review":
        emit_response(
            handle_review_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                task_id=task_id if isinstance(task_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "return":
        emit_response(
            handle_return_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "block":
        emit_response(
            handle_block_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "validate":
        emit_response(handle_validate(root, actor=actor, payload=payload))

    if op == "next":
        emit_response(
            handle_next_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "resume":
        emit_response(
            handle_resume_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "step-start":
        emit_response(
            handle_step_start_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                task_id=task_id if isinstance(task_id, str) else None,
                step_id=step_id if isinstance(step_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "step-complete":
        emit_response(
            handle_step_complete_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                task_id=task_id if isinstance(task_id, str) else None,
                step_id=step_id if isinstance(step_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "approve":
        emit_response(
            handle_approve_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                task_id=task_id if isinstance(task_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "close":
        emit_response(
            handle_close_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                task_id=task_id if isinstance(task_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "new-launch":
        emit_response(
            handle_new_launch_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "register":
        emit_response(
            handle_register_op(
                root,
                actor=actor,
                epic_id=epic_id if isinstance(epic_id, str) else None,
                task_id=task_id if isinstance(task_id, str) else None,
                request_id=request_id,
                expected_seq=expected_seq if isinstance(expected_seq, int) else None,
                payload=payload,
            )
        )

    if op == "architecture":
        emit_response(handle_architecture_op(
            root, actor=actor, epic_id=epic_id, request_id=request_id,
            expected_seq=expected_seq, payload=payload,
        ))

    if op == "stats":
        emit_response(
            handle_stats_op(
                root,
                actor=actor,
                epic_id=epic_id,
                expected_seq=expected_seq,
                payload=payload,
            )
        )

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
