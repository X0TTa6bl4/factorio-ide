"""Сквозная приёмка WF-10: снимок очереди, пакет 10.10, контрактный RED."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from .paths import resolve_inside_root

EPIC_0024_SLUG = "0024-epic-_-development-workflow"
PACKAGE_DIR = (
    ".cursor/tasks/0024-epic-_-development-workflow/0012-task-_-acceptance"
    "/media/0012/implementation/architecture-review"
)

_LIVE_SKIP_SUFFIXES = (
    "/media/queue/state.json",
    "/media/queue/events/",
)

_LIVE_SKIP_PARTS = (
    "/0012-task-_-acceptance/media/",
)


def digest_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def is_contract_red_reason(reason: str) -> bool:
    blob = (reason or "").lower()
    if "importerror" in blob or "no module named" in blob:
        return False
    return True


def classify_red_outcome(exc: BaseException) -> str:
    if isinstance(exc, (ImportError, ModuleNotFoundError)):
        return "infra"
    return "contract"


def _should_skip_live_path(rel: str) -> bool:
    norm = rel.replace("\\", "/")
    for part in _LIVE_SKIP_PARTS:
        if part in norm:
            return True
    for suf in _LIVE_SKIP_SUFFIXES:
        if suf.endswith("/"):
            if suf in norm:
                return True
        elif norm.endswith(suf):
            return True
    return False


def snapshot_live_queue(root: Path, *, epic_slug: str = EPIC_0024_SLUG) -> dict[str, str]:
    """SHA-256 байтов материалов эпика 0024 без потоковых логов и стенда 0012."""
    epic = root / ".cursor" / "tasks" / epic_slug
    if not epic.is_dir():
        raise ValueError("epic_missing")
    out: dict[str, str] = {}
    for path in sorted(epic.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(root).as_posix()
        if _should_skip_live_path(rel):
            continue
        out[rel] = digest_bytes(path.read_bytes())
    return out


def assert_snapshots_equal(
    before: dict[str, str],
    after: dict[str, str],
    *,
    variant_id: str,
) -> None:
    if before.keys() != after.keys():
        missing = sorted(set(before) - set(after))
        extra = sorted(set(after) - set(before))
        raise AssertionError(
            f"{variant_id}: дерево 0024 изменилось missing={missing[:5]} extra={extra[:5]}"
        )
    for rel, dig in before.items():
        if after[rel] != dig:
            raise AssertionError(f"{variant_id}: изменились байты {rel}")


def epic_0023_present(root: Path) -> bool:
    tasks = root / ".cursor" / "tasks"
    if not tasks.is_dir():
        return False
    return any(p.is_dir() and p.name.startswith("0023-") for p in tasks.iterdir())


def collect_wf_task_evidence(root: Path, *, epic_slug: str = EPIC_0024_SLUG) -> list[dict[str, Any]]:
    epic = root / ".cursor" / "tasks" / epic_slug
    rows: list[dict[str, Any]] = []
    if not epic.is_dir():
        return rows
    for task_dir in sorted(epic.iterdir()):
        if not task_dir.is_dir() or not task_dir.name[:4].isdigit():
            continue
        num = task_dir.name[:4]
        greens = [
            p
            for p in task_dir.rglob("*-green.json")
            if p.is_file() and "media" in p.parts
        ]
        seen: set[str] = set()
        for g in sorted(greens):
            rel = g.relative_to(root).as_posix()
            if rel in seen:
                continue
            seen.add(rel)
            try:
                doc = json.loads(g.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                doc = {"status": "UNREADABLE"}
            rows.append(
                {
                    "task": num,
                    "path": rel,
                    "status": doc.get("status"),
                    "selection": doc.get("selection") or doc.get("command"),
                    "manifestSha256": doc.get("manifestSha256"),
                }
            )
    return rows


def build_package_10_10(root: Path, *, revision: str | None = None) -> dict[str, Any]:
    """Пакет для старшего архитектора; без автоматического APPROVED."""
    evidence = collect_wf_task_evidence(root)
    digest_src = json.dumps(evidence, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    rev = revision or digest_bytes(digest_src.encode())[:16]
    out_rel_dir = f"{PACKAGE_DIR}/{rev}"
    out_dir = root / out_rel_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    pkg: dict[str, Any] = {
        "schema": 1,
        "revision": rev,
        "epic": "0024",
        "stage": "10.10",
        "wfEvidence": evidence,
        "regression": {
            "A1": "P(01)+P(13)",
            "A2": "W14-01 UTF-8/requestId",
            "A3": "config snapshot",
            "A4": "paths inside root",
            "A5": "schema rejects",
            "A6": "attempt/runId linkage",
        },
        "decision": {
            "verdict": None,
            "note": "Передать старшему архитектору; автоматизация не выдаёт APPROVED.",
        },
        "packageDigest": "",
    }
    pkg["packageDigest"] = digest_bytes(
        json.dumps({k: v for k, v in pkg.items() if k != "packageDigest"}, sort_keys=True).encode()
    )
    pkg_path = out_dir / "package.json"
    pkg_path.write_text(json.dumps(pkg, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    prompt_path = out_dir / "prompt.md"
    lines = [
        "# Архитектурная приёмка 10.10 (эпик 0024)",
        "",
        f"Ревизия пакета: `{rev}`",
        "",
        "Содержит сводку GREEN по задачам WF-01–11 и фиксацию регрессии A1–A6.",
        "Вердикт старшего архитектора записывается отдельно; зависимые задачи не открываются автоматически.",
    ]
    prompt_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return {
        "revision": rev,
        "packagePath": pkg_path.relative_to(root).as_posix(),
        "promptPath": prompt_path.relative_to(root).as_posix(),
        "packageDigest": pkg["packageDigest"],
        "wfTasks": len(evidence),
    }


def prove_acceptance_red(*, fixture_root: str) -> dict[str, Any]:
    """Контрактный RED: несовпадение снимка очереди до реализации проверки."""
    root = Path(fixture_root)
    sample = root / ".cursor" / "acceptance-fixture" / "tamper.json"
    if sample.is_file():
        try:
            spec = json.loads(sample.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return {"status": "ERROR", "detail": classify_red_outcome(exc)}
        before = spec.get("before") or {}
        after = spec.get("after") or {}
    else:
        before = {"a": "1"}
        after = {"a": "2"}
    try:
        assert_snapshots_equal(before, after, variant_id="prove-red")
        return {"status": "FAILED", "reason": "false_red", "profile": "TESTS"}
    except AssertionError as exc:
        if is_contract_red_reason(str(exc)):
            return {
                "status": "RED",
                "reason": "live_queue_tamper_detected",
                "profile": "TESTS",
                "detail": str(exc),
            }
        return {"status": "ERROR", "detail": str(exc)}


def reload_queue_state(queue_dir: Path) -> dict[str, Any]:
    """Перечитать state.json и события (имитация перезапуска процесса)."""
    state_path = queue_dir / "state.json"
    if not state_path.is_file():
        return {"schema": 1, "seq": 0}
    state = json.loads(state_path.read_text(encoding="utf-8"))
    events = sorted((queue_dir / "events").glob("*.json"))
    state["_eventCount"] = len(events)
    if events:
        try:
            last = json.loads(events[-1].read_text(encoding="utf-8"))
            state["_lastSeq"] = last.get("seq")
        except (OSError, json.JSONDecodeError):
            state["_lastSeq"] = None
    return state


def read_path_inside(root: Path, rel: str) -> bytes | None:
    resolved = resolve_inside_root(root, rel)
    if resolved is None or not resolved.is_file():
        return None
    return resolved.read_bytes()