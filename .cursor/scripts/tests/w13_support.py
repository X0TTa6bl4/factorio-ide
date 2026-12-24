"""Помощники TESTS WF-01 fix-up 0013 (W13)."""

from __future__ import annotations

import copy
import importlib
import json
import math
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterator

from w01_support import (
    CONTRACT_LIMITS,
    DEFAULT_CAPABILITIES,
    REQUEST_REL,
    ROLE_KEYS,
    SCRIPTS_DIR,
    STATUS_TO_EXIT,
    TIMEOUT_MAX,
    WORKFLOW_PY,
    LaunchContext,
    assert_config_ok_envelope,
    assert_digest_matches_snapshot,
    assert_exit_matches_status,
    assert_response_envelope,
    digest_for_config,
    load_fixture as load_w01_fixture,
    require_config_snapshot,
)

_SCRIPTS = str(SCRIPTS_DIR)
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)

W13_FIXTURES = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0013-task-_-configuration-fix"
    / "media"
    / "0000"
    / "tests"
    / "fixtures"
)

W14_EXPECTED_REASONS = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0014-task-_-configuration-audit"
    / "media"
    / "0000"
    / "tests"
    / "fixtures"
    / "expected-reasons.json"
)

REQUEST_TOP_KEYS = ("schema", "epic", "actor", "requestId", "expectedSeq", "payload")


def load_expected_reject(variant_id: str) -> dict[str, Any]:
    table = json.loads(W14_EXPECTED_REASONS.read_text(encoding="utf-8"))
    if variant_id not in table:
        raise AssertionError(f"нет независимого ожидания отказа для {variant_id}")
    return table[variant_id]


def load_fixture(name: str) -> dict[str, Any]:
    path = W13_FIXTURES / name
    if path.is_file():
        return json.loads(path.read_text(encoding="utf-8"))
    return load_w01_fixture(name)


def baseline_config() -> dict[str, Any]:
    return copy.deepcopy(load_fixture("workflow-base.json"))


def approved_b_config() -> dict[str, Any]:
    return copy.deepcopy(load_fixture("workflow-W01-03-b.json"))


def shared_model_roles_config() -> dict[str, Any]:
    """Общая modelId при раздельных ролях (G1 на резерв и ревью)."""
    cfg = baseline_config()
    return cfg


def load_product_factory() -> Any:
    try:
        module = importlib.import_module("workflow_v2.context")
    except ModuleNotFoundError as exc:
        raise AssertionError(
            "отсутствует продуктовый вход workflow_v2.context.create_context_from_snapshot"
        ) from exc
    factory = getattr(module, "create_context_from_snapshot", None)
    if not callable(factory):
        raise AssertionError(
            "workflow_v2.context.create_context_from_snapshot не является вызываемым входом"
        )
    return factory


def product_create_context(snapshot: dict[str, Any], digest: str) -> dict[str, Any]:
    factory = load_product_factory()
    created = factory(snapshot, digest)
    if not isinstance(created, dict):
        raise AssertionError(f"фабрика вернула не объект: {created!r}")
    return created


def paired_digest_positive_control() -> None:
    base = baseline_config()
    digest = digest_for_config(base)
    assert_digest_matches_snapshot(digest, base)


def factory_from_ok_response(response: dict[str, Any]) -> tuple[dict[str, Any], str]:
    assert_config_ok_envelope(response)
    data = response["data"]
    digest = data["digest"]
    snap = require_config_snapshot(response)
    assert_digest_matches_snapshot(digest, snap)
    copy_snap = product_create_context(snap, digest)
    assert_digest_matches_snapshot(digest, copy_snap)
    if copy_snap is snap:
        raise AssertionError("фабрика вернула тот же объект, а не копию")
    return copy_snap, digest


def assert_reject_envelope(
    response: dict[str, Any],
    *,
    expected_status: str,
    exit_code: int,
    expected_reason: str | frozenset[str] | None = None,
    field_path: str | None = None,
) -> None:
    assert_response_envelope(response)
    assert_exit_matches_status(response, exit_code)
    if response["status"] != expected_status:
        raise AssertionError(f"ожидался {expected_status}, получено {response!r}")
    if response.get("action") != "NONE":
        raise AssertionError(f"action должен быть NONE: {response!r}")
    if response.get("seq") != 0:
        raise AssertionError(f"seq должен быть 0: {response!r}")
    if not response.get("reason"):
        raise AssertionError(f"ожидалась причина отказа: {response!r}")
    if expected_reason is not None:
        allowed = (
            frozenset({expected_reason})
            if isinstance(expected_reason, str)
            else expected_reason
        )
        if response.get("reason") not in allowed:
            raise AssertionError(
                f"reason {response.get('reason')!r} не в {sorted(allowed)}: {response!r}"
            )
    data = response.get("data") or {}
    if field_path is not None:
        observed = data.get("field") or data.get("path")
        if observed != field_path:
            raise AssertionError(
                f"ожидался путь поля {field_path!r}, получено {observed!r}: {data!r}"
            )
    if "snapshotPath" in data or "launch" in data:
        raise AssertionError(f"отказ не должен создавать launch: {data!r}")
    if expected_status in ("INVALID", "DENIED") and isinstance(data.get("snapshot"), dict):
        raise AssertionError(f"отказ не должен отдавать снимок конфигурации: {data!r}")


def assert_reject_matches_table(
    response: dict[str, Any],
    variant_id: str,
    *,
    require_field: bool = False,
) -> None:
    expected = load_expected_reject(variant_id)
    table_field = expected.get("field")
    if require_field and not table_field:
        raise AssertionError(f"{variant_id}: require_field=True, но в таблице нет field")
    field_path = table_field if (require_field or table_field) else None
    assert_reject_envelope(
        response,
        expected_status=expected["status"],
        exit_code=expected["exit"],
        expected_reason=expected["reason"],
        field_path=field_path,
    )
    if response.get("next") != expected["next"]:
        raise AssertionError(
            f"{variant_id}: next {response.get('next')!r} != {expected['next']!r}"
        )
    if expected.get("unavailableModels") is not None:
        observed = (response.get("data") or {}).get("unavailableModels")
        if observed != expected["unavailableModels"]:
            raise AssertionError(
                f"{variant_id}: unavailableModels {observed!r} != {expected['unavailableModels']!r}"
            )


def assert_error_envelope(response: dict[str, Any], proc: subprocess.CompletedProcess[str]) -> None:
    assert_response_envelope(response)
    assert_exit_matches_status(response, proc.returncode)
    if response.get("status") != "ERROR":
        raise AssertionError(f"ожидался ERROR: {response!r}")
    if response.get("action") != "NONE":
        raise AssertionError(f"action должен быть NONE: {response!r}")
    if response.get("seq") != 0:
        raise AssertionError(f"seq должен быть 0: {response!r}")


def assert_single_json_stdout(proc: subprocess.CompletedProcess[str]) -> dict[str, Any]:
    if "Traceback" in proc.stderr:
        raise AssertionError(f"traceback в stderr: {proc.stderr!r}")
    lines = [line for line in proc.stdout.splitlines() if line.strip()]
    if len(lines) != 1:
        raise AssertionError(f"ожидали один JSON в stdout, получено {len(lines)} строк: {proc.stdout!r}")
    return json.loads(lines[0])


def tree_fingerprint(root: Path) -> frozenset[str]:
    skip = {".git"}
    paths: set[str] = set()
    for path in sorted(root.rglob("*")):
        if any(part in skip for part in path.parts):
            continue
        if path.is_file():
            paths.add(path.relative_to(root).as_posix())
    return frozenset(paths)


def assert_trees_equal(before: frozenset[str], after: frozenset[str]) -> None:
    if before != after:
        added = after - before
        removed = before - after
        raise AssertionError(f"дерево изменилось: +{added} -{removed}")


def run_cli(
    *,
    cwd: Path,
    op: str,
    request_rel: str | None = None,
    stdin_body: str | None = None,
    extra_args: list[str] | None = None,
    timeout: int = 30,
) -> subprocess.CompletedProcess[str]:
    args = [sys.executable, "-B", str(WORKFLOW_PY), op]
    if extra_args:
        args.extend(extra_args)
    if stdin_body is not None:
        args.extend(["--request", "-"])
        return subprocess.run(
            args,
            cwd=cwd,
            input=stdin_body,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
    if request_rel is None:
        raise ValueError("request_rel or stdin_body required")
    args.extend(["--request", request_rel])
    return subprocess.run(
        args,
        cwd=cwd,
        capture_output=True,
        text=True,
        timeout=timeout,
    )


def run_cli_no_request(*, cwd: Path, op: str, timeout: int = 30) -> subprocess.CompletedProcess[str]:
    args = [sys.executable, "-B", str(WORKFLOW_PY), op]
    return subprocess.run(
        args,
        cwd=cwd,
        capture_output=True,
        text=True,
        timeout=timeout,
    )


def write_request(ctx: LaunchContext, body: dict[str, Any]) -> None:
    path = ctx.root / REQUEST_REL
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")


def write_request_bytes(ctx: LaunchContext, payload: bytes, *, rel: str = REQUEST_REL) -> None:
    path = ctx.root / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(payload)


def config_request(
    *,
    actor: str = "owner",
    config_path: str = ".cursor/workflow.json",
    capabilities: dict[str, Any] | None = None,
    request_id: str = "w13-req",
    expected_seq: Any = 0,
) -> dict[str, Any]:
    return {
        "schema": 1,
        "epic": None,
        "actor": actor,
        "requestId": request_id,
        "expectedSeq": expected_seq,
        "payload": {
            "configPath": config_path,
            "capabilities": capabilities or copy.deepcopy(DEFAULT_CAPABILITIES),
        },
    }


def mock_ok_for_policy_violation(cfg: dict[str, Any]) -> dict[str, Any]:
    from w01_support import mock_config_ok_response

    return mock_config_ok_response(cfg)


def iter_timeout_edges(base: dict[str, Any]) -> Iterator[tuple[str, dict[str, Any]]]:
    for key, limit in TIMEOUT_MAX.items():
        cfg = copy.deepcopy(base)
        cfg["timeouts"][key] = 1
        yield (f"timeout-{key}-min", cfg)
        cfg = copy.deepcopy(base)
        cfg["timeouts"][key] = limit
        yield (f"timeout-{key}-max", cfg)


def iter_policy_violations(base: dict[str, Any]) -> Iterator[tuple[str, dict[str, Any]]]:
    toggles = [
        ("policy-push-true", lambda c: c["policy"].__setitem__("push", True)),
        (
            "policy-arch-false",
            lambda c: c["policy"].__setitem__("architectureRequired", False),
        ),
        ("policy-localCommit-false", lambda c: c["policy"].__setitem__("localCommit", False)),
        ("policy-parallel-2", lambda c: c["policy"].__setitem__("parallelTasks", 2)),
        ("policy-parallel-0", lambda c: c["policy"].__setitem__("parallelTasks", 0)),
    ]
    for vid, mut in toggles:
        cfg = copy.deepcopy(base)
        mut(cfg)
        yield vid, cfg

    for key in CONTRACT_LIMITS:
        for delta in (-1, 1):
            cfg = copy.deepcopy(base)
            cfg["limits"][key] = CONTRACT_LIMITS[key] + delta
            yield (f"limits-{key}{delta:+d}", cfg)

    for key, limit in TIMEOUT_MAX.items():
        for value in (-1, 0, limit + 1):
            cfg = copy.deepcopy(base)
            cfg["timeouts"][key] = value
            yield (f"timeout-{key}-bad-{value}", cfg)
        cfg = copy.deepcopy(base)
        cfg["timeouts"][key] = True  # type: ignore[assignment]
        yield (f"timeout-{key}-bool", cfg)
        cfg = copy.deepcopy(base)
        cfg["timeouts"][key] = 1.5  # type: ignore[assignment]
        yield (f"timeout-{key}-float", cfg)

    same = copy.deepcopy(base)
    same["containers"]["server"] = same["containers"]["tests"]
    yield "containers-equal", same

    for relabel, field in (
        ("containers-tests-rename", "tests"),
        ("containers-server-rename", "server"),
    ):
        renamed = copy.deepcopy(base)
        renamed["containers"][field] = f"other-{field}"
        yield relabel, renamed


def iter_top_structure_breaks(base: dict[str, Any]) -> Iterator[tuple[str, dict[str, Any]]]:
    yield "schema-true", {**copy.deepcopy(base), "schema": True}  # type: ignore[dict-item]
    broken = copy.deepcopy(base)
    broken["schema"] = 1.0  # type: ignore[assignment]
    yield "schema-float", broken
    for vid, key in (
        ("drop-schema", "schema"),
        ("drop-roles", "roles"),
        ("drop-models", "models"),
        ("drop-limits", "limits"),
        ("drop-timeouts", "timeouts"),
        ("drop-containers", "containers"),
        ("drop-policy", "policy"),
    ):
        cfg = copy.deepcopy(base)
        cfg.pop(key, None)
        yield vid, cfg
    extra = copy.deepcopy(base)
    extra["unexpected"] = 1
    yield "unknown-top", extra
    mixed = copy.deepcopy(base)
    mixed["roles"]["executor"] = mixed["models"]["C1"]
    yield "role-as-modelId", mixed
    empty_mid = copy.deepcopy(base)
    empty_mid["models"]["C1"] = ""
    yield "empty-modelId", empty_mid
    missing_link = copy.deepcopy(base)
    missing_link["roles"]["executor"] = "NOKEY"
    yield "missing-model-key", missing_link


@dataclass(frozen=True)
class StructureVariant:
    variant_id: str
    config: dict[str, Any]
    expected_reason: frozenset[str] = frozenset({"role_model_missing", "schema_version"})
    field_path: str | None = None


def _section_keys(base: dict[str, Any], section: str) -> tuple[str, ...]:
    if section == "roles":
        return tuple(ROLE_KEYS)
    if section == "limits":
        return tuple(CONTRACT_LIMITS)
    if section == "timeouts":
        return tuple(TIMEOUT_MAX)
    if section == "containers":
        return ("tests", "server")
    if section == "policy":
        return ("parallelTasks", "localCommit", "push", "architectureRequired")
    if section == "models":
        return tuple(base["models"].keys())
    raise KeyError(section)


def wrong_type_value(current: Any) -> Any:
    """Заведомо иной JSON-тип относительно текущего значения поля."""
    if isinstance(current, bool):
        return "true"
    if isinstance(current, (int, float)):
        return True
    if isinstance(current, str):
        return True
    return True


def iter_nested_structure_breaks(base: dict[str, Any]) -> Iterator[StructureVariant]:
    for variant_id, cfg in iter_top_structure_breaks(base):
        reason = frozenset({"schema_version"}) if variant_id.startswith("schema") else frozenset(
            {"role_model_missing", "unknown_fields"}
        )
        yield StructureVariant(variant_id, cfg, expected_reason=reason)

    for section in ("roles", "models", "limits", "timeouts", "containers", "policy"):
        for key in _section_keys(base, section):
            cfg_drop = copy.deepcopy(base)
            del cfg_drop[section][key]
            yield StructureVariant(
                f"{section}-drop-{key}",
                cfg_drop,
                field_path=f"{section}.{key}",
            )
            cfg_type = copy.deepcopy(base)
            mutated = wrong_type_value(base[section][key])
            if type(mutated) is type(base[section][key]):
                raise RuntimeError(
                    f"мутация типа {section}.{key} оставила исходный тип"
                )
            cfg_type[section][key] = mutated
            yield StructureVariant(
                f"{section}-type-{key}",
                cfg_type,
                field_path=f"{section}.{key}",
            )
        cfg_unknown = copy.deepcopy(base)
        cfg_unknown[section]["__unknown__"] = 1  # type: ignore[index]
        yield StructureVariant(
            f"{section}-unknown-key",
            cfg_unknown,
            field_path=f"{section}.__unknown__",
        )


def iter_request_field_drops() -> Iterator[tuple[str, dict[str, Any]]]:
    base = config_request()
    for key in REQUEST_TOP_KEYS:
        body = {k: v for k, v in base.items() if k != key}
        yield f"drop-{key}", body


def iter_request_invalid_bodies() -> Iterator[tuple[str, Any]]:
    yield "empty-request-id", {**config_request(), "requestId": ""}
    yield "actor-list", {**config_request(), "actor": ["owner"]}
    yield "schema-bool", {**config_request(), "schema": True}
    yield "schema-float", {**config_request(), "schema": 1.0}
    yield "expected-bool", {**config_request(), "expectedSeq": True}
    yield "expected-neg", {**config_request(), "expectedSeq": -1}
    yield "expected-one", {**config_request(), "expectedSeq": 1}
    yield "extra-task", {**config_request(), "task": "0013"}
    yield "extra-step", {**config_request(), "step": "0100"}
    yield "bad-epic", {**config_request(), "epic": "bad"}
    yield "unknown-top", {**config_request(), "extra": 1}

    caps_missing_schema = copy.deepcopy(DEFAULT_CAPABILITIES)
    caps_missing_schema.pop("schema")
    yield (
        "capabilities-drop-schema",
        config_request(capabilities=caps_missing_schema),
    )
    caps_bad_resume = copy.deepcopy(DEFAULT_CAPABILITIES)
    caps_bad_resume["models"][0]["resume"] = "yes"
    yield "capabilities-resume-str", config_request(capabilities=caps_bad_resume)
    caps_extra = copy.deepcopy(DEFAULT_CAPABILITIES)
    caps_extra["extra"] = True
    yield "capabilities-unknown-field", config_request(capabilities=caps_extra)
    caps_schema_float = copy.deepcopy(DEFAULT_CAPABILITIES)
    caps_schema_float["schema"] = 1.0
    yield "capabilities-schema-float", config_request(capabilities=caps_schema_float)
    caps_schema_bool = copy.deepcopy(DEFAULT_CAPABILITIES)
    caps_schema_bool["schema"] = True
    yield "capabilities-schema-bool", config_request(capabilities=caps_schema_bool)


def capabilities_without_model(model_id: str) -> dict[str, Any]:
    caps = copy.deepcopy(DEFAULT_CAPABILITIES)
    caps["models"] = [m for m in caps["models"] if m["modelId"] != model_id]
    return caps


def capabilities_resume_false(model_id: str) -> dict[str, Any]:
    caps = copy.deepcopy(DEFAULT_CAPABILITIES)
    for entry in caps["models"]:
        if entry["modelId"] == model_id:
            entry["resume"] = False
    return caps


def capabilities_duplicate_ids() -> dict[str, Any]:
    caps = copy.deepcopy(DEFAULT_CAPABILITIES)
    caps["models"] = caps["models"] + [{"modelId": "composer-2.5", "resume": True}]
    return caps


def duplicate_key_request_raw() -> str:
    body = config_request()
    return (
      '{"schema":1,"schema":1,"epic":null,"actor":"owner","requestId":"dup",'
      '"expectedSeq":0,"payload":{"configPath":".cursor/workflow.json","capabilities":'
      + json.dumps(body["payload"]["capabilities"], ensure_ascii=False)
        + "}}"
    )


def planned_w13_subtest_ids() -> list[str]:
    ids = [
        "W13-01-a-base",
        "W13-01-a-b-senior",
        "W13-01-c-agent-reviews-9",
        "W13-01-d-missing-grok",
        "W13-01-d-resume-false",
        "W13-01-d-dup-capabilities",
        "W13-01-d-shared-model-roles",
        "W13-02-a-envelope-ok",
        "W13-02-a-dup-key",
        "W13-02-a-nan",
        "W13-02-a-utf8-broken",
        "W13-02-a-unknown-op",
        "W13-02-a-no-request",
        "W13-02-a-executor-denied",
        "W13-02-a-stdin",
        "W13-02-b-good-relative",
        "W13-02-c-non-git",
        "W13-02-c-ancestor-symlink",
        "W13-03-a-idempotent",
        "W13-03-a-w01-02-reject-tree",
        "W13-03-b-factory-entry",
        "W13-03-b-factory-isolation",
        "W13-03-c-evidence-reconcile",
    ]
    for variant_id, _ in iter_timeout_edges(approved_b_config()):
        ids.append(f"W13-01-a-{variant_id}")
    for variant_id, _ in iter_policy_violations(baseline_config()):
        ids.append(f"W13-01-b-{variant_id}")
    for item in iter_nested_structure_breaks(baseline_config()):
        ids.append(f"W13-01-c-{item.variant_id}")
    for variant_id, _ in iter_request_field_drops():
        ids.append(f"W13-02-a-{variant_id}")
    for variant_id, _ in iter_request_invalid_bodies():
        ids.append(f"W13-02-a-{variant_id}")
    for rel in ("/etc/passwd", "../outside.json", ".cursor/escape/out.json"):
        ids.append(f"W13-02-b-config-{rel}")
    for tag in (
        "config-symlink-out",
        "config-symlink-in",
        "config-symlink-dir-in",
        "config-symlink-dir-out",
        "config-leak-target",
        "request-absolute",
        "request-parent",
        "request-symlink-in",
        "request-symlink-out",
        "request-symlink-dir-in",
        "request-symlink-dir-out",
    ):
        ids.append(f"W13-02-b-{tag}")
    return ids


def nan_request_raw() -> str:
    return json.dumps(
        {**config_request(request_id="nan"), "expectedSeq": math.nan},
        ensure_ascii=False,
        allow_nan=True,
    )


@contextmanager
def non_git_stand():
    with tempfile.TemporaryDirectory() as tmp_name:
        root = Path(tmp_name)
        (root / "AGENTS.md").write_text("# stand\n", encoding="utf-8")
        (root / ".cursor" / "tasks").mkdir(parents=True)
        yield root


@dataclass(frozen=True)
class RunRecord:
    run_id: str
    variant_id: str
    method: str
    outcome: str


def reconcile_run_records(records: tuple[RunRecord, ...]) -> None:
    by_run: dict[str, RunRecord] = {}
    for rec in records:
        if rec.run_id in by_run:
            raise AssertionError(f"run_id {rec.run_id!r} переиспользован между попытками")
        by_run[rec.run_id] = rec
    by_method: dict[str, set[str]] = {}
    for rec in records:
        by_method.setdefault(rec.method, set()).add(rec.variant_id)
    for method, variants in by_method.items():
        count = sum(1 for r in records if r.method == method)
        if len(variants) != count:
            raise AssertionError(
                f"потерян результат варианта для {method!r}: {count} записей, {len(variants)} variant_id"
            )


def assert_roles_distinct_with_shared_model(snapshot: dict[str, Any]) -> None:
    roles = snapshot["roles"]
    if set(roles) != ROLE_KEYS:
        raise AssertionError(f"ожидались роли {sorted(ROLE_KEYS)}")
    if roles["fallbackExecutor"] != roles["reviewer"]:
        raise AssertionError("резерв и ревью должны делить модель в этом варианте")
    if roles["fallbackExecutor"] == roles["executor"]:
        raise AssertionError("роли должны оставаться различимыми при общей modelId")