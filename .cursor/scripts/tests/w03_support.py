"""Помощники TESTS WF-03: контрактные CLI и тестовый адаптер журнала."""

from __future__ import annotations

import concurrent.futures
import copy
import hashlib
import importlib
import inspect
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

from w01_support import (
    CLI_CONTRACT_EXIT_CODES,
    DEFAULT_CAPABILITIES,
    WORKFLOW_PY,
    assert_exit_matches_status,
    assert_response_envelope,
    digest_for_config,
    parse_cli_envelope,
)
from w02_support import (
    STAND_EPIC_DIR,
    STAND_EPIC_SLUG,
    parse_yaml_front_matter,
    yaml_epic_root,
)
from w13_support import assert_reject_envelope, tree_fingerprint

W03_FIXTURES = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0003-task-_-journal"
    / "media"
    / "0000"
    / "tests"
    / "fixtures"
)

REQUEST_REL = ".cursor/w03-request.json"
REQUEST_B_REL = ".cursor/w03-request-b.json"
QUEUE_REL = f"{STAND_EPIC_DIR}/media/queue"
EVENTS_REL = f"{QUEUE_REL}/events"
STATE_REL = f"{QUEUE_REL}/state.json"
COUNTER_INTENT_REL = f"{QUEUE_REL}/counter-intent.json"
HANDLER_REL = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/test-event-handler.json"
ADMISSION_REL = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/admission-fixed.json"
SNAPSHOT_A_REL = f"{QUEUE_REL}/launches/L1/config-snapshot.json"
L1_CONFIG_REL = f"{QUEUE_REL}/launches/L1/config.json"

STAND_TASK_DIR = f"{STAND_EPIC_DIR}/0001-task-_-journal-stand"
STAND_TASK_ROOT = f"{STAND_TASK_DIR}/0000-stand-task.md"
STAND_STEP = f"{STAND_TASK_DIR}/0100-tests.md"

W03_CLI_OPS = frozenset(
    {"approve", "step-start", "step-complete", "next", "resume", "create"}
)
EVIDENCE_REJECT_REASONS = frozenset(
    {"missing_evidence", "evidence_required", "evidence", "evidence_missing"}
)
L1_REL = f"{QUEUE_REL}/launches/L1"
_CONTENT_NORM_VERSION = "w03-tests-v1"
_NORM_VERSION_PARAMS = ("norm_version", "normVersion", "normalization_version")

_STEP_MAP_LINE = re.compile(
    r"^(\s*-\s*)\[[ xX]\](\s+\[.+?\]\(.+?\)\s*)$",
    re.MULTILINE,
)
_TASK_NUMBER = re.compile(r"(\d{4})-task-")
_CHILD_TASK_DIR = re.compile(r"^(\d{4})-task-")


def load_fixture(name: str) -> dict[str, Any]:
    path = W03_FIXTURES / name
    if not path.is_file():
        raise AssertionError(f"нет фикстуры {name!r} в {W03_FIXTURES}")
    return json.loads(path.read_text(encoding="utf-8"))


def raw_bytes_digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def normalize_content_revision(markdown: str) -> str:
    text = markdown.replace("\r\n", "\n")
    if not text.startswith("---"):
        return text
    parts = text.split("---", 2)
    if len(parts) < 3:
        return text
    front, body = parts[1], parts[2]
    front_lines: list[str] = []
    for line in front.splitlines():
        if line.strip().startswith("status:"):
            front_lines.append("status: __NORMALIZED__")
        elif line.strip().startswith("updated:"):
            front_lines.append("updated: __NORMALIZED__")
        else:
            front_lines.append(line)
    body = _STEP_MAP_LINE.sub(r"\1[ ]\2", body)
    return f"---\n" + "\n".join(front_lines) + "\n---" + body


def helper_content_revision_digest(markdown: str) -> str:
    normalized = normalize_content_revision(markdown)
    payload = json.dumps(
        {
            "normVersion": _CONTENT_NORM_VERSION,
            "kind": "content-revision",
            "text": normalized,
        },
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _load_product_revision_fn():
    try:
        module = importlib.import_module("workflow_v2.revision")
    except ModuleNotFoundError:
        return None
    fn = getattr(module, "content_revision_digest_for_path", None)
    if not callable(fn):
        return None
    return fn


def product_content_revision_digest(
    stand: W03Stand,
    rel: str,
    *,
    norm_version: str | None = None,
) -> str | None:
    fn = _load_product_revision_fn()
    if fn is None:
        return None
    try:
        if norm_version is None:
            value = fn(stand.root, rel)
        else:
            value = _call_digest_with_norm_version(fn, stand.root, rel, norm_version)
    except (OSError, ValueError):
        return None
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _call_digest_with_norm_version(fn, root, rel: str, norm_version: str):
    try:
        params = inspect.signature(fn).parameters
    except (TypeError, ValueError):
        params = {}
    for name in _NORM_VERSION_PARAMS:
        if name in params:
            return fn(root, rel, **{name: norm_version})
    raise TypeError("функция 0003 не принимает версию нормализации")


def require_product_content_digest(
    stand: W03Stand,
    rel: str,
    *,
    variant_id: str,
    norm_version: str | None = None,
) -> str:
    try:
        product = product_content_revision_digest(stand, rel, norm_version=norm_version)
    except TypeError as exc:
        raise AssertionError(
            f"{variant_id}: функция 0003 не принимает версию нормализации: {exc}"
        ) from exc
    if product is not None:
        return product
    raise AssertionError(
        f"{variant_id}: нет продуктового digest 0003 "
        f"(workflow_v2.revision.content_revision_digest_for_path) для {rel!r}"
    )


def guard_product_cli(response: dict[str, Any], *, variant_id: str, op: str) -> None:
    reason = response.get("reason")
    if reason == "unknown_command":
        if op not in W03_CLI_OPS:
            raise AssertionError(f"{variant_id}: неожиданная операция {op!r}")
        raise AssertionError(f"{variant_id}: операция {op!r} CLI ещё не реализована: {response!r}")
    if reason in ("workflow_entry_missing", "workflow_cli_failed"):
        raise AssertionError(f"{variant_id}: сбой входа workflow.py: {response!r}")


def run_content_digest_paired_control(variant_id: str) -> None:
    base = yaml_stand_task(workflow="STANDARD", status="planned")
    stepped = base.replace("status: planned", "status: in-progress").replace(
        "updated: 2026-12-24", "updated: 2026-12-25"
    )
    stepped = _STEP_MAP_LINE.sub(
        lambda m: f"{m.group(1)}[x]{m.group(2)}",
        stepped,
    )
    if raw_bytes_digest(base.encode()) == raw_bytes_digest(stepped.encode()):
        raise AssertionError(f"{variant_id}: сырой digest должен меняться")
    if helper_content_revision_digest(base) != helper_content_revision_digest(stepped):
        raise AssertionError(f"{variant_id}: содержательная версия должна сохраняться")
    if helper_content_revision_digest(
        stepped.replace("# Stand task journal", "# Stand task journal NOISE")
    ) == helper_content_revision_digest(stepped):
        raise AssertionError(f"{variant_id}: правка примера должна менять версию")


def run_envelope_paired_control(variant_id: str, op: str) -> None:
    stand = W03Stand()
    try:
        if op == "next":
            ok = {
                "schema": 1,
                "seq": 1,
                "status": "OK",
                "action": "NONE",
                "reason": "reserved",
                "data": {"assignment": "A1", "launch": "L1"},
                "next": [],
            }
            wait_bad = {
                **ok,
                "status": "WAIT",
                "reason": "active",
                "data": {"assignment": "A2", "launch": "L1"},
            }
            assert_next_reservation_ok(
                ok, variant_id=f"{variant_id}-good", stand=stand
            )
            try:
                assert_next_wait_active(
                    wait_bad,
                    variant_id=f"{variant_id}-bad",
                    stand=stand,
                    expect_assignment="A1",
                    state_before={"registers": 0},
                )
            except AssertionError:
                return
            raise AssertionError(f"{variant_id}: искажённый WAIT не отклонён assert-хелпером")
        if op in ("approve", "step-start"):
            ok = {
                "schema": 1,
                "seq": 1,
                "status": "OK",
                "action": "NONE",
                "reason": "accepted",
                "data": {"replay": False},
                "next": [],
            }
            bad = {**ok, "status": "WAIT", "reason": "active"}
            assert_transition_envelope_ok(
                ok, variant_id=f"{variant_id}-good", stand=stand, op=op
            )
            try:
                assert_transition_envelope_ok(
                    bad, variant_id=f"{variant_id}-bad", stand=stand, op=op
                )
            except AssertionError:
                return
            raise AssertionError(f"{variant_id}: WAIT не отклонён как переход")
        if op == "resume":
            ok = {
                "schema": 1,
                "seq": 2,
                "status": "OK",
                "action": "NONE",
                "reason": "recovered",
                "data": {"eventsApplied": 1, "replay": False},
                "next": [],
            }
            blocked = {
                "schema": 1,
                "seq": 2,
                "status": "BLOCKED",
                "action": "NONE",
                "reason": "ambiguous",
                "data": {},
                "next": [],
            }
            assert_resume_ok(ok, variant_id=f"{variant_id}-good", stand=stand)
            try:
                assert_resume_ok(blocked, variant_id=f"{variant_id}-bad", stand=stand)
            except AssertionError:
                return
            raise AssertionError(f"{variant_id}: BLOCKED не отклонён assert_resume_ok")
        raise AssertionError(f"{variant_id}: неподдерживаемая операция sensitivity {op!r}")
    finally:
        stand.close()


def run_next_wait_paired_mock_control(variant_id: str) -> None:
    same = {"assignment": "A1", "status": "WAIT", "reason": "active"}
    other = {"assignment": "A2", "status": "WAIT", "reason": "active"}
    _assert_wait_shape(same, variant_id=f"{variant_id}-same", assignment="A1")
    try:
        _assert_wait_shape(other, variant_id=f"{variant_id}-swap", assignment="A1")
    except AssertionError:
        return
    raise AssertionError(f"{variant_id}: mock WAIT не различает назначения")


def run_recovery_idempotent_mock_control(variant_id: str) -> None:
    once = {"eventsApplied": 1, "replay": False}
    twice = {"eventsApplied": 0, "replay": True}
    if once["eventsApplied"] == twice["eventsApplied"] and once["replay"] == twice["replay"]:
        raise AssertionError(f"{variant_id}: mock recover должен различать первый и повторный прогон")
    if twice["eventsApplied"] > 0 and twice["replay"]:
        raise AssertionError(f"{variant_id}: повтор recover не должен снова применять события")


def _assert_wait_shape(
    sample: dict[str, Any],
    *,
    variant_id: str,
    assignment: str,
) -> None:
    if sample.get("status") != "WAIT" or sample.get("reason") != "active":
        raise AssertionError(f"{variant_id}: ожидался WAIT/active: {sample!r}")
    if sample.get("assignment") != assignment:
        raise AssertionError(f"{variant_id}: assignment {sample.get('assignment')!r} != {assignment!r}")


def yaml_stand_task(*, workflow: str = "STANDARD", status: str = "planned") -> str:
    return (
        f"---\n"
        f"type: task\n"
        f"status: {status}\n"
        f"priority: high\n"
        f"created: 2026-12-24\n"
        f"updated: 2026-12-24\n"
        f"module: workflow-stand\n"
        f"workflow: {workflow}\n"
        f"parent: ../{STAND_EPIC_SLUG}/0000-stand.md\n"
        f"---\n\n"
        f"# Stand task journal\n\n"
        f"| Готово | Критерий |\n"
        f"|---|---|\n"
        f"| [ ] | AC-stand — критерий фикстуры |\n\n"
        f"- [ ] [0100. Tests](./0100-tests.md)\n"
    )


def yaml_stand_step() -> str:
    return (
        "---\n"
        "type: subtask\n"
        "status: planned\n"
        "priority: high\n"
        "created: 2026-12-24\n"
        "updated: 2026-12-24\n"
        "module: workflow-stand\n"
        "workflow: STANDARD\n"
        "parent: ./0000-stand-task.md\n"
        "---\n\n"
        "# TESTS step\n"
    )


def empty_queue_state() -> dict[str, Any]:
    return {
        "schema": 1,
        "seq": 0,
        "launch": None,
        "assignment": None,
        "revision": None,
        "registers": 0,
    }


def snapshot_watch_paths() -> list[str]:
    return [STAND_TASK_ROOT, STAND_STEP, STATE_REL]


def snapshot_bytes(stand: W03Stand, rel_paths: list[str]) -> dict[str, bytes]:
    return {
        rel: stand.read_bytes(rel)
        for rel in rel_paths
        if (stand.root / rel).is_file()
    }


def count_journal_events(stand: W03Stand) -> int:
    events_dir = stand.root / EVENTS_REL
    if not events_dir.is_dir():
        return 0
    return sum(1 for p in events_dir.iterdir() if p.is_file() and p.suffix == ".json")


def journal_event_names(stand: W03Stand) -> list[str]:
    events_dir = stand.root / EVENTS_REL
    if not events_dir.is_dir():
        return []
    return sorted(p.name for p in events_dir.iterdir() if p.is_file() and p.suffix == ".json")


def created_numbers_from_paths(paths: list[str]) -> list[str]:
    found: list[str] = []
    for rel in paths:
        match = _TASK_NUMBER.search(str(rel).replace("\\", "/"))
        if match:
            found.append(match.group(1))
    return found


def epic_published_task_numbers(stand: W03Stand) -> list[str]:
    epic = stand.root / STAND_EPIC_DIR
    if not epic.is_dir():
        return []
    numbers: list[str] = []
    for child in epic.iterdir():
        if child.is_dir() and _CHILD_TASK_DIR.match(child.name):
            numbers.append(child.name[:4])
    return sorted(numbers)


def observe_create_numbers(
    stand: W03Stand,
    responses: list[dict[str, Any]],
) -> list[str]:
    numbers: list[str] = []
    for resp in responses:
        data = resp.get("data") or {}
        paths = data.get("paths") or []
        if isinstance(paths, list):
            numbers.extend(created_numbers_from_paths([str(p) for p in paths]))
        for key in ("number", "task", "reserved"):
            value = data.get(key)
            if isinstance(value, str) and re.fullmatch(r"\d{4}", value):
                numbers.append(value)
            elif isinstance(value, int) and 0 <= value <= 9999:
                numbers.append(f"{value:04d}")
    numbers.extend(epic_published_task_numbers(stand))
    return numbers


def snapshot_tree_bytes(stand: W03Stand, rel_dir: str) -> dict[str, bytes]:
    root = stand.root / rel_dir
    if not root.exists():
        return {}
    if root.is_file():
        return {rel_dir: root.read_bytes()}
    out: dict[str, bytes] = {}
    for path in root.rglob("*"):
        if path.is_file():
            out[str(path.relative_to(stand.root))] = path.read_bytes()
    return out


def first_object_rel_from_create(response: dict[str, Any], slug: str) -> str | None:
    data = response.get("data") or {}
    paths = data.get("paths") or []
    if isinstance(paths, list):
        for rel in paths:
            text = str(rel).replace("\\", "/")
            if slug in text or _TASK_NUMBER.search(text):
                parts = Path(text).parts
                if len(parts) >= 2:
                    return str(Path(*parts[:-1])) if text.endswith(".md") or text.endswith(".json") else text
                return text
    published = None
    return published


def l1_snapshot_bytes(stand: W03Stand) -> dict[str, bytes]:
    launch = stand.root / L1_REL
    if not launch.is_dir():
        return {}
    return {
        str(p.relative_to(stand.root)): p.read_bytes()
        for p in launch.rglob("*")
        if p.is_file()
    }


def read_l1_snapshot_digest(stand: W03Stand) -> str | None:
    for rel in (SNAPSHOT_A_REL, L1_CONFIG_REL):
        path = stand.root / rel
        if not path.is_file():
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return raw_bytes_digest(path.read_bytes())
        if isinstance(data, dict):
            digest = data.get("digest")
            if isinstance(digest, str) and digest:
                return digest
            snapshot = data.get("snapshot")
            if isinstance(snapshot, dict):
                return digest_for_config(snapshot)
            if "timeouts" in data:
                return digest_for_config(data)
        return raw_bytes_digest(path.read_bytes())
    files = l1_snapshot_bytes(stand)
    if not files:
        return None
    joined = b"".join(files[key] for key in sorted(files))
    return raw_bytes_digest(joined)


def queue_seq(stand: W03Stand) -> int:
    if not (stand.root / STATE_REL).is_file():
        return 0
    data = json.loads(stand.read_text(STATE_REL))
    return int(data.get("seq") or 0)


def task_status_yaml(stand: W03Stand) -> str:
    return parse_yaml_front_matter(stand.read_text(STAND_TASK_ROOT)).get("status", "")


def step_status_yaml(stand: W03Stand) -> str:
    return parse_yaml_front_matter(stand.read_text(STAND_STEP)).get("status", "")


def step_map_checked(stand: W03Stand) -> bool:
    body = stand.read_text(STAND_TASK_ROOT)
    return bool(re.search(r"-\s*\[x\]\s+\[0100\.\s*Tests\]", body, re.IGNORECASE))


def criterion_row_checked(stand: W03Stand) -> bool:
    return "| [x]" in stand.read_text(STAND_TASK_ROOT) and "AC-stand" in stand.read_text(STAND_TASK_ROOT)


def adapter_write_event(
    stand: W03Stand,
    *,
    seq: int,
    request_id: str,
    kind: str,
    actor: str,
    result: dict[str, Any] | None = None,
) -> Path:
    body = {
        "schema": 1,
        "seq": seq,
        "requestId": request_id,
        "actor": actor,
        "kind": kind,
        "scope": {"task": "0001", "step": "0100"},
        "handlerPath": HANDLER_REL,
        "admissionPath": ADMISSION_REL,
        "result": result or {"status": "accepted"},
        "prevSeq": seq - 1 if seq > 0 else None,
    }
    path = stand.root / EVENTS_REL / f"{seq:04d}-{request_id}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(body, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
    state = json.loads(stand.read_text(STATE_REL))
    state["seq"] = seq
    stand.write_text(STATE_REL, json.dumps(state, indent=2, sort_keys=True) + "\n")
    return path


def adapter_seed_journal_chain(stand: W03Stand, *, count: int = 3) -> None:
    start = queue_seq(stand)
    for offset in range(1, count + 1):
        seq = start + offset
        adapter_write_event(
            stand,
            seq=seq,
            request_id=f"seed-{seq:04d}",
            kind="next",
            actor="orchestrator",
        )


def adapter_publish_config_snapshot_event(
    stand: W03Stand,
    *,
    request_id: str,
    snapshot_digest: str,
    snapshot_rel: str,
) -> None:
    adapter_write_event(
        stand,
        seq=queue_seq(stand) + 1,
        request_id=request_id,
        kind="config-snapshot",
        actor="orchestrator",
        result={"digest": snapshot_digest, "snapshotPath": snapshot_rel},
    )


def adapter_publish_event_then_partial_yaml(
    stand: W03Stand, *, request_id: str, fault: str | None = None,
) -> None:
    original = stand.read_bytes(STAND_TASK_ROOT)
    projection = {
        "path": STAND_TASK_ROOT,
        "text": original.decode("utf-8"),
        "digest": raw_bytes_digest(original),
    }
    if fault == "digest":
        projection["text"] += "\nСторонняя правка.\n"
    elif fault == "path":
        projection["path"] = STAND_STEP
    elif fault not in (None, "missing"):
        raise ValueError(fault)
    result: dict[str, Any] = {"status": "accepted"}
    if fault != "missing":
        result["taskProjection"] = projection
    adapter_write_event(
        stand,
        seq=queue_seq(stand) + 1,
        request_id=request_id,
        kind="next",
        actor="orchestrator",
        result=result,
    )
    partial = original.decode("utf-8").replace("status: planned", "status: in-progress", 1)
    partial = partial.replace("updated: 2026-12-24", "updated: 2026-12-25", 1)
    close = partial.index("---", 4)
    truncated = partial[:close] + "---\n"
    stand.write_text(STAND_TASK_ROOT, truncated)


def adapter_publish_confirmed_projection(stand: W03Stand, *, request_id: str) -> None:
    adapter_write_event(
        stand,
        seq=queue_seq(stand) + 1,
        request_id=request_id,
        kind="step-complete",
        actor="executor",
        result={"status": "accepted", "evidence": True},
    )
    projected = yaml_stand_task(status="in-progress").replace(
        "updated: 2026-12-24", "updated: 2026-12-25"
    )
    projected = _STEP_MAP_LINE.sub(
        lambda m: f"{m.group(1)}[x]{m.group(2)}",
        projected,
    )
    stand.write_text(STAND_TASK_ROOT, projected)
    stand.write_text(
        STAND_STEP,
        yaml_stand_step().replace("status: planned", "status: done"),
    )


def adapter_stage_pending_summary(stand: W03Stand, rel: str) -> None:
    path = stand.root / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"schema": 1, "pending": True}, sort_keys=True) + "\n", encoding="utf-8")


def adapter_corrupt_journal(stand: W03Stand, mode: str) -> None:
    events = sorted((stand.root / EVENTS_REL).glob("*.json"))
    if mode == "digest-a":
        if not events:
            raise AssertionError("digest-a: журнал пуст, нечего портить")
        first = json.loads(events[0].read_text(encoding="utf-8"))
        first["digest"] = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
        events[0].write_text(json.dumps(first, sort_keys=True) + "\n", encoding="utf-8")
    elif mode == "delete-mid-event":
        if len(events) < 2:
            raise AssertionError("delete-mid-event: нужно ≥2 посеянных событий")
        events[len(events) // 2].unlink()
    elif mode == "substitute-previous":
        if not events:
            raise AssertionError("substitute-previous: журнал пуст")
        first = json.loads(events[0].read_text(encoding="utf-8"))
        first["prevSeq"] = 99
        events[0].write_text(json.dumps(first, sort_keys=True) + "\n", encoding="utf-8")
    else:
        raise AssertionError(f"неизвестный режим порчи журнала: {mode!r}")


def adapter_write_snapshot_a(stand: W03Stand) -> str:
    snap = load_fixture("workflow-base.json")
    digest = digest_for_config(snap)
    stand.write_text(
        SNAPSHOT_A_REL,
        json.dumps({"schema": 1, "snapshot": snap, "digest": digest}, sort_keys=True) + "\n",
    )
    stand.write_text(
        L1_CONFIG_REL,
        json.dumps(snap, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
    )
    return digest


def adapter_overwrite_global_config_b(stand: W03Stand) -> None:
    cfg = load_fixture("workflow-base.json")
    cfg = copy.deepcopy(cfg)
    cfg["timeouts"]["targeted"] = 120
    stand.write_text(
        ".cursor/workflow.json",
        json.dumps(cfg, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
    )


def adapter_write_unpublished_event_temp(stand: W03Stand, *, request_id: str) -> Path:
    events = stand.root / EVENTS_REL
    events.mkdir(parents=True, exist_ok=True)
    tmp = events / f".tmp-{request_id}.json"
    tmp.write_text(
        json.dumps({"schema": 1, "requestId": request_id, "unpublished": True}, sort_keys=True)
        + "\n",
        encoding="utf-8",
    )
    return tmp


class W03Stand:
    def __init__(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.last_proc: subprocess.CompletedProcess[str] | None = None
        self._req_counter = 0
        self._init_git()
        self.materialize_epic_queue_shell()

    def close(self) -> None:
        self._restore_writable()
        self._tmp.cleanup()

    def _restore_writable(self) -> None:
        for rel in (EVENTS_REL, STAND_EPIC_DIR, QUEUE_REL):
            path = self.root / rel
            if path.exists():
                try:
                    path.chmod(path.stat().st_mode | stat.S_IWUSR | stat.S_IXUSR)
                except OSError:
                    pass

    def _init_git(self) -> None:
        env = {**os.environ, "GIT_AUTHOR_NAME": "w03", "GIT_AUTHOR_EMAIL": "w03@test"}
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True, capture_output=True)
        subprocess.run(["git", "config", "user.email", "w03@test"], cwd=self.root, check=True)
        subprocess.run(["git", "config", "user.name", "w03"], cwd=self.root, check=True)
        (self.root / ".cursor").mkdir(parents=True, exist_ok=True)
        (self.root / "README.md").write_text("w03 stand\n", encoding="utf-8")
        self.write_workflow_json()
        subprocess.run(["git", "add", "."], cwd=self.root, check=True, capture_output=True)
        subprocess.run(
            ["git", "commit", "-qm", "init"],
            cwd=self.root,
            check=True,
            capture_output=True,
            env=env,
        )

    def write_workflow_json(self) -> None:
        cfg = load_fixture("workflow-base.json")
        self.write_text(
            ".cursor/workflow.json",
            json.dumps(cfg, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        )

    def tree_fingerprint(self) -> frozenset[str]:
        skip = {REQUEST_REL, REQUEST_B_REL}
        return frozenset(p for p in tree_fingerprint(self.root) if p not in skip)

    def write_bytes(self, rel: str, data: bytes) -> Path:
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return path

    def write_text(self, rel: str, text: str) -> Path:
        return self.write_bytes(rel, text.encode("utf-8"))

    def read_bytes(self, rel: str) -> bytes:
        return (self.root / rel).read_bytes()

    def read_text(self, rel: str) -> str:
        return self.read_bytes(rel).decode("utf-8")

    def materialize_epic_queue_shell(self) -> None:
        (self.root / STAND_EPIC_DIR).mkdir(parents=True, exist_ok=True)
        self.write_text(f"{STAND_EPIC_DIR}/0000-stand.md", yaml_epic_root())
        (self.root / EVENTS_REL).mkdir(parents=True, exist_ok=True)
        (self.root / L1_REL).mkdir(parents=True, exist_ok=True)
        adapter_write_snapshot_a(self)
        self.write_text(STATE_REL, json.dumps(empty_queue_state(), indent=2, sort_keys=True) + "\n")
        fixtures = self.root / STAND_EPIC_DIR / "media" / "0000" / "tests" / "fixtures"
        fixtures.mkdir(parents=True, exist_ok=True)
        for name in ("test-event-handler.json", "admission-fixed.json", "workflow-base.json"):
            rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/{name}"
            self.write_text(
                rel,
                json.dumps(load_fixture(name), ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            )

    def materialize_planned_standard_task(self) -> None:
        (self.root / STAND_TASK_DIR).mkdir(parents=True, exist_ok=True)
        self.write_text(STAND_TASK_ROOT, yaml_stand_task())
        self.write_text(STAND_STEP, yaml_stand_step())
        epic_map = self.read_text(f"{STAND_EPIC_DIR}/0000-stand.md")
        if "0001-task-_-journal-stand" not in epic_map:
            self.write_text(
                f"{STAND_EPIC_DIR}/0000-stand.md",
                epic_map.rstrip()
                + "\n- [ ] [0001. Stand](./0001-task-_-journal-stand/0000-stand-task.md)\n",
            )

    def materialize_draft_standard_task(self) -> None:
        self.materialize_planned_standard_task()
        self.write_text(STAND_TASK_ROOT, yaml_stand_task(status="draft"))

    def _next_request_id(self, prefix: str) -> str:
        self._req_counter += 1
        return f"{prefix}-{self._req_counter}"

    def make_events_unwritable(self) -> None:
        events = self.root / EVENTS_REL
        events.mkdir(parents=True, exist_ok=True)
        events.chmod(stat.S_IRUSR | stat.S_IXUSR)

    def restore_events_writable(self) -> None:
        events = self.root / EVENTS_REL
        if events.exists():
            events.chmod(stat.S_IRWXU)

    def make_epic_unwritable(self) -> None:
        epic = self.root / STAND_EPIC_DIR
        epic.chmod(stat.S_IRUSR | stat.S_IXUSR)

    def restore_epic_writable(self) -> None:
        epic = self.root / STAND_EPIC_DIR
        if epic.exists():
            epic.chmod(stat.S_IRWXU)

    def run_op(
        self,
        op: str,
        payload: dict[str, Any],
        *,
        actor: str = "orchestrator",
        epic: str | None = "9001",
        task: str | None = None,
        step: str | None = None,
        request_id: str | None = None,
        expected_seq: int | None = 0,
        request_rel: str = REQUEST_REL,
    ) -> dict[str, Any]:
        if not WORKFLOW_PY.is_file():
            self.last_proc = None
            return {
                "schema": 1,
                "status": "ERROR",
                "reason": "workflow_entry_missing",
                "data": {},
                "next": [],
            }
        request: dict[str, Any] = {
            "schema": 1,
            "epic": epic,
            "actor": actor,
            "requestId": request_id or self._next_request_id(f"w03-{op}"),
            "expectedSeq": expected_seq,
            "payload": payload,
        }
        if task is not None:
            request["task"] = task
        if step is not None:
            request["step"] = step
        req_path = self.root / request_rel
        req_path.parent.mkdir(parents=True, exist_ok=True)
        req_path.write_text(json.dumps(request, ensure_ascii=False), encoding="utf-8")
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), op, "--request", request_rel],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=30,
        )
        self.last_proc = proc
        parsed = parse_cli_envelope(proc.stdout)
        if parsed is not None and proc.returncode in CLI_CONTRACT_EXIT_CODES:
            return parsed
        detail = proc.stdout.strip() or proc.stderr.strip() or f"exit {proc.returncode}"
        return {
            "schema": 1,
            "status": "ERROR",
            "reason": "workflow_cli_failed",
            "data": {"detail": detail},
            "next": [],
        }

    def senior_approve(
        self,
        *,
        request_id: str,
        expected_seq: int | None = 0,
        path: str = STAND_TASK_ROOT,
    ) -> dict[str, Any]:
        payload = {
            "path": path,
            "revision": "stand-admission-v1",
            "decisionPath": ADMISSION_REL,
        }
        return self.run_op(
            "approve",
            payload,
            actor="senior",
            task="0001",
            request_id=request_id,
            expected_seq=expected_seq,
        )

    def executor_step_start(
        self,
        *,
        request_id: str,
        expected_seq: int | None = None,
    ) -> dict[str, Any]:
        payload = {"step": "0100", "path": STAND_STEP}
        return self.run_op(
            "step-start",
            payload,
            actor="executor",
            task="0001",
            step="0100",
            request_id=request_id,
            expected_seq=expected_seq if expected_seq is not None else queue_seq(self),
        )

    def executor_step_complete(
        self,
        *,
        request_id: str,
        evidence: dict[str, Any],
        expected_seq: int | None = None,
    ) -> dict[str, Any]:
        payload = {"step": "0100", "path": STAND_STEP, "evidence": evidence}
        return self.run_op(
            "step-complete",
            payload,
            actor="executor",
            task="0001",
            step="0100",
            request_id=request_id,
            expected_seq=expected_seq if expected_seq is not None else queue_seq(self),
        )

    def next(
        self,
        *,
        launch: str | None = "L1",
        request_id: str | None = None,
        expected_seq: int | None = 0,
        request_rel: str = REQUEST_REL,
        extra_payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        payload = {
            "launch": launch,
            "configPath": ".cursor/workflow.json",
            "capabilities": DEFAULT_CAPABILITIES,
        }
        if extra_payload:
            payload.update(extra_payload)
        return self.run_op(
            "next",
            payload,
            request_id=request_id,
            expected_seq=expected_seq,
            request_rel=request_rel,
        )

    def resume(self, *, request_id: str, expected_seq: int | None = None, action: str = "recover") -> dict[str, Any]:
        payload = {"launch": "L1", "queuePath": QUEUE_REL, "action": action}
        return self.run_op(
            "resume",
            payload,
            request_id=request_id,
            expected_seq=expected_seq if expected_seq is not None else queue_seq(self),
        )

    def create_child_task(self, *, slug: str, request_id: str) -> dict[str, Any]:
        payload = {
            "author": "author",
            "kind": "task",
            "slug": slug,
            "parent": f"{STAND_EPIC_DIR}/0000-stand.md",
            "template": "task",
            "fields": {"workflow": "STANDARD"},
        }
        return self.run_op("create", payload, actor="author", epic=None, request_id=request_id)

    def run_parallel_next(
        self,
        *,
        request_id_a: str,
        request_id_b: str,
        expected_seq: int = 0,
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        barrier = threading.Barrier(2)

        def worker(rid: str, rel: str) -> dict[str, Any]:
            barrier.wait(timeout=5)
            return self.next(request_id=rid, expected_seq=expected_seq, request_rel=rel)

        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            fa = pool.submit(worker, request_id_a, REQUEST_REL)
            fb = pool.submit(worker, request_id_b, REQUEST_B_REL)
            return fa.result(timeout=60), fb.result(timeout=60)

    def reservation_observed(self) -> bool:
        intent = self.root / COUNTER_INTENT_REL
        if intent.is_file():
            return True
        queue = self.root / QUEUE_REL
        if queue.is_dir():
            for path in queue.rglob("*"):
                name = path.name.lower()
                if path.is_file() and (
                    "intent" in name or name.endswith(".tmp") or name.startswith(".tmp")
                ):
                    return True
        return False

    def first_create_fully_published(self, slug: str) -> bool:
        epic = self.root / STAND_EPIC_DIR
        if not epic.is_dir():
            return False
        for child in epic.iterdir():
            if not child.is_dir():
                continue
            if slug in child.name or _CHILD_TASK_DIR.match(child.name):
                roots = list(child.glob("0000-*.md"))
                if roots and child.name[:4] not in {"0001"}:
                    return True
        return False

    def interrupt_create_publication(
        self,
        *,
        slug: str,
        request_id: str,
        timeout_s: float = 2.0,
    ) -> dict[str, Any]:
        result: dict[str, Any] = {}
        started = threading.Event()

        def worker() -> None:
            started.set()
            result["response"] = self.create_child_task(slug=slug, request_id=request_id)

        thread = threading.Thread(target=worker, daemon=True)
        thread.start()
        started.wait(timeout=2)
        deadline = time.monotonic() + timeout_s
        blocked = False
        published_early = False
        while time.monotonic() < deadline:
            if self.first_create_fully_published(slug) and not self.reservation_observed():
                published_early = True
                break
            if self.reservation_observed() and not self.first_create_fully_published(slug):
                self.make_epic_unwritable()
                blocked = True
                break
            if not thread.is_alive():
                break
            time.sleep(0.005)
        thread.join(timeout=30)
        self.restore_epic_writable()
        response = result.get("response") or {
            "schema": 1,
            "status": "ERROR",
            "reason": "create_thread_missing",
            "data": {},
            "next": [],
        }
        return {
            "response": response,
            "blocked": blocked,
            "publishedEarly": published_early,
            "publishedAfter": self.first_create_fully_published(slug),
            "reservation": self.reservation_observed(),
        }


def assert_bytes_unchanged(stand: W03Stand, before: dict[str, bytes], *, variant_id: str) -> None:
    for rel, old in before.items():
        if stand.read_bytes(rel) != old:
            raise AssertionError(f"{variant_id}: байты {rel!r} изменились")


def assert_task_start_views(
    stand: W03Stand,
    *,
    variant_id: str,
    before: dict[str, bytes],
) -> dict[str, Any]:
    if task_status_yaml(stand) != "in-progress":
        raise AssertionError(f"{variant_id}: задача не in-progress")
    if step_status_yaml(stand) != "planned":
        raise AssertionError(
            f"{variant_id}: шаг должен остаться planned до step-start, сейчас {step_status_yaml(stand)!r}"
        )
    if step_map_checked(stand):
        raise AssertionError(f"{variant_id}: галочка шага 0100 не ставится на начале задачи")
    if criterion_row_checked(stand):
        raise AssertionError(f"{variant_id}: независимый критерий AC-stand не должен измениться")
    before_task = parse_yaml_front_matter(before[STAND_TASK_ROOT].decode("utf-8"))
    after_task = parse_yaml_front_matter(stand.read_text(STAND_TASK_ROOT))
    if before_task.get("updated") == after_task.get("updated"):
        raise AssertionError(f"{variant_id}: updated задачи не изменился")
    state = json.loads(stand.read_text(STATE_REL))
    if int(state.get("seq") or 0) < 1:
        raise AssertionError(f"{variant_id}: seq очереди не продвинулся")
    if count_journal_events(stand) < 1:
        raise AssertionError(f"{variant_id}: нет события в журнале")
    if STAND_TASK_ROOT in before and stand.read_bytes(STAND_TASK_ROOT) == before[STAND_TASK_ROOT]:
        raise AssertionError(f"{variant_id}: YAML задачи не обновился после начала")
    if STAND_STEP in before and stand.read_bytes(STAND_STEP) != before[STAND_STEP]:
        raise AssertionError(f"{variant_id}: YAML шага не должен меняться на начале задачи")
    return state


def assert_transition_envelope_ok(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
    op: str,
) -> dict[str, Any]:
    guard_product_cli(response, variant_id=variant_id, op=op)
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") != "OK":
        raise AssertionError(f"{variant_id}: ожидался OK {op}: {response!r}")
    return response.get("data") or {}


def assert_next_started_task(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
    before: dict[str, bytes],
) -> dict[str, Any]:
    data = assert_next_reservation_ok(response, variant_id=variant_id, stand=stand)
    assert_task_start_views(stand, variant_id=variant_id, before=before)
    return data


def assert_executor_step_start_ok(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
) -> dict[str, Any]:
    data = assert_transition_envelope_ok(
        response, variant_id=variant_id, stand=stand, op="step-start"
    )
    if step_status_yaml(stand) != "in-progress":
        raise AssertionError(f"{variant_id}: после step-start шаг должен быть in-progress")
    return data


def assert_request_replay(
    first: dict[str, Any],
    replay: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
    op: str,
    events_before: int,
    snapshots_before: dict[str, bytes],
) -> None:
    guard_product_cli(replay, variant_id=variant_id, op=op)
    assert_response_envelope(replay)
    if replay.get("status") != "OK":
        raise AssertionError(f"{variant_id}: replay ожидал OK: {replay!r}")
    if replay.get("data", {}).get("replay") is not True:
        raise AssertionError(f"{variant_id}: ожидался replay=true")
    if count_journal_events(stand) != events_before:
        raise AssertionError(f"{variant_id}: повтор создал лишнее событие")
    for key in ("status", "reason", "seq"):
        if replay.get(key) != first.get(key):
            raise AssertionError(f"{variant_id}: поле {key} replay != first")
    assert_bytes_unchanged(stand, snapshots_before, variant_id=variant_id)


def assert_step_complete_evidence_reject(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
    events_before: int,
    bytes_before: dict[str, bytes],
) -> None:
    guard_product_cli(response, variant_id=variant_id, op="step-complete")
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") not in frozenset({"INVALID", "FAILED", "DENIED"}):
        raise AssertionError(f"{variant_id}: ожидался отказ step-complete: {response!r}")
    reason = str(response.get("reason") or "")
    blob = json.dumps(response, ensure_ascii=False).lower()
    if reason not in EVIDENCE_REJECT_REASONS and "evidence" not in blob:
        raise AssertionError(
            f"{variant_id}: отказ complete должен ссылаться на evidence, got {reason!r}: {response!r}"
        )
    if response.get("status") == "DENIED" and stand.last_proc is not None:
        assert_reject_envelope(response, expected_status="DENIED", exit_code=3)
    if count_journal_events(stand) != events_before:
        raise AssertionError(f"{variant_id}: отказ добавил событие")
    assert_bytes_unchanged(stand, bytes_before, variant_id=variant_id)


def assert_request_id_mismatch(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
    op: str,
    events_before: int,
) -> None:
    guard_product_cli(response, variant_id=variant_id, op=op)
    assert_response_envelope(response)
    if response.get("status") not in frozenset({"INVALID", "DENIED", "BLOCKED", "FAILED", "ERROR"}):
        raise AssertionError(f"{variant_id}: ожидался отказ requestId: {response!r}")
    if count_journal_events(stand) != events_before:
        raise AssertionError(f"{variant_id}: появилось лишнее событие")


def assert_publish_aborted(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
    op: str,
    events_before: int,
    bytes_before: dict[str, bytes],
) -> None:
    if response.get("reason") == "unknown_command":
        guard_product_cli(response, variant_id=variant_id, op=op)
    else:
        assert_response_envelope(response)
        if response.get("status") == "OK":
            raise AssertionError(f"{variant_id}: обрыв публикации не должен возвращать OK")
        if response.get("status") not in frozenset(
            {"INVALID", "DENIED", "BLOCKED", "FAILED", "ERROR"}
        ):
            raise AssertionError(f"{variant_id}: ожидался отказ при обрыве: {response!r}")
    if count_journal_events(stand) != events_before:
        raise AssertionError(f"{variant_id}: обрыв добавил событие")
    assert_bytes_unchanged(stand, bytes_before, variant_id=variant_id)


def assert_recovery_coherent(
    stand: W03Stand,
    *,
    variant_id: str,
    journal_before: list[str],
    l1_before: dict[str, bytes],
    expect_task_in_progress: bool = True,
) -> None:
    if expect_task_in_progress and task_status_yaml(stand) != "in-progress":
        raise AssertionError(f"{variant_id}: после recovery задача должна быть in-progress")
    if not journal_before:
        raise AssertionError(f"{variant_id}: снимок журнала пуст — нумерацию нельзя сверить")
    if journal_event_names(stand) != journal_before:
        raise AssertionError(f"{variant_id}: имена событий журнала перенумерованы")
    if not l1_before:
        raise AssertionError(f"{variant_id}: снимок L1 пуст")
    after_l1 = l1_snapshot_bytes(stand)
    if after_l1 != l1_before:
        raise AssertionError(f"{variant_id}: каталог L1 перезаписан")


def assert_history_not_renumbered(
    stand: W03Stand,
    *,
    variant_id: str,
    names_after_prepare: list[str],
    names_after_fault: list[str],
    l1_before: dict[str, bytes],
) -> None:
    if not names_after_prepare:
        raise AssertionError(f"{variant_id}: журнал не подготовлен до порчи")
    after = journal_event_names(stand)
    if after != names_after_fault:
        raise AssertionError(
            f"{variant_id}: resume перенумеровал историю {names_after_fault!r} -> {after!r}"
        )
    remaining = set(names_after_fault)
    original = set(names_after_prepare)
    if not remaining.issubset(original):
        raise AssertionError(f"{variant_id}: появились чужие имена событий {after!r}")
    if not l1_before:
        raise AssertionError(f"{variant_id}: снимок L1 пуст")
    if l1_snapshot_bytes(stand) != l1_before:
        raise AssertionError(f"{variant_id}: каталог L1 перезаписан")


def assert_summary_not_registered(stand: W03Stand, *, variant_id: str) -> None:
    state = json.loads(stand.read_text(STATE_REL))
    if state.get("summaryRegistered"):
        raise AssertionError(f"{variant_id}: сводка уже зарегистрирована до recover")
    if int(state.get("registers") or 0) > 0:
        raise AssertionError(f"{variant_id}: счётчик register уже изменён")


def assert_next_reservation_ok(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
) -> dict[str, Any]:
    guard_product_cli(response, variant_id=variant_id, op="next")
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") != "OK":
        raise AssertionError(f"{variant_id}: первый next ожидал OK резерв: {response!r}")
    data = response.get("data") or {}
    if not data.get("assignment"):
        raise AssertionError(f"{variant_id}: OK next без assignment: {data!r}")
    return data


def assert_next_denied_seq(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
) -> None:
    guard_product_cli(response, variant_id=variant_id, op="next")
    if stand.last_proc is not None:
        assert_reject_envelope(response, expected_status="DENIED", exit_code=3)


def assert_next_wait_active(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
    expect_assignment: str,
    state_before: dict[str, Any],
) -> None:
    guard_product_cli(response, variant_id=variant_id, op="next")
    assert_response_envelope(response)
    if response.get("status") != "WAIT":
        raise AssertionError(f"{variant_id}: ожидался WAIT: {response!r}")
    if response.get("reason") != "active":
        raise AssertionError(f"{variant_id}: ожидался reason=active: {response!r}")
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    data = response.get("data") or {}
    if data.get("assignment") != expect_assignment:
        raise AssertionError(f"{variant_id}: assignment {data.get('assignment')!r} != {expect_assignment!r}")
    after = json.loads(stand.read_text(STATE_REL))
    if after.get("registers") != state_before.get("registers"):
        raise AssertionError(f"{variant_id}: счётчик register изменился при WAIT")


def assert_race_next_exact(
    first: dict[str, Any],
    second: dict[str, Any],
    *,
    variant_id: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    guard_product_cli(first, variant_id=f"{variant_id}-a", op="next")
    guard_product_cli(second, variant_id=f"{variant_id}-b", op="next")
    winners = [r for r in (first, second) if r.get("status") == "OK"]
    denied = [r for r in (first, second) if r.get("status") == "DENIED"]
    if len(winners) != 1 or len(denied) != 1:
        raise AssertionError(f"{variant_id}: гонка next требует 1 OK и 1 DENIED: {first!r} | {second!r}")
    a_ok = winners[0]["data"].get("assignment")
    if not a_ok:
        raise AssertionError(f"{variant_id}: победитель next без assignment")
    if winners[0]["data"].get("assignment") == denied[0].get("data", {}).get("assignment"):
        raise AssertionError(f"{variant_id}: два ответа с одним assignment")
    return winners[0], denied[0]


def assert_resume_ok(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
    expect_applied: int | None = None,
    allow_replay: bool = False,
) -> dict[str, Any]:
    guard_product_cli(response, variant_id=variant_id, op="resume")
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") != "OK":
        raise AssertionError(f"{variant_id}: ожидался OK resume: {response!r}")
    data = response.get("data") or {}
    if expect_applied is not None:
        applied = int(data.get("eventsApplied", -1))
        if applied != expect_applied:
            raise AssertionError(f"{variant_id}: eventsApplied {applied} != {expect_applied}")
    if allow_replay and not data.get("replay"):
        raise AssertionError(f"{variant_id}: ожидался replay=true на повторе recover")
    return data


def assert_resume_blocked(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
) -> None:
    guard_product_cli(response, variant_id=variant_id, op="resume")
    if response.get("status") != "BLOCKED":
        raise AssertionError(f"{variant_id}: ожидался BLOCKED resume: {response!r}")
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)


def assert_next_blocked_ambiguous(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W03Stand,
) -> None:
    guard_product_cli(response, variant_id=variant_id, op="next")
    if response.get("status") != "BLOCKED":
        raise AssertionError(f"{variant_id}: next на неоднозначной очереди ожидает BLOCKED: {response!r}")
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)


def assert_content_revision_stable_confirmed(
    stand: W03Stand,
    *,
    variant_id: str,
    before_text: str,
    before_digest: str,
) -> None:
    after_text = stand.read_text(STAND_TASK_ROOT)
    if raw_bytes_digest(before_text.encode()) == raw_bytes_digest(after_text.encode()):
        raise AssertionError(f"{variant_id}: сырой digest должен измениться")
    if not step_map_checked(stand):
        raise AssertionError(f"{variant_id}: подтверждённый переход должен отметить шаг в карте")
    after_digest = require_product_content_digest(stand, STAND_TASK_ROOT, variant_id=variant_id)
    if before_digest != after_digest:
        raise AssertionError(
            f"{variant_id}: содержательная версия изменилась {before_digest!r} -> {after_digest!r}"
        )


def assert_content_revision_changed(
    stand: W03Stand,
    *,
    variant_id: str,
    before_digest: str,
) -> None:
    after_digest = require_product_content_digest(stand, STAND_TASK_ROOT, variant_id=variant_id)
    if after_digest == before_digest:
        raise AssertionError(f"{variant_id}: содержательная версия должна измениться")


def assert_create_publication_blocked(outcome: dict[str, Any], *, variant_id: str) -> None:
    response = outcome["response"]
    guard_product_cli(response, variant_id=variant_id, op="create")
    if outcome.get("publishedEarly"):
        raise AssertionError(
            f"{variant_id}: первая публикация завершилась без окна резерва: {response!r}"
        )
    if not outcome.get("blocked") and not outcome.get("reservation"):
        raise AssertionError(
            f"{variant_id}: резерв номера не наблюдался и публикация не остановлена: {outcome!r}"
        )
    if response.get("status") == "OK" and outcome.get("publishedAfter"):
        raise AssertionError(
            f"{variant_id}: публикация не BLOCKED, create вернул OK: {response!r}"
        )
    if response.get("status") not in frozenset({"BLOCKED", "FAILED", "ERROR", "DENIED", "INVALID"}):
        if response.get("status") == "OK":
            raise AssertionError(f"{variant_id}: ожидался BLOCKED публикации: {response!r}")


def assert_yaml_write_aborted(stand: W03Stand, *, variant_id: str) -> None:
    text = stand.read_text(STAND_TASK_ROOT)
    if "# Stand task journal" in text:
        raise AssertionError(f"{variant_id}: YAML задачи не оборван, тело постановки на месте")
    if not text.startswith("---"):
        raise AssertionError(f"{variant_id}: оборванный YAML потерял начало front matter")
    if text.count("---") < 2:
        raise AssertionError(f"{variant_id}: оборванный YAML без закрывающего front matter")


def assert_unique_success_numbers(numbers: list[str], *, variant_id: str, minimum: int) -> None:
    cleaned = [n for n in numbers if n]
    if len(cleaned) < minimum:
        raise AssertionError(
            f"{variant_id}: видно {cleaned!r}, нужно ≥{minimum} номеров созданных задач"
        )
    if len(cleaned) != len(set(cleaned)):
        raise AssertionError(f"{variant_id}: номера не уникальны: {cleaned!r}")


def fixed_admission_fact() -> dict[str, Any]:
    return load_fixture("admission-fixed.json")
