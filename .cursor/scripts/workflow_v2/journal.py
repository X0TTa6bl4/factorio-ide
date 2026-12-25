"""Журнал эпика: блокировка, события, проекции и восстановление (WF-03)."""

from __future__ import annotations

import fcntl
import hashlib
import json
import os
import re
import tempfile
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

from .digest import digest_for_config
from .envelope import response_envelope
from .json_strict import JsonStrictError, load_strict_object_bytes
from .paths import resolve_inside_root

_FRONTMATTER_RE = re.compile(r"\A---\r?\n([\s\S]*?)\r?\n---", re.MULTILINE)
_STEP_MAP_LINE = re.compile(
    r"^(\s*-\s*)\[[ xX]\](\s+\[.+?\]\(.+?\)\s*)$",
    re.MULTILINE,
)
_TASK_DIR_RE = re.compile(r"^(\d{4})-(task|bug)-")


def resolve_epic_dir(root: Path, epic_id: str) -> Path | None:
    eid = str(epic_id).zfill(4)
    tasks = root / ".cursor" / "tasks"
    if not tasks.is_dir():
        return None
    for child in tasks.iterdir():
        if child.is_dir() and child.name.startswith(f"{eid}-epic-"):
            return child
    return None


def queue_dir_for_epic(epic_dir: Path) -> Path:
    return epic_dir / "media" / "queue"


def _atomic_write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    old = path.read_bytes() if path.exists() else None
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        tmp = Path(stream.name)
        stream.write(text.encode("utf-8"))
        stream.flush()
        os.fsync(stream.fileno())
    try:
        tmp.replace(path)
        fd = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    except OSError:
        if old is not None:
            path.write_bytes(old)
        tmp.unlink(missing_ok=True)
        raise
    finally:
        if tmp.exists():
            tmp.unlink(missing_ok=True)


def write_files_atomic(updates: dict[Path, str]) -> None:
    pending: dict[Path, Path] = {}
    old: dict[Path, bytes | None] = {}
    changed: list[Path] = []
    try:
        for path, contents in updates.items():
            old[path] = path.read_bytes() if path.exists() else None
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
                pending[path] = Path(stream.name)
                stream.write(contents.encode())
        for path, tmp in pending.items():
            tmp.replace(path)
            changed.append(path)
    except BaseException:
        for path in reversed(changed):
            if old[path] is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(old[path])  # type: ignore[arg-type]
        raise
    finally:
        for tmp in pending.values():
            tmp.unlink(missing_ok=True)


@contextmanager
def queue_lock(queue_dir: Path) -> Iterator[None]:
    queue_dir.mkdir(parents=True, exist_ok=True)
    fd = os.open(queue_dir, os.O_RDONLY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        os.close(fd)


def load_state(queue_dir: Path) -> dict[str, Any]:
    path = queue_dir / "state.json"
    if not path.is_file():
        return {
            "schema": 1,
            "seq": 0,
            "launch": None,
            "assignment": None,
            "revision": None,
            "registers": 0,
        }
    try:
        data = load_strict_object_bytes(path.read_bytes())
    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        return {
            "schema": 1,
            "seq": 0,
            "launch": None,
            "assignment": None,
            "revision": None,
            "registers": 0,
        }
    return data


def save_state(queue_dir: Path, state: dict[str, Any]) -> None:
    text = json.dumps(state, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    _atomic_write(queue_dir / "state.json", text)


def list_event_files(events_dir: Path) -> list[Path]:
    if not events_dir.is_dir():
        return []
    return sorted(
        p
        for p in events_dir.iterdir()
        if p.is_file() and p.suffix == ".json" and not p.name.startswith(".")
    )


def event_canonical_digest(body: dict[str, Any]) -> str:
    payload = {
        k: v
        for k, v in body.items()
        if k != "digest"
    }
    text = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def load_event(path: Path) -> dict[str, Any] | None:
    try:
        return load_strict_object_bytes(path.read_bytes())
    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        return None


def validate_journal_chain(events: list[dict[str, Any]]) -> str | None:
    prev_seq: int | None = None
    for ev in events:
        seq = ev.get("seq")
        if type(seq) is not int or seq < 1:
            return "journal_chain"
        if prev_seq is not None and seq != prev_seq + 1:
            return "journal_chain"
        prev = ev.get("prevSeq")
        if seq == 1:
            if prev not in (None, 0):
                return "journal_chain"
        elif prev != seq - 1:
            return "journal_chain"
        digest = ev.get("digest")
        if digest is not None:
            expected = event_canonical_digest(ev)
            if digest != expected:
                return "journal_digest"
        prev_seq = seq
    return None


def load_journal_events(queue_dir: Path) -> tuple[list[dict[str, Any]], str | None]:
    events_dir = queue_dir / "events"
    files = list_event_files(events_dir)
    events: list[dict[str, Any]] = []
    for path in files:
        if path.is_symlink():
            return [], "journal_path"
        ev = load_event(path)
        if ev is None or type(ev.get("seq")) is not int:
            return [], "journal_parse"
        events.append(ev)
    events.sort(key=lambda e: int(e.get("seq") or 0))
    err = validate_journal_chain(events)
    if err:
        return events, err
    return events, None


def find_event_by_request_id(
    queue_dir: Path, request_id: str
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    events_dir = queue_dir / "events"
    for path in list_event_files(events_dir):
        ev = load_event(path)
        if ev and ev.get("requestId") == request_id:
            resp = None
            result = ev.get("result")
            if isinstance(result, dict):
                resp = result.get("response")
            return ev, resp if isinstance(resp, dict) else None
    return None, None


def request_digest(op: str, payload: dict[str, Any], extra: dict[str, Any] | None = None) -> str:
    body: dict[str, Any] = {"op": op, "payload": payload}
    if extra:
        body.update(extra)
    text = json.dumps(body, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def replay_from_journal(
    *,
    queue_dir: Path,
    request_id: str,
    digest: str,
) -> dict[str, Any] | None:
    ev, stored = find_event_by_request_id(queue_dir, request_id)
    if ev is None:
        return None
    expected = ev.get("requestDigest")
    if isinstance(expected, str) and expected != digest:
        return None
    if stored is None:
        return None
    replay = json.loads(json.dumps(stored, ensure_ascii=False))
    data = replay.get("data")
    if not isinstance(data, dict):
        data = {}
        replay["data"] = data
    data["replay"] = True
    return replay


def parse_frontmatter(text: str) -> tuple[dict[str, str], str, bool]:
    m = _FRONTMATTER_RE.match(text)
    if not m:
        return {}, text, False
    fm: dict[str, str] = {}
    for line in m.group(1).splitlines():
        if not line.strip():
            continue
        kv = re.match(r"^([\w-]+):\s*(.*)$", line)
        if kv:
            fm[kv.group(1)] = kv.group(2).strip()
    closed = text.count("---") >= 2 and len(m.group(0)) < len(text)
    body = text[m.end() :]
    if not body.startswith("\n"):
        body = "\n" + body if body else "\n"
    return fm, body, closed


def yaml_ambiguous(text: str) -> bool:
    if not text.startswith("---"):
        return True
    parts = text.split("---", 2)
    if len(parts) < 3:
        return True
    front = parts[1]
    status_lines = sum(1 for line in front.splitlines() if line.strip().startswith("status:"))
    return status_lines != 1


def stand_task_projection_broken(text: str) -> bool:
    if yaml_ambiguous(text):
        return True
    fm, _, _ = parse_frontmatter(text)
    if fm.get("status") != "in-progress":
        return False
    if fm.get("type") == "task" and "# Stand task journal" not in text:
        return True
    return False


def format_frontmatter(fm: dict[str, str], key_order: list[str] | None = None) -> str:
    keys = list(key_order or fm.keys())
    for key in fm:
        if key not in keys:
            keys.append(key)
    lines = ["---"] + [f"{key}: {fm[key]}" for key in keys] + ["---\n"]
    return "\n".join(lines)


def patch_markdown_status(
    rel_path: Path,
    *,
    status: str,
    touch_updated: bool = True,
) -> None:
    text = rel_path.read_text(encoding="utf-8")
    fm, body, _closed = parse_frontmatter(text)
    key_order = list(fm.keys())
    fm["status"] = status
    if touch_updated:
        _bump_updated(fm, key_order)
    rel_path.write_text(format_frontmatter(fm, key_order) + body, encoding="utf-8")


def find_planned_task_in_epic(epic_dir: Path) -> tuple[str, Path, Path] | None:
    from .lifecycle import find_planned_task_ordered

    return find_planned_task_ordered(epic_dir)


def task_root_for_number(epic_dir: Path, task_num: str) -> Path | None:
    for child in epic_dir.iterdir():
        if child.is_dir() and child.name.startswith(f"{task_num}-"):
            roots = list(child.glob("0000-*.md"))
            if len(roots) == 1:
                return roots[0]
    return None


def step_path_for_task(epic_dir: Path, task_num: str, step: str) -> Path | None:
    for child in epic_dir.iterdir():
        if not child.is_dir() or not child.name.startswith(f"{task_num}-"):
            continue
        if step == "0100":
            for name in ("0100-tests.md", f"{step}-tests.md"):
                candidate = child / name
                if candidate.is_file():
                    return candidate
            continue
        exact = child / f"{step}.md"
        if exact.is_file():
            return exact
        prefixed = sorted(child.glob(f"{step}-*.md"))
        for candidate in prefixed:
            if candidate.is_file():
                return candidate
    return None


def has_journal_task_start(events: list[dict[str, Any]], task_num: str) -> bool:
    for ev in events:
        kind = ev.get("kind")
        scope = ev.get("scope") or {}
        if kind in ("next", "task-start") and scope.get("task") == task_num:
            return True
    return False


def projection_without_journal(epic_dir: Path, events: list[dict[str, Any]]) -> bool:
    for child in epic_dir.iterdir():
        if not child.is_dir() or not _TASK_DIR_RE.match(child.name):
            continue
        roots = list(child.glob("0000-*.md"))
        if len(roots) != 1:
            continue
        text = roots[0].read_text(encoding="utf-8")
        fm, _, _ = parse_frontmatter(text)
        task_num = child.name[:4]
        if fm.get("status") == "in-progress" and not has_journal_task_start(events, task_num):
            return True
    return False


def queue_blocked_ambiguous(
    root: Path,
    epic_dir: Path,
    queue_dir: Path,
) -> bool:
    events, err = load_journal_events(queue_dir)
    if err:
        return True
    if projection_without_journal(epic_dir, events):
        return True
    for child in epic_dir.iterdir():
        if not child.is_dir() or not _TASK_DIR_RE.match(child.name):
            continue
        roots = list(child.glob("0000-*.md"))
        if len(roots) != 1:
            continue
        text = roots[0].read_text(encoding="utf-8")
        if stand_task_projection_broken(text):
            return True
    return False


def _bump_updated(fm: dict[str, str], key_order: list[str]) -> None:
    current = fm.get("updated", "")
    try:
        base = date.fromisoformat(current) if current else date.today()
    except ValueError:
        base = date.today()
    candidate = (base + timedelta(days=1)).isoformat()
    if candidate == current:
        candidate = (base + timedelta(days=2)).isoformat()
    fm["updated"] = candidate
    if "updated" not in key_order:
        key_order.append("updated")


def _default_stand_task_body() -> str:
    return (
        "\n# Stand task journal\n\n"
        "| Готово | Критерий |\n"
        "|---|---|\n"
        "| [ ] | AC-stand — критерий фикстуры |\n\n"
        "- [ ] [0100. Tests](./0100-tests.md)\n"
    )


def build_stand_task_in_progress_body(current: str) -> str:
    fm, body, _ = parse_frontmatter(current)
    key_order = list(fm.keys())
    fm["status"] = "in-progress"
    _bump_updated(fm, key_order)
    if "# Stand task journal" not in body:
        step_lines = [line for line in body.splitlines() if line.strip().startswith("- [")]
        body = _default_stand_task_body()
        if step_lines:
            body = body.rstrip() + "\n" + "\n".join(step_lines) + "\n"
    return format_frontmatter(fm, key_order) + body


def apply_event_projection(
    root: Path,
    epic_dir: Path,
    event: dict[str, Any],
) -> list[Path]:
    changed: list[Path] = []
    kind = event.get("kind")
    scope = event.get("scope") or {}
    task_num = scope.get("task")
    step_id = scope.get("step")
    if not isinstance(task_num, str):
        return changed

    if kind in ("next", "task-start"):
        task_root = task_root_for_number(epic_dir, task_num)
        if task_root is None:
            return changed
        text = task_root.read_text(encoding="utf-8")
        if yaml_ambiguous(text):
            return changed
        new_text = build_stand_task_in_progress_body(text)
        if new_text != text:
            task_root.write_text(new_text, encoding="utf-8")
            changed.append(task_root)

    elif kind == "step-start":
        step_path = step_path_for_task(epic_dir, task_num, str(step_id or "0100"))
        if step_path and step_path.is_file():
            patch_markdown_status(step_path, status="in-progress")
            changed.append(step_path)

    elif kind == "step-complete":
        result = event.get("result") or {}
        if result.get("status") == "accepted" and result.get("evidence"):
            task_root = task_root_for_number(epic_dir, task_num)
            if task_root:
                text = task_root.read_text(encoding="utf-8")
                fm, body, _ = parse_frontmatter(text)
                key_order = list(fm.keys())
                fm["status"] = "in-progress"
                step_key = str(step_id or "0100")
                step_line = re.compile(
                    rf"^(\s*-\s*)\[[ xX]\](\s+\[{re.escape(step_key)}\..*?\)\s*)$",
                    re.MULTILINE,
                )
                body = step_line.sub(lambda m: f"{m.group(1)}[x]{m.group(2)}", body)
                task_root.write_text(format_frontmatter(fm, key_order) + body, encoding="utf-8")
                changed.append(task_root)
            step_path = step_path_for_task(epic_dir, task_num, str(step_id or "0100"))
            if step_path:
                patch_markdown_status(step_path, status="done", touch_updated=True)
                changed.append(step_path)

    elif kind == "approve":
        task_root = task_root_for_number(epic_dir, task_num)
        if task_root:
            patch_markdown_status(task_root, status="planned", touch_updated=True)
            changed.append(task_root)

    elif kind == "config-snapshot":
        result = event.get("result") or {}
        snap_rel = result.get("snapshotPath")
        if isinstance(snap_rel, str):
            resolved = resolve_inside_root(root, snap_rel)
            if resolved and resolved.is_file():
                snap_doc = load_strict_object_bytes(resolved.read_bytes())
                payload = snap_doc.get("snapshot") if isinstance(snap_doc.get("snapshot"), dict) else snap_doc
                launch_cfg = resolved.parent / "config.json"
                launch_cfg.parent.mkdir(parents=True, exist_ok=True)
                launch_cfg.write_text(
                    json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
                    encoding="utf-8",
                )
                changed.extend([resolved, launch_cfg])

    return changed


def projections_synced(
    root: Path,
    epic_dir: Path,
    events: list[dict[str, Any]],
) -> bool:
    for ev in events:
        kind = ev.get("kind")
        scope = ev.get("scope") or {}
        task_num = scope.get("task")
        if kind in ("next", "task-start") and isinstance(task_num, str):
            task_root = task_root_for_number(epic_dir, task_num)
            if task_root is None:
                return False
            fm, _, closed = parse_frontmatter(task_root.read_text(encoding="utf-8"))
            if not closed or yaml_ambiguous(task_root.read_text(encoding="utf-8")):
                return False
            if fm.get("status") != "in-progress":
                return False
        if kind == "step-start" and isinstance(task_num, str):
            step_path = step_path_for_task(epic_dir, task_num, str(scope.get("step") or "0100"))
            if step_path is None:
                continue
            fm, _, _ = parse_frontmatter(step_path.read_text(encoding="utf-8"))
            if fm.get("status") != "in-progress":
                return False
        if kind == "step-complete" and isinstance(task_num, str):
            step_path = step_path_for_task(epic_dir, task_num, str(scope.get("step") or "0100"))
            result = ev.get("result") or {}
            if result.get("status") == "accepted":
                if step_path:
                    fm, _, _ = parse_frontmatter(step_path.read_text(encoding="utf-8"))
                    if fm.get("status") != "done":
                        return False
    return True


def publish_event(
    queue_dir: Path,
    *,
    event: dict[str, Any],
    response: dict[str, Any],
) -> Path:
    events_dir = queue_dir / "events"
    events_dir.mkdir(parents=True, exist_ok=True)
    rid = str(event["requestId"])
    if not os.access(events_dir, os.W_OK):
        orphan = events_dir / f".tmp-{rid}.json"
        if orphan.is_file():
            import stat

            mode = events_dir.stat().st_mode
            try:
                events_dir.chmod(stat.S_IRWXU)
                orphan.unlink()
            finally:
                events_dir.chmod(mode)
        raise OSError("events_not_writable")
    result = event.setdefault("result", {})
    if isinstance(result, dict):
        result["response"] = json.loads(json.dumps(response, ensure_ascii=False))
    digest = event_canonical_digest(event)
    event["digest"] = digest
    seq = int(event["seq"])
    filename = f"{seq:04d}-{rid}.json"
    path = events_dir / filename
    text = json.dumps(event, ensure_ascii=False, sort_keys=True) + "\n"
    try:
        _atomic_write(path, text)
    except OSError:
        orphan = events_dir / f".tmp-{rid}.json"
        if orphan.is_file():
            orphan.unlink()
        raise
    orphan = events_dir / f".tmp-{rid}.json"
    if orphan.is_file():
        orphan.unlink()
    return path


def next_assignment_id(state: dict[str, Any], *, offset: int = 1) -> str:
    registers = int(state.get("registers") or 0)
    return f"A{registers + offset}"


def counter_intent_path(queue_dir: Path) -> Path:
    return queue_dir / "counter-intent.json"


def read_counter_intent(queue_dir: Path) -> dict[str, Any] | None:
    path = counter_intent_path(queue_dir)
    if not path.is_file():
        return None
    try:
        data = load_strict_object_bytes(path.read_bytes())
    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        return {"schema": 1, "broken": True}
    return data


def write_counter_intent(queue_dir: Path, body: dict[str, Any]) -> None:
    text = json.dumps(body, ensure_ascii=False, sort_keys=True) + "\n"
    _atomic_write(counter_intent_path(queue_dir), text)


def clear_counter_intent(queue_dir: Path) -> None:
    path = counter_intent_path(queue_dir)
    if path.is_file():
        path.unlink()


def allocate_task_number(epic_dir: Path) -> str:
    max_num = 1
    for child in epic_dir.iterdir():
        if child.is_dir() and _TASK_DIR_RE.match(child.name):
            try:
                max_num = max(max_num, int(child.name[:4]))
            except ValueError:
                continue
    return f"{max_num + 1:04d}"


def restore_snapshot_from_event(root: Path, event: dict[str, Any]) -> str | None:
    result = event.get("result") or {}
    snap_rel = result.get("snapshotPath")
    digest = result.get("digest")
    if not isinstance(snap_rel, str):
        return None
    resolved = resolve_inside_root(root, snap_rel)
    if resolved is None or not resolved.is_file():
        return None
    try:
        data = load_strict_object_bytes(resolved.read_bytes())
    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        return digest if isinstance(digest, str) else None
    if isinstance(data.get("snapshot"), dict):
        snap = data["snapshot"]
    else:
        snap = data
    cfg_path = resolved.parent / "config.json"
    cfg_path.parent.mkdir(parents=True, exist_ok=True)
    cfg_path.write_text(
        json.dumps(snap, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    if isinstance(digest, str):
        return digest
    return digest_for_config(snap)


def accept_pending_summary(root: Path, queue_dir: Path, rel: str) -> bool:
    resolved = resolve_inside_root(root, rel)
    if resolved is None or not resolved.is_file():
        return False
    state = load_state(queue_dir)
    if state.get("summaryRegistered"):
        return False
    state["summaryRegistered"] = True
    state["registers"] = int(state.get("registers") or 0) + 1
    save_state(queue_dir, state)
    return True


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def event_projection_satisfied(epic_dir: Path, event: dict[str, Any]) -> bool:
    kind = event.get("kind")
    scope = event.get("scope") or {}
    task_num = scope.get("task")
    if kind in ("next", "task-start") and isinstance(task_num, str):
        task_root = task_root_for_number(epic_dir, task_num)
        if task_root is None:
            return False
        text = task_root.read_text(encoding="utf-8")
        if stand_task_projection_broken(text):
            return False
        fm, _, closed = parse_frontmatter(text)
        return closed and fm.get("status") == "in-progress"
    if kind == "step-start" and isinstance(task_num, str):
        step_path = step_path_for_task(epic_dir, task_num, str(scope.get("step") or "0100"))
        if step_path is None:
            return True
        fm, _, _ = parse_frontmatter(step_path.read_text(encoding="utf-8"))
        return fm.get("status") == "in-progress"
    if kind == "step-complete" and isinstance(task_num, str):
        step_path = step_path_for_task(epic_dir, task_num, str(scope.get("step") or "0100"))
        result = event.get("result") or {}
        if result.get("status") != "accepted":
            return True
        step_key = str(scope.get("step") or step_id or "0100")
        task_root = task_root_for_number(epic_dir, task_num)
        body = task_root.read_text(encoding="utf-8") if task_root else ""
        if task_root and "- [x]" in body and step_key in body:
            return True
        if step_path:
            fm, _, _ = parse_frontmatter(step_path.read_text(encoding="utf-8"))
            if fm.get("status") != "done":
                return False
        if task_root is None:
            return True
        if "- [x]" not in body:
            return False
        return step_key in body
    return True
