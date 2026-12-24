"""Загрузка и валидация workflow.json (схема, роли, модели, пределы)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

MODEL_KEY_RE = re.compile(r"^[A-Z][0-9]+$")

from .json_strict import JsonStrictError, load_strict_object_bytes

ROLE_KEYS = frozenset({"orchestrator", "executor", "fallbackExecutor", "reviewer"})

CONTRACT_LIMITS: dict[str, int] = {
    "primary": 3,
    "fallback": 3,
    "earlySwitch": 2,
    "reviews": 8,
    "sameInfra": 2,
}

TIMEOUT_KEYS = frozenset({"list", "targeted", "integration", "full"})
TIMEOUT_MAX: dict[str, int] = {
    "list": 60,
    "targeted": 180,
    "integration": 600,
    "full": 1800,
}

CONTAINER_KEYS = frozenset({"tests", "server"})
CONTAINERS_FIXED = {"tests": "f-logic-tests", "server": "f-logic-server"}

POLICY_KEYS = frozenset({"parallelTasks", "localCommit", "push", "architectureRequired"})
POLICY_FIXED = {
    "parallelTasks": 1,
    "localCommit": True,
    "push": False,
    "architectureRequired": True,
}

ALLOWED_CONFIG_KEYS = frozenset(
    {"schema", "roles", "models", "limits", "timeouts", "containers", "policy"}
)

CONFIG_ACTORS = frozenset({"owner", "senior"})


@dataclass(frozen=True)
class ConfigOutcome:
    status: str
    reason: str
    snapshot: dict[str, Any] | None = None
    unavailable_models: list[str] | None = None
    resume_unavailable: list[str] | None = None
    field_path: str | None = None


def load_config_file(path: Path) -> dict[str, Any]:
    try:
        return load_strict_object_bytes(path.read_bytes())
    except JsonStrictError as exc:
        if str(exc.args[0] if exc.args else "") == "duplicate_key":
            raise JsonStrictError("duplicate_key") from exc
        raise


def normalize_snapshot(raw: dict[str, Any]) -> dict[str, Any]:
    import json

    return json.loads(json.dumps(raw, ensure_ascii=False, sort_keys=True))


def _non_empty_str(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _is_strict_int(value: Any) -> bool:
    return type(value) is int


def _validate_dict_exact(
    section: Any,
    required: frozenset[str],
    *,
    str_fields: frozenset[str] | None = None,
    int_fields: frozenset[str] | None = None,
    bool_fields: frozenset[str] | None = None,
) -> bool:
    if not isinstance(section, dict):
        return False
    if set(section) != required:
        return False
    str_fields = str_fields or frozenset()
    int_fields = int_fields or frozenset()
    bool_fields = bool_fields or frozenset()
    for key in required:
        value = section.get(key)
        if key in str_fields and not _non_empty_str(value):
            return False
        if key in int_fields and not _is_strict_int(value):
            return False
        if key in bool_fields and not isinstance(value, bool):
            return False
    return True


def validate_structure_schema(config: dict[str, Any]) -> tuple[str | None, str | None]:
    schema = config.get("schema")
    if schema is None or type(schema) is not int or schema != 1:
        if "schema" not in config:
            return "role_model_missing", "schema"
        return "schema_version", "schema"
    extra = set(config) - ALLOWED_CONFIG_KEYS
    if extra:
        return "unknown_fields", next(iter(sorted(extra)))
    roles = config.get("roles")
    models = config.get("models")
    if not isinstance(roles, dict):
        return "role_model_missing", "roles"
    if not isinstance(models, dict):
        return "role_model_missing", "models"
    if set(roles) != ROLE_KEYS:
        unknown = set(roles) - ROLE_KEYS
        missing = ROLE_KEYS - set(roles)
        if unknown:
            return "role_model_missing", f"roles.{next(iter(sorted(unknown)))}"
        if missing:
            return "role_model_missing", f"roles.{next(iter(sorted(missing)))}"
        return "role_model_missing", None
    model_values = {v for v in models.values() if isinstance(v, str)}
    for role, model_key in roles.items():
        if not _non_empty_str(model_key):
            return "role_model_missing", f"roles.{role}"
        if model_key in model_values:
            return "role_model_missing", f"roles.{role}"
        if model_key not in models:
            return "role_model_missing", f"models.{model_key}"
    for model_key, model_id in models.items():
        if not _non_empty_str(model_key) or not MODEL_KEY_RE.match(model_key):
            return "role_model_missing", f"models.{model_key}"
        if not _non_empty_str(model_id):
            return "role_model_missing", f"models.{model_key}"
    if not isinstance(config.get("limits"), dict):
        return "role_model_missing", "limits"
    if set(config["limits"]) != set(CONTRACT_LIMITS):
        missing = set(CONTRACT_LIMITS) - set(config["limits"])
        extra_l = set(config["limits"]) - set(CONTRACT_LIMITS)
        if missing:
            key = next(iter(missing))
            return "role_model_missing", f"limits.{key}"
        if extra_l:
            key = next(iter(extra_l))
            return "role_model_missing", f"limits.{key}"
    for key in CONTRACT_LIMITS:
        if not _is_strict_int(config["limits"].get(key)):
            return "role_model_missing", f"limits.{key}"
    if not _validate_dict_exact(
        config.get("timeouts"),
        TIMEOUT_KEYS,
        int_fields=TIMEOUT_KEYS,
    ):
        to = config.get("timeouts")
        if not isinstance(to, dict):
            return "role_model_missing", "timeouts"
        unknown = set(to) - TIMEOUT_KEYS
        if unknown:
            return "role_model_missing", f"timeouts.{next(iter(sorted(unknown)))}"
        for key in TIMEOUT_KEYS:
            if key not in to:
                return "role_model_missing", f"timeouts.{key}"
            if not _is_strict_int(to.get(key)):
                return "role_model_missing", f"timeouts.{key}"
        return "role_model_missing", "timeouts"
    if not _validate_dict_exact(
        config.get("containers"),
        CONTAINER_KEYS,
        str_fields=CONTAINER_KEYS,
    ):
        cont = config.get("containers")
        if not isinstance(cont, dict):
            return "role_model_missing", "containers"
        unknown = set(cont) - CONTAINER_KEYS
        if unknown:
            return "role_model_missing", f"containers.{next(iter(sorted(unknown)))}"
        for key in CONTAINER_KEYS:
            if key not in cont:
                return "role_model_missing", f"containers.{key}"
            if not _non_empty_str(cont.get(key)):
                return "role_model_missing", f"containers.{key}"
        return "role_model_missing", "containers"
    if not _validate_dict_exact(
        config.get("policy"),
        POLICY_KEYS,
        int_fields=frozenset({"parallelTasks"}),
        bool_fields=frozenset({"localCommit", "push", "architectureRequired"}),
    ):
        pol = config.get("policy")
        if not isinstance(pol, dict):
            return "role_model_missing", "policy"
        unknown = set(pol) - POLICY_KEYS
        if unknown:
            return "role_model_missing", f"policy.{next(iter(sorted(unknown)))}"
        for key in POLICY_KEYS:
            if key not in pol:
                return "role_model_missing", f"policy.{key}"
            val = pol.get(key)
            if key == "parallelTasks" and not _is_strict_int(val):
                return "role_model_missing", f"policy.{key}"
            if key != "parallelTasks" and not isinstance(val, bool):
                return "role_model_missing", f"policy.{key}"
        return "role_model_missing", "policy"
    section_exact: dict[str, frozenset[str]] = {
        "limits": frozenset(CONTRACT_LIMITS),
        "timeouts": TIMEOUT_KEYS,
        "containers": CONTAINER_KEYS,
        "policy": POLICY_KEYS,
    }
    for section, declared in section_exact.items():
        sec = config.get(section)
        if not isinstance(sec, dict):
            continue
        if set(sec) != declared:
            unknown = set(sec) - declared
            missing = declared - set(sec)
            if unknown:
                key = next(iter(sorted(unknown)))
                return "role_model_missing", f"{section}.{key}"
            if missing:
                key = next(iter(sorted(missing)))
                return "role_model_missing", f"{section}.{key}"
    return None, None


def validate_fixed_contract_values(config: dict[str, Any]) -> tuple[str | None, str | None]:
    limits = config["limits"]
    for key, value in CONTRACT_LIMITS.items():
        if limits.get(key) != value:
            return "limit_out_of_policy", f"limits.{key}"

    containers = config["containers"]
    for key, value in CONTAINERS_FIXED.items():
        if containers.get(key) != value:
            return "limit_out_of_policy", f"containers.{key}"

    policy = config["policy"]
    for key, value in POLICY_FIXED.items():
        if policy.get(key) != value:
            return "limit_out_of_policy", f"policy.{key}"

    timeouts = config["timeouts"]
    for key, maximum in TIMEOUT_MAX.items():
        val = timeouts.get(key)
        if not _is_strict_int(val) or val < 1 or val > maximum:
            return "limit_out_of_policy", f"timeouts.{key}"

    if containers["tests"] == containers["server"]:
        return "limit_out_of_policy", "containers.tests"

    return None, None


def available_model_ids(capabilities: dict[str, Any]) -> frozenset[str]:
    entries = capabilities.get("models") or []
    ids: set[str] = set()
    if isinstance(entries, list):
        for item in entries:
            if isinstance(item, dict):
                mid = item.get("modelId")
                if isinstance(mid, str) and mid:
                    ids.add(mid)
    return frozenset(ids)


def resume_flags(capabilities: dict[str, Any]) -> dict[str, bool]:
    result: dict[str, bool] = {}
    for item in capabilities.get("models") or []:
        if isinstance(item, dict):
            mid = item.get("modelId")
            if isinstance(mid, str) and mid:
                result[mid] = bool(item.get("resume"))
    return result


def validate_model_availability(
    config: dict[str, Any], capabilities: dict[str, Any]
) -> tuple[str | None, list[str]]:
    avail = available_model_ids(capabilities)
    missing: list[str] = []
    roles = config["roles"]
    models = config["models"]
    for role in ROLE_KEYS:
        model_key = roles[role]
        model_id = models[model_key]
        if model_id not in avail:
            missing.append(model_id)
    if missing:
        return "model_unavailable", sorted(set(missing))
    return None, []


def resume_unavailable_models(
    config: dict[str, Any], capabilities: dict[str, Any]
) -> list[str]:
    flags = resume_flags(capabilities)
    blocked: list[str] = []
    for role in ROLE_KEYS:
        model_id = config["models"][config["roles"][role]]
        if model_id in flags and not flags[model_id]:
            blocked.append(model_id)
    return sorted(set(blocked))


def evaluate_config(
    *,
    actor: str,
    config: dict[str, Any],
    capabilities: dict[str, Any],
) -> ConfigOutcome:
    if actor not in CONFIG_ACTORS:
        return ConfigOutcome(status="DENIED", reason="agent_limit_override_denied")

    structure_err, field_path = validate_structure_schema(config)
    if structure_err:
        return ConfigOutcome(status="INVALID", reason=structure_err, field_path=field_path)

    fixed_err, field_path = validate_fixed_contract_values(config)
    if fixed_err:
        return ConfigOutcome(status="INVALID", reason=fixed_err, field_path=field_path)

    model_err, unavailable = validate_model_availability(config, capabilities)
    if model_err:
        return ConfigOutcome(
            status="DENIED",
            reason=model_err,
            unavailable_models=unavailable,
        )

    resume_unavail = resume_unavailable_models(config, capabilities)
    snap = normalize_snapshot(config)
    return ConfigOutcome(
        status="OK",
        reason="config_valid",
        snapshot=snap,
        unavailable_models=[],
        resume_unavailable=resume_unavail,
    )