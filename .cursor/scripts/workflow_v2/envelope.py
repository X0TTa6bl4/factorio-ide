"""Разбор запроса CLI и формирование ответа."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

from .json_strict import JsonStrictError, load_strict_object_bytes
from .paths import resolve_inside_root

EXIT_BY_STATUS = {
    "OK": 0,
    "WAIT": 0,
    "FAILED": 1,
    "INVALID": 2,
    "DENIED": 3,
    "BLOCKED": 4,
    "ERROR": 5,
}

KNOWN_ACTORS = frozenset(
    {"owner", "senior", "author", "orchestrator", "executor", "reviewer"}
)

REQUEST_KEYS = frozenset(
    {"schema", "epic", "task", "step", "actor", "requestId", "expectedSeq", "payload"}
)

CONFIG_PAYLOAD_KEYS = frozenset({"configPath", "capabilities"})

CREATE_PAYLOAD_KEYS = frozenset({"author", "kind", "slug", "parent", "template", "fields"})

VALIDATE_PAYLOAD_KEYS = frozenset({"path", "author", "requirementsPath"})

NEXT_PAYLOAD_KEYS = frozenset(
    {
        "launch",
        "configPath",
        "capabilities",
        "testsSnapshotPath",
        "role",
        "chatId",
        "previousLaunch",
        "recoverChat",
        "resumeConfig",
    }
)

REGISTER_PAYLOAD_KEYS = frozenset(
    {
        "agentId",
        "assignment",
        "launch",
        "task",
        "phase",
        "role",
        "modelId",
        "chatId",
        "revision",
        "reviewPass",
        "verdict",
    }
)

REVIEW_PAYLOAD_KEYS = frozenset({"reportPath", "digest"})
RETURN_PAYLOAD_KEYS = frozenset({"reason", "affected", "evidence"})
BLOCK_PAYLOAD_KEYS = frozenset({"reason", "affected", "evidence"})

RESUME_PAYLOAD_KEYS = frozenset({"launch", "queuePath", "action", "summaryPath", "externalIds"})

STEP_START_PAYLOAD_KEYS = frozenset({"step", "path", "revision"})

STEP_COMPLETE_PAYLOAD_KEYS = frozenset({"step", "path", "evidence"})

APPROVE_PAYLOAD_KEYS = frozenset({"path", "revision", "decisionPath"})

CLOSE_PAYLOAD_KEYS = frozenset({"task", "launch", "revision", "evidence"})

NEW_LAUNCH_PAYLOAD_KEYS = frozenset(
    {"previousLaunch", "reason", "ownerDecision", "externalPort"}
)

SUBMIT_PAYLOAD_KEYS = frozenset({"resultPath", "digest", "eventsPath"})

CREATE_KINDS = frozenset(
    {"epic", "task", "bug", "step", "tests-step", "fix-up", "test-case", "test-matrix"}
)

CAPABILITY_KEYS = frozenset({"schema", "models"})

CAPABILITY_MODEL_KEYS = frozenset({"modelId", "resume"})

EPIC_REF_RE = re.compile(r"^\d{4}$")


def load_request(path: str | None, *, stdin: bool, root: Path | None = None) -> dict[str, Any]:
    if stdin or path == "-":
        raw_bytes = sys.stdin.buffer.read()
    elif path:
        if root is not None:
            resolved = resolve_inside_root(root, path)
            if resolved is None or not resolved.is_file():
                raise ValueError("request_path")
            raw_bytes = resolved.read_bytes()
        else:
            raw_bytes = Path(path).read_bytes()
    else:
        raise ValueError("no_request")
    return load_strict_object_bytes(raw_bytes)


def _optional_epic_ref(value: Any, field: str) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str) or not EPIC_REF_RE.match(value):
        return f"request_{field}"
    return None


def validate_capabilities_shape(capabilities: Any) -> str | None:
    if not isinstance(capabilities, dict):
        return "capabilities"
    extra = set(capabilities) - CAPABILITY_KEYS
    if extra:
        return "capabilities_unknown"
    schema = capabilities.get("schema")
    if type(schema) is not int or schema != 1:
        return "capabilities_schema"
    models = capabilities.get("models")
    if not isinstance(models, list):
        return "capabilities_models"
    seen_ids: set[str] = set()
    for item in models:
        if not isinstance(item, dict):
            return "capabilities_models"
        extra_item = set(item) - CAPABILITY_MODEL_KEYS
        if extra_item:
            return "capabilities_models"
        mid = item.get("modelId")
        if not isinstance(mid, str) or not mid.strip():
            return "capabilities_models"
        if not isinstance(item.get("resume"), bool):
            return "capabilities_models"
        if mid in seen_ids:
            return "capabilities_models"
        seen_ids.add(mid)
    return None


def validate_create_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - CREATE_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    kind = payload.get("kind")
    if not isinstance(kind, str) or kind not in CREATE_KINDS:
        return "create_kind"
    slug = payload.get("slug")
    if not isinstance(slug, str) or not slug.strip():
        return "create_slug"
    parent = payload.get("parent")
    if parent is not None and not isinstance(parent, str):
        return "create_parent"
    fields = payload.get("fields")
    if fields is not None and not isinstance(fields, dict):
        return "create_fields"
    template = payload.get("template")
    if template is not None and not isinstance(template, str):
        return "create_template"
    author = payload.get("author")
    if author is not None and not isinstance(author, str):
        return "create_author"
    return None


def validate_validate_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - VALIDATE_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    path = payload.get("path")
    if not isinstance(path, str) or not path:
        return "validate_path"
    author = payload.get("author")
    if author is not None and not isinstance(author, str):
        return "validate_author"
    req_path = payload.get("requirementsPath")
    if req_path is not None and not isinstance(req_path, str):
        return "validate_path"
    return None


def validate_next_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - NEXT_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    launch = payload.get("launch")
    if launch is not None and not isinstance(launch, str):
        return "next_launch"
    config_path = payload.get("configPath")
    if config_path is not None and not isinstance(config_path, str):
        return "config_path"
    if "capabilities" in payload:
        return validate_capabilities_shape(payload.get("capabilities"))
    return None


def validate_resume_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - RESUME_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    action = payload.get("action")
    if action is not None and not isinstance(action, str):
        return "resume_action"
    queue_path = payload.get("queuePath")
    if queue_path is not None and not isinstance(queue_path, str):
        return "queue_path"
    external_ids = payload.get("externalIds")
    if external_ids is not None:
        if not isinstance(external_ids, dict):
            return "payload_unknown"
        for key, value in external_ids.items():
            if not isinstance(key, str) or not isinstance(value, str):
                return "payload_unknown"
    return None


def validate_step_start_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - STEP_START_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    step = payload.get("step")
    if step is not None and not isinstance(step, str):
        return "step_id"
    path = payload.get("path")
    if path is not None and not isinstance(path, str):
        return "step_path"
    return None


def validate_step_complete_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - STEP_COMPLETE_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    evidence = payload.get("evidence")
    if evidence is not None and not isinstance(evidence, dict):
        return "evidence_shape"
    return None


def validate_approve_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - APPROVE_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    path = payload.get("path")
    if not isinstance(path, str) or not path:
        return "approve_path"
    decision_path = payload.get("decisionPath")
    if not isinstance(decision_path, str) or not decision_path:
        return "approve_path"
    revision = payload.get("revision")
    if revision is not None and not isinstance(revision, str):
        return "approve_revision"
    return None


def validate_close_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - CLOSE_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    if payload.get("task") is not None and not isinstance(payload.get("task"), str):
        return "close_payload"
    evidence = payload.get("evidence")
    if evidence is not None and not isinstance(evidence, dict):
        return "missing_evidence"
    return None


def validate_new_launch_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - NEW_LAUNCH_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    prev = payload.get("previousLaunch")
    if prev is not None and not isinstance(prev, str):
        return "new_launch_payload"
    return None


def validate_config_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - CONFIG_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    config_path = payload.get("configPath")
    if not isinstance(config_path, str) or not config_path:
        return "config_path"
    return validate_capabilities_shape(payload.get("capabilities"))


def validate_request_envelope(body: dict[str, Any], *, op: str | None = None) -> str | None:
    if not isinstance(body, dict):
        return "request_not_object"
    extra = set(body) - REQUEST_KEYS
    if extra:
        return "request_unknown"
    body_schema = body.get("schema")
    if type(body_schema) is not int or body_schema != 1:
        return "request_schema"
    actor = body.get("actor")
    if not isinstance(actor, str) or actor not in KNOWN_ACTORS:
        return "request_actor"
    request_id = body.get("requestId")
    if (not isinstance(request_id, str) or not request_id.strip()
            or any(c in request_id for c in ("/", "\\", "\x00"))):
        return "request_id"
    expected = body.get("expectedSeq")
    if expected is not None:
        if type(expected) is not int or expected < 0:
            return "request_seq"
        if op == "config" and expected > 0:
            return "request_seq"
    for ref in ("epic", "task", "step"):
        err = _optional_epic_ref(body.get(ref), ref)
        if err:
            return err
    if op == "config":
        if "epic" not in body or body.get("epic") is not None:
            return "request_epic"
        if "expectedSeq" not in body:
            return "request_seq"
        if "task" in body or "step" in body:
            return "request_extra"
    if op in ("create", "validate"):
        if body.get("epic") is not None:
            return "request_epic"
        if "task" in body or "step" in body:
            return "request_extra"
    if op == "next":
        if body.get("epic") is None:
            return "request_epic"
        if "task" in body or "step" in body:
            return "request_extra"
    if op in ("step-start", "step-complete", "approve"):
        if body.get("epic") is None:
            return "request_epic"
        if body.get("task") is None:
            return "request_task"
    if op == "step-start":
        if body.get("step") is None:
            return "request_step"
    if op == "step-complete":
        if body.get("step") is None:
            return "request_step"
    if op == "resume":
        if body.get("epic") is None:
            return "request_epic"
    if op == "close":
        if body.get("epic") is None:
            return "request_epic"
        if body.get("task") is None:
            return "request_task"
    if op == "register":
        if body.get("epic") is None:
            return "request_epic"
        if body.get("task") is None:
            return "request_task"
    if op == "new-launch":
        if body.get("epic") is None:
            return "request_epic"
    payload = body.get("payload")
    if not isinstance(payload, dict):
        return "request_payload"
    if op == "config":
        return validate_config_payload(payload)
    if op == "create":
        return validate_create_payload(payload)
    if op == "validate":
        return validate_validate_payload(payload)
    if op == "next":
        return validate_next_payload(payload)
    if op == "resume":
        return validate_resume_payload(payload)
    if op == "step-start":
        return validate_step_start_payload(payload)
    if op == "step-complete":
        return validate_step_complete_payload(payload)
    if op == "approve":
        return validate_approve_payload(payload)
    if op == "close":
        return validate_close_payload(payload)
    if op in ("architecture", "stats"):
        if not body.get("epic") or "task" in body or "step" in body:
            return "request_epic"
        if op == "architecture":
            if expected is None:
                return "request_seq"
            if (set(payload) != {"module", "revision", "verdict", "decisionPath"}
                    or not all(isinstance(v, str) and v.strip() for v in payload.values())
                    or payload["verdict"] not in ("APPROVED", "BLOCKED", "CHANGES_REQUIRED")):
                return "architecture_payload"
        elif set(payload) - {"scope", "format", "seq", "window"}:
            return "stats_source" if "eventsPath" in payload else "payload_unknown"
    if op == "new-launch":
        return validate_new_launch_payload(payload)
    if op == "register":
        return validate_register_payload(payload)
    if op == "submit":
        return validate_submit_payload(payload)
    if op == "review":
        return validate_review_payload(payload)
    if op == "return":
        return validate_return_payload(payload)
    if op == "block":
        return validate_block_payload(payload)
    return None


def validate_review_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - REVIEW_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    if not isinstance(payload.get("reportPath"), str):
        return "report_path"
    return None


def validate_return_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - RETURN_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    if not isinstance(payload.get("reason"), str):
        return "return_reason"
    return None


def validate_block_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - BLOCK_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    if not isinstance(payload.get("reason"), str):
        return "block_reason"
    return None


def validate_submit_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - SUBMIT_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    result_path = payload.get("resultPath")
    if result_path is not None and not isinstance(result_path, str):
        return "result_path"
    digest = payload.get("digest")
    if digest is not None and not isinstance(digest, str):
        return "submit_digest"
    events_path = payload.get("eventsPath")
    if events_path is not None and not isinstance(events_path, str):
        return "events_path"
    return None


def validate_register_payload(payload: dict[str, Any]) -> str | None:
    extra = set(payload) - REGISTER_PAYLOAD_KEYS
    if extra:
        return "payload_unknown"
    return None


def response_envelope(
    *,
    status: str,
    reason: str,
    data: dict[str, Any] | None = None,
    next_ops: list[str] | None = None,
    action: str = "NONE",
    seq: int = 0,
) -> dict[str, Any]:
    return {
        "schema": 1,
        "seq": seq,
        "status": status,
        "action": action,
        "reason": reason,
        "data": data or {},
        "next": next_ops if next_ops is not None else [],
    }


def emit_response(response: dict[str, Any]) -> None:
    status = response.get("status", "ERROR")
    code = EXIT_BY_STATUS.get(status, 5)
    for field in ("schema", "seq", "status", "action", "reason", "data", "next"):
        if field not in response:
            response = response_envelope(
                status="ERROR",
                reason="internal",
                data={"detail": f"missing field {field}"},
                next_ops=[],
            )
            code = 5
            break
    sys.stdout.write(json.dumps(response, ensure_ascii=False))
    sys.stdout.write("\n")
    raise SystemExit(code)
