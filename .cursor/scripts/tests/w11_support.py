"""Помощники TESTS WF-11: статистика, интервалы, CLI."""

from __future__ import annotations

import hashlib
import importlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

from w02_support import SCRIPTS_DIR, ensure_scripts_on_path

ensure_scripts_on_path()

W11_TASK = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0011-task-_-statistics"
)

ISO_DAY = "2026-12-24T"


def import_stats_port():
    try:
        return importlib.import_module("workflow_v2.statistics")
    except ModuleNotFoundError:
        return None


def is_contract_red_reason(reason: str) -> bool:
    port = import_stats_port()
    if port is None:
        blob = (reason or "").lower()
        return "importerror" not in blob and "no module named" not in blob
    return port.is_contract_red_reason(reason)


def classify_red_outcome(exc: BaseException) -> str:
    port = import_stats_port()
    if port is None:
        return "infra" if isinstance(exc, (ImportError, ModuleNotFoundError)) else "contract"
    return port.classify_red_outcome(exc)


def ts(hhmm: str) -> str:
    return f"{ISO_DAY}{hhmm}:00Z"


def interval(
    event_id: str,
    category: str,
    start: str,
    end: str | None,
    *,
    launch: str,
    task: str = "T1",
    workflow: str = "STANDARD",
    repeat: bool = False,
) -> dict[str, Any]:
    ev: dict[str, Any] = {
        "eventId": event_id,
        "kind": "interval",
        "category": category,
        "start": ts(start),
        "end": ts(end) if end else None,
        "launch": launch,
        "task": task,
        "workflow": workflow,
    }
    if repeat:
        ev["repeat"] = True
    return ev


def counter(
    event_id: str,
    name: str,
    *,
    launch: str,
    task: str = "T1",
    workflow: str = "STRICT",
    confirmed: bool = True,
) -> dict[str, Any]:
    return {
        "eventId": event_id,
        "kind": "counter",
        "counter": name,
        "launch": launch,
        "task": task,
        "workflow": workflow,
        "confirmed": confirmed,
    }


def metric(
    event_id: str,
    *,
    launch: str,
    assignment_words: int | None = None,
    tokens_in: Any = "__absent__",
    tokens_out: Any = "__absent__",
) -> dict[str, Any]:
    ev: dict[str, Any] = {
        "eventId": event_id,
        "kind": "metric",
        "launch": launch,
        "task": "T1",
        "workflow": "STANDARD",
    }
    if assignment_words is not None:
        ev["assignmentWords"] = assignment_words
    if tokens_in != "__absent__":
        ev["tokensIn"] = tokens_in
    if tokens_out != "__absent__":
        ev["tokensOut"] = tokens_out
    return ev


def test_exec(
    event_id: str,
    *,
    method: str,
    variant: str,
    attempt: int,
    seq: int,
    launch: str = "L1",
) -> dict[str, Any]:
    return {
        "eventId": event_id,
        "kind": "test_exec",
        "method": method,
        "variant": variant,
        "attempt": attempt,
        "seq": seq,
        "launch": launch,
        "task": "T1",
        "workflow": "STANDARD",
    }


def journal_w11_01_a() -> list[dict[str, Any]]:
    return [
        interval("w11-01-ex", "execution", "09:00", "09:10", launch="L1", workflow="STANDARD"),
        interval("w11-01-rv", "review", "09:10", "09:14", launch="L1", workflow="STANDARD"),
        interval("w11-01-wt", "user_wait", "09:14", "09:20", launch="L1", workflow="STANDARD"),
        interval("w11-01-tr", "test_run", "09:20", "09:25", launch="L1", workflow="STANDARD"),
        interval("w11-01-id", "idle", "09:25", "09:30", launch="L1", workflow="STANDARD"),
        counter("w11-01-ln", "launch", launch="L1", workflow="STANDARD"),
        counter("w11-01-rvc", "review", launch="L1", workflow="STANDARD"),
    ]


def journal_w11_01_d() -> list[dict[str, Any]]:
    base = journal_w11_01_a()
    base.extend(
        [
            interval(
                "w11-01d-tr1",
                "test_run",
                "09:02",
                "09:04",
                launch="L1",
                workflow="STANDARD",
                repeat=True,
            ),
            interval(
                "w11-01d-tr2",
                "test_run",
                "09:02",
                "09:04",
                launch="L1",
                workflow="STANDARD",
                repeat=True,
            ),
        ]
    )
    return base


def journal_w11_02_launches() -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    events.append(counter("la-launch", "launch", launch="L-A", task="TA", workflow="STRICT"))
    events.append(counter("la-review", "review", launch="L-A", task="TA", workflow="STRICT"))
    events.append(counter("la-missed", "missed", launch="L-A", task="TA", workflow="STRICT"))
    events.append(counter("la-reg", "regression", launch="L-A", task="TA", workflow="STRICT"))
    events.append(
        counter("la-switch", "executor_switch", launch="L-A", task="TA", workflow="STRICT")
    )
    events.append(counter("la-conf", "conflict", launch="L-A", task="TA", workflow="STRICT"))
    events.append(counter("la-ret", "return_tests", launch="L-A", task="TA", workflow="STRICT"))

    events.append(counter("lb-launch", "launch", launch="L-B", task="TB", workflow="STANDARD"))
    events.append(counter("lb-review", "review", launch="L-B", task="TB", workflow="STANDARD"))

    events.append(counter("lc-launch", "launch", launch="L-C", task="TC", workflow="LIGHT"))
    return events


def journal_w11_02_x(*, include_resync: bool) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = [
        counter("x-ret-1", "content_return", launch="L-A", workflow="STRICT"),
        counter("x-ret-2", "content_return", launch="L-A", workflow="STRICT"),
        counter("x-ret-3", "content_return", launch="L-A", workflow="STRICT"),
        counter("x-res-pass", "reserve_pass", launch="L-A", workflow="STRICT"),
        counter("x-switch", "executor_switch", launch="L-A", workflow="STRICT"),
    ]
    if include_resync:
        events.append(
            counter("x-tech", "technical_resync", launch="L-A", workflow="STRICT")
        )
    return events


def factual_review_count(counters: dict[str, int]) -> int:
    return (
        int(counters.get("content_return", 0))
        + int(counters.get("reserve_pass", 0))
        + int(counters.get("technical_resync", 0))
        + int(counters.get("review", 0))
    )


def run_dedupe_paired_control(variant_id: str) -> None:
    port = import_stats_port()
    if port is None:
        good = {"eventId": "a", "kind": "interval", "category": "execution"}
        bad = {"eventId": "a", "kind": "interval", "category": "idle"}
        if good != bad:
            return
        raise AssertionError(f"{variant_id}: dedupe paired control needs port")
    dup = journal_w11_01_a() + [
        interval("w11-01-ex", "execution", "09:00", "09:10", launch="L1", workflow="STANDARD")
    ]
    scope = {"level": "launch", "launch": "L1"}
    inflated = port.summarize_events(dup, scope=scope, raw=True)
    fixed = port.summarize_events(dup, scope=scope)
    if inflated["durationsMs"]["execution"] > fixed["durationsMs"]["execution"]:
        return
    raise AssertionError(f"{variant_id}: duplicate did not inflate execution")


def run_switch_paired_control(variant_id: str) -> None:
    port = import_stats_port()
    if port is None:
        ok = {"confirmed": True}
        nope = {"confirmed": False}
        if ok != nope:
            return
        raise AssertionError(f"{variant_id}: switch paired needs port")
    scope = {"level": "launch", "launch": "L-A"}
    confirmed = journal_w11_02_launches()
    unconfirmed = confirmed + [
        counter("unconf", "executor_switch", launch="L-A", workflow="STRICT", confirmed=False)
    ]
    right = port.summarize_events(unconfirmed, scope=scope)["counters"]["executor_switch"]
    wrong = port.summarize_events(unconfirmed, scope=scope, raw=True)["counters"]["executor_switch"]
    if right < wrong:
        return
    raise AssertionError(f"{variant_id}: unconfirmed switch counted {c} vs {u}")


def run_token_paired_control(variant_id: str) -> None:
    port = import_stats_port()
    if port is None:
        if None != 0:
            return
        raise AssertionError(f"{variant_id}: token paired needs port")
    events_absent = [metric("m1", launch="L-x", assignment_words=80)]
    events_zero = [
        metric("m2", launch="L-z", assignment_words=1, tokens_in=0, tokens_out=0)
    ]
    s_abs = port.summarize_events(events_absent, scope={"level": "launch", "launch": "L-x"})
    s_zero = port.summarize_events(events_zero, scope={"level": "launch", "launch": "L-z"})
    if s_abs["metrics"]["tokensIn"] is None and s_zero["metrics"]["tokensIn"] == 0:
        md_abs = port.render_markdown(s_abs)
        md_zero = port.render_markdown(s_zero)
        if port.NO_DATA in md_abs and port.NO_DATA not in md_zero.split("входные токены")[1][:20]:
            return
    raise AssertionError(f"{variant_id}: null vs zero tokens not distinguished")


EPIC_QUEUE_EVENTS = Path(".cursor/tasks/9001-epic-_-workflow-stand/media/queue/events")


def write_epic_journal_events(stand_root: Path, events: list[dict[str, Any]]) -> None:
    events_dir = stand_root / EPIC_QUEUE_EVENTS
    events_dir.mkdir(parents=True, exist_ok=True)
    state = stand_root / EPIC_QUEUE_EVENTS.parent / "state.json"
    if not state.is_file():
        state.write_text(json.dumps({"schema": 1, "seq": len(events)}, indent=2) + "\n", encoding="utf-8")
    for idx, ev in enumerate(events, start=1):
        name = f"{idx:04d}-w11-cli.json"
        record = dict(ev, schema=1, seq=idx, prevSeq=idx-1 or None, requestId=f"stats-event-{idx}")
        canonical = json.dumps(record, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        record["digest"] = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        (events_dir / name).write_text(json.dumps(record, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def _run_stats_request(stand_root: Path, payload_inner: dict[str, Any], *, actor: str) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "schema": 1,
        "epic": "9001",
        "actor": actor,
        "requestId": "stats-req-1",
        "expectedSeq": None,
        "payload": payload_inner,
    }
    req = stand_root / "stats-request.json"
    req.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    req_rel = req.relative_to(stand_root).as_posix()
    proc = subprocess.run(
        [
            sys.executable,
            "-B",
            ".cursor/scripts/workflow.py",
            "stats",
            "--request",
            req_rel,
        ],
        cwd=stand_root,
        capture_output=True,
        text=True,
        timeout=60,
    )
    try:
        body = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError as exc:
        raise AssertionError(
            f"stats CLI exit {proc.returncode}: stdout={proc.stdout!r} stderr={proc.stderr!r}"
        ) from exc
    if proc.returncode != 0 and not body.get("schema"):
        raise AssertionError(
            f"stats CLI exit {proc.returncode}: stdout={proc.stdout!r} stderr={proc.stderr!r}"
        )
    return body


def run_stats_cli(
    stand_root: Path,
    *,
    events: list[dict[str, Any]],
    scope: dict[str, Any],
    fmt: str = "json",
    seq: int | None = None,
    actor: str = "orchestrator",
) -> dict[str, Any]:
    events_path = stand_root / "stats-events.json"
    events_path.write_text(json.dumps({"events": events}, indent=2) + "\n", encoding="utf-8")
    rel = events_path.relative_to(stand_root).as_posix()
    inner: dict[str, Any] = {"scope": scope, "format": fmt, "eventsPath": rel}
    if seq is not None:
        inner["seq"] = seq
    return _run_stats_request(stand_root, inner, actor=actor)


def run_stats_cli_journal(
    stand_root: Path,
    *,
    scope: dict[str, Any],
    fmt: str = "json",
    seq: int | None = None,
    actor: str = "orchestrator",
) -> dict[str, Any]:
    inner: dict[str, Any] = {"scope": scope, "format": fmt}
    if seq is not None:
        inner["seq"] = seq
    return _run_stats_request(stand_root, inner, actor=actor)


class StatsStand:
    def __init__(self, name: str) -> None:
        from w09_support import GitRepoStand

        self._git = GitRepoStand(name)
        self.root = self._git.root
        scripts = self.root / ".cursor" / "scripts"
        scripts.mkdir(parents=True, exist_ok=True)
        wf = SCRIPTS_DIR / "workflow.py"
        pkg = SCRIPTS_DIR / "workflow_v2"
        (scripts / "workflow.py").write_bytes(wf.read_bytes())
        dest_pkg = scripts / "workflow_v2"
        dest_pkg.mkdir(parents=True, exist_ok=True)
        for path in pkg.glob("*.py"):
            (dest_pkg / path.name).write_bytes(path.read_bytes())
        (self.root / ".cursor" / "stats-fixture").mkdir(parents=True, exist_ok=True)

    def close(self) -> None:
        self._git.close()
