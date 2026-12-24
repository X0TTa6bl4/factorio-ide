"""Помощники TESTS WF-01 fix-up 0014 (W14): UTF-8, причины отказа, сверка попыток."""

from __future__ import annotations

import copy
import hashlib
import json
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from w01_support import (
    DEFAULT_CAPABILITIES,
    REQUEST_REL,
    WORKFLOW_PY,
    LaunchContext,
    assert_config_ok_envelope,
    assert_digest_matches_snapshot,
    digest_for_config,
)
from w13_support import (
    assert_reject_envelope,
    assert_single_json_stdout,
    assert_trees_equal,
    baseline_config,
    config_request,
    load_fixture,
    tree_fingerprint,
    write_request_bytes,
)

W14_FIXTURES = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0014-task-_-configuration-audit"
    / "media"
    / "0000"
    / "tests"
    / "fixtures"
)

EXPECTED_REASONS_PATH = W14_FIXTURES / "expected-reasons.json"

FORBIDDEN_REJECT_KEYS = ("snapshot", "digest", "launch", "snapshotPath")


def load_expected_reasons() -> dict[str, Any]:
    return json.loads(EXPECTED_REASONS_PATH.read_text(encoding="utf-8"))


def expected_for(variant_id: str) -> dict[str, Any]:
    table = load_expected_reasons()
    if variant_id not in table:
        raise AssertionError(f"нет независимого ожидания для {variant_id}")
    return table[variant_id]


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def independent_digest(config: dict[str, Any] | None = None) -> str:
    snap = copy.deepcopy(config if config is not None else baseline_config())
    normalized = json.loads(json.dumps(snap, ensure_ascii=False, sort_keys=True))
    return digest_for_config(normalized)


def request_with_id(request_id: str, *, actor: str = "owner") -> dict[str, Any]:
    return config_request(actor=actor, request_id=request_id)


def encode_request(body: dict[str, Any]) -> bytes:
    return json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def replace_request_id_first_char_bytes(raw: bytes, request_id: str, replacement: bytes) -> bytes:
    needle = json.dumps(request_id, ensure_ascii=False).encode("utf-8")
    idx = raw.find(needle)
    if idx < 0:
        raise AssertionError(f"requestId {request_id!r} не найден в байтах запроса")
    inner = needle[1:-1]
    first = request_id[0].encode("utf-8")
    if not inner.startswith(first):
        raise AssertionError("первый символ requestId не совпал с UTF-8 представлением")
    mutated_inner = replacement + inner[len(first) :]
    mutated = b'"' + mutated_inner + b'"'
    return raw[:idx] + mutated + raw[idx + len(needle) :]


def mutate_model_id_one_byte(config_bytes: bytes, model_id: str = "composer-2.5") -> bytes:
    needle = model_id.encode("ascii")
    idx = config_bytes.find(needle)
    if idx < 0:
        raise AssertionError(f"modelId {model_id!r} не найден в файле конфигурации")
    mutated = bytearray(config_bytes)
    mutated[idx] = 0xFF
    if mutated.count(0xFF) != config_bytes.count(0xFF) + 1:
        raise AssertionError("ожидалась ровно одна замена байта на FF")
    return bytes(mutated)


def run_cli_bytes(
    *,
    cwd: Path,
    op: str = "config",
    request_rel: str | None = None,
    stdin_bytes: bytes | None = None,
    timeout: int = 30,
) -> subprocess.CompletedProcess[bytes]:
    args = [sys.executable, "-B", str(WORKFLOW_PY), op]
    if stdin_bytes is not None:
        args.extend(["--request", "-"])
        return subprocess.run(
            args,
            cwd=cwd,
            input=stdin_bytes,
            capture_output=True,
            timeout=timeout,
        )
    if request_rel is None:
        raise ValueError("request_rel or stdin_bytes required")
    args.extend(["--request", request_rel])
    return subprocess.run(
        args,
        cwd=cwd,
        capture_output=True,
        timeout=timeout,
    )


def decode_cli_stdout(proc: subprocess.CompletedProcess[bytes]) -> dict[str, Any]:
    stderr = proc.stderr.decode("utf-8", errors="replace")
    if "Traceback" in stderr:
        raise AssertionError(f"traceback в stderr: {stderr!r}")
    stdout = proc.stdout.decode("utf-8")
    lines = [line for line in stdout.splitlines() if line.strip()]
    if len(lines) != 1:
        raise AssertionError(f"ожидали один JSON в stdout, получено {len(lines)} строк: {stdout!r}")
    return json.loads(lines[0])


def assert_no_secret_leak(proc: subprocess.CompletedProcess[bytes], *needles: str) -> None:
    blob = proc.stdout + proc.stderr
    text = blob.decode("utf-8", errors="replace")
    for needle in needles:
        if needle and needle in text:
            raise AssertionError(f"утечка {needle!r} в выводе CLI")
    if b"\xff" in proc.stdout:
        raise AssertionError("повреждённый байт FF попал в stdout")


def assert_reject_without_payload(
    response: dict[str, Any],
    proc: subprocess.CompletedProcess[bytes],
    *,
    expected_status: str,
    exit_code: int,
    expected_reason: str,
    expected_next: list[str],
    field_path: str | None = None,
) -> None:
    if proc.returncode != exit_code:
        raise AssertionError(f"exit {proc.returncode} != {exit_code}: {response!r}")
    assert_reject_envelope(
        response,
        expected_status=expected_status,
        exit_code=exit_code,
        expected_reason=expected_reason,
        field_path=field_path,
    )
    if response.get("next") != expected_next:
        raise AssertionError(f"next {response.get('next')!r} != {expected_next!r}: {response!r}")
    data = response.get("data") or {}
    for key in FORBIDDEN_REJECT_KEYS:
        if key in data:
            raise AssertionError(f"отказ не должен содержать {key}: {data!r}")


def assert_ok_config_pair(
    file_response: dict[str, Any],
    stdin_response: dict[str, Any],
    *,
    expected_digest: str,
    expected_snapshot: dict[str, Any],
) -> None:
    for response in (file_response, stdin_response):
        assert_config_ok_envelope(response)
        if response.get("reason") != "config_valid":
            raise AssertionError(f"ожидался config_valid: {response!r}")
        if response.get("next") != []:
            raise AssertionError(f"ожидался пустой next: {response!r}")
        snap = response["data"]["snapshot"]
        digest = response["data"]["digest"]
        if snap != expected_snapshot:
            raise AssertionError("snapshot не совпал с независимой базой")
        if digest != expected_digest:
            raise AssertionError(f"digest {digest!r} != независимый {expected_digest!r}")
        assert_digest_matches_snapshot(digest, snap)
    if file_response["data"]["snapshot"] != stdin_response["data"]["snapshot"]:
        raise AssertionError("снимки файла и stdin различаются")
    if file_response["data"]["digest"] != stdin_response["data"]["digest"]:
        raise AssertionError("digest файла и stdin различаются")


def duplicate_resume_request_raw() -> bytes:
    caps = copy.deepcopy(DEFAULT_CAPABILITIES)
    models_json = json.dumps(caps["models"], ensure_ascii=False, separators=(",", ":"))
    # Вставить повтор ключа resume у первого элемента, не схлопывая дубль.
    first = caps["models"][0]
    resume_literal = "true" if first["resume"] else "false"
    needle = f'{{"modelId":{json.dumps(first["modelId"])},"resume":{resume_literal}}}'
    if needle not in models_json:
        needle = json.dumps(first, ensure_ascii=False, separators=(",", ":"))
    dup_item = needle[:-1] + f',"resume":{resume_literal}' + "}"
    models_dup = models_json.replace(needle, dup_item, 1)
    payload = (
        '{"configPath":".cursor/workflow.json","capabilities":{"schema":1,"models":'
        + models_dup
        + "}}"
    )
    raw = (
        '{"schema":1,"epic":null,"actor":"owner","requestId":"dup-resume",'
        '"expectedSeq":0,"payload":'
        + payload
        + "}"
    )
    return raw.encode("utf-8")


def write_stand_config_bytes(ctx: LaunchContext, payload: bytes) -> Path:
    path = ctx.root / ".cursor" / "workflow.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(payload)
    return path


def prepare_valid_stand(ctx: LaunchContext) -> None:
    ctx.write_workflow_json(baseline_config())


@dataclass(frozen=True)
class AttemptArtifact:
    attempt: int
    run_id: str
    version: str
    log_path: str
    summary_path: str
    green_path: str | None
    step_log_path: str
    step_summary_path: str
    step_green_path: str | None
    method_count: int
    variant_ids: tuple[str, ...]
    variant_outcomes: tuple[tuple[str, str], ...]


def reconcile_attempt_artifacts(
    records: tuple[AttemptArtifact, ...],
    *,
    expected_variant_ids: tuple[str, ...] | None = None,
) -> None:
    if not records:
        raise AssertionError("нет записей попыток")
    seen_runs: set[str] = set()
    seen_logs: set[str] = set()
    seen_summaries: set[str] = set()
    seen_greens: set[str] = set()
    by_attempt: dict[int, AttemptArtifact] = {}
    for rec in records:
        if rec.run_id in seen_runs:
            raise AssertionError(f"runId {rec.run_id!r} переиспользован")
        seen_runs.add(rec.run_id)
        for path, bucket, label in (
            (rec.log_path, seen_logs, "лог"),
            (rec.summary_path, seen_summaries, "сводка"),
        ):
            if path in bucket:
                raise AssertionError(f"{label} {path!r} переиспользован")
            bucket.add(path)
        if rec.green_path:
            if rec.green_path in seen_greens:
                raise AssertionError(f"GREEN {rec.green_path!r} переиспользован")
            seen_greens.add(rec.green_path)
        if rec.step_log_path != rec.log_path:
            raise AssertionError(
                f"ссылка шага на лог {rec.step_log_path!r} не совпадает с попыткой {rec.attempt} ({rec.log_path!r})"
            )
        if rec.step_summary_path != rec.summary_path:
            raise AssertionError(
                f"ссылка шага на сводку {rec.step_summary_path!r} не совпадает с попыткой {rec.attempt}"
            )
        if rec.green_path and rec.step_green_path != rec.green_path:
            raise AssertionError(
                f"ссылка шага на GREEN {rec.step_green_path!r} не совпадает с попыткой {rec.attempt}"
            )
        outcomes = dict(rec.variant_outcomes)
        if set(outcomes) != set(rec.variant_ids):
            missing = set(rec.variant_ids) - set(outcomes)
            extra = set(outcomes) - set(rec.variant_ids)
            raise AssertionError(
                f"попытка {rec.attempt}: потерян результат варианта {sorted(missing) or sorted(extra)}"
            )
        if expected_variant_ids is not None and tuple(rec.variant_ids) != expected_variant_ids:
            missing = [vid for vid in expected_variant_ids if vid not in rec.variant_ids]
            raise AssertionError(
                f"попытка {rec.attempt}: потерян результат варианта {missing or list(expected_variant_ids)}"
            )
        if rec.method_count <= 0:
            raise AssertionError(f"попытка {rec.attempt}: пустое число методов")
        if rec.attempt in by_attempt:
            raise AssertionError(f"повтор номера попытки {rec.attempt}")
        by_attempt[rec.attempt] = rec
    versions = {rec.version for rec in records}
    if len(records) > 1 and len(versions) != len(records):
        raise AssertionError("версии попыток должны различаться на стенде двух запусков")


def substitute_first_attempt_link(
    records: tuple[AttemptArtifact, AttemptArtifact],
    *,
    field: str,
) -> tuple[AttemptArtifact, AttemptArtifact]:
    first, second = records
    mapping = {
        "log": {"step_log_path": second.log_path},
        "summary": {"step_summary_path": second.summary_path},
        "green": {"step_green_path": second.green_path},
        "version": {"version": second.version},
    }
    if field not in mapping:
        raise KeyError(field)
    changed = AttemptArtifact(**{**first.__dict__, **mapping[field]})
    return changed, second


def drop_one_variant_keep_method_count(record: AttemptArtifact) -> AttemptArtifact:
    if len(record.variant_ids) < 2:
        raise AssertionError("нужно минимум два варианта")
    kept = record.variant_ids[:-1]
    outcomes = tuple((vid, outcome) for vid, outcome in record.variant_outcomes if vid in kept)
    return AttemptArtifact(
        **{
            **record.__dict__,
            "variant_ids": kept,
            "variant_outcomes": outcomes,
            "method_count": record.method_count,
        }
    )
