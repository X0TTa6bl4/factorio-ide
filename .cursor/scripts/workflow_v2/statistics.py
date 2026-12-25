"""WF-09: статистика по журналу событий, JSON и Markdown без изменения очереди."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .envelope import response_envelope
from .journal import load_journal_events, queue_dir_for_epic, resolve_epic_dir
from .paths import resolve_inside_root

NO_DATA = "нет данных"

CATEGORY_PRIORITY = {
    "idle": 0,
    "execution": 1,
    "review": 2,
    "test_run": 3,
    "user_wait": 4,
}

INTERVAL_CATEGORIES = frozenset(CATEGORY_PRIORITY)

COUNTER_NAMES = frozenset(
    {
        "launch",
        "review",
        "missed",
        "regression",
        "executor_switch",
        "conflict",
        "return_tests",
        "technical_resync",
        "content_return",
        "reserve_pass",
    }
)

STATS_ACTORS = frozenset({"owner", "senior", "orchestrator"})


def is_contract_red_reason(reason: str) -> bool:
    blob = (reason or "").lower()
    if "importerror" in blob or "no module named" in blob:
        return False
    return bool(blob.strip())


def classify_red_outcome(exc: BaseException) -> str:
    return "contract" if is_contract_red_reason(str(exc)) else "infra"


def _parse_ts(value: str) -> datetime:
    if value.endswith("Z"):
        value = value[:-1] + "+00:00"
    return datetime.fromisoformat(value).astimezone(timezone.utc)


def _ms_between(start: datetime, end: datetime) -> int:
    return max(0, int((end - start).total_seconds() * 1000))


def dedupe_events(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for item in events:
        if not isinstance(item, dict):
            continue
        eid = item.get("eventId")
        if not isinstance(eid, str) or not eid:
            continue
        if eid in seen:
            continue
        seen.add(eid)
        out.append(dict(item))
    return out


def _event_in_scope(ev: dict[str, Any], scope: dict[str, Any]) -> bool:
    level = scope.get("level", "epic")
    if level == "epic":
        return True
    if level == "launch":
        return ev.get("launch") == scope.get("launch")
    if level == "task":
        return ev.get("task") == scope.get("task")
    if level == "workflow":
        return ev.get("workflow") == scope.get("workflow")
    return True


def _segmentize(
    intervals: list[tuple[datetime, datetime, str, bool]],
    *,
    window_start: datetime | None,
    window_end: datetime | None,
) -> tuple[dict[str, int], list[dict[str, Any]]]:
    """Разбить шкалу на сегменты с учётом приоритетов категорий."""
    if not intervals:
        return {cat: 0 for cat in INTERVAL_CATEGORIES}, []

    points: set[datetime] = set()
    for start, end, _cat, _rep in intervals:
        points.add(start)
        points.add(end)
    ordered = sorted(points)
    if len(ordered) < 2:
        return {cat: 0 for cat in INTERVAL_CATEGORIES}, []

    totals = {cat: 0 for cat in INTERVAL_CATEGORIES}
    for idx in range(len(ordered) - 1):
        seg_start = ordered[idx]
        seg_end = ordered[idx + 1]
        if window_start and seg_start < window_start:
            seg_start = window_start
        if window_end and seg_end > window_end:
            seg_end = window_end
        if seg_end <= seg_start:
            continue
        winner: str | None = None
        win_pri = -1
        for start, end, cat, _rep in intervals:
            if start <= seg_start and end >= seg_end:
                pri = CATEGORY_PRIORITY.get(cat, -1)
                if pri > win_pri:
                    win_pri = pri
                    winner = cat
        if winner:
            totals[winner] += _ms_between(seg_start, seg_end)

    return totals, []


def _collect_intervals(
    events: list[dict[str, Any]], scope: dict[str, Any]
) -> tuple[list[tuple[datetime, datetime, str, bool]], list[dict[str, Any]]]:
    closed: list[tuple[datetime, datetime, str, bool]] = []
    unknown: list[dict[str, Any]] = []
    for ev in events:
        if ev.get("kind") != "interval":
            continue
        if not _event_in_scope(ev, scope):
            continue
        cat = ev.get("category")
        if cat not in INTERVAL_CATEGORIES:
            continue
        start_raw = ev.get("start")
        if not isinstance(start_raw, str):
            continue
        start = _parse_ts(start_raw)
        end_raw = ev.get("end")
        repeat = bool(ev.get("repeat"))
        if end_raw is None:
            unknown.append(
                {
                    "eventId": ev.get("eventId"),
                    "category": cat,
                    "start": start_raw,
                    "durationMs": None,
                    "unknown": True,
                }
            )
            continue
        if not isinstance(end_raw, str):
            continue
        end = _parse_ts(end_raw)
        if end <= start:
            continue
        closed.append((start, end, str(cat), repeat))
    return closed, unknown


def _count_repeats(events: list[dict[str, Any]], scope: dict[str, Any]) -> int:
    n = 0
    for ev in events:
        if ev.get("kind") != "interval":
            continue
        if ev.get("category") != "test_run":
            continue
        if not ev.get("repeat"):
            continue
        if _event_in_scope(ev, scope):
            n += 1
    return n


def _counter_totals(events: list[dict[str, Any]], scope: dict[str, Any], *, raw: bool = False) -> dict[str, int]:
    totals = {name: 0 for name in COUNTER_NAMES}
    for ev in events:
        if not _event_in_scope(ev, scope):
            continue
        kind = ev.get("kind")
        name = ev.get("counter") if kind == "counter" else {"review": "review", "return": "content_return",
                                                            "new-launch": "launch"}.get(kind)
        if name not in COUNTER_NAMES:
            continue
        if name == "executor_switch" and not raw and not ev.get("confirmed", True):
            continue
        totals[str(name)] += 1
    return totals


def _metric_field(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return int(value)
    return None


def _merge_metrics(events: list[dict[str, Any]], scope: dict[str, Any]) -> dict[str, Any]:
    words: list[int] = []
    tin_present = False
    tout_present = False
    tin_unknown = False
    tout_unknown = False
    tin_sum = 0
    tout_sum = 0
    for ev in events:
        if ev.get("kind") != "metric":
            continue
        if not _event_in_scope(ev, scope):
            continue
        w = _metric_field(ev.get("assignmentWords"))
        if w is not None:
            words.append(w)
        if "tokensIn" in ev:
            tin_present = True
            v = ev.get("tokensIn")
            if v is None:
                tin_unknown = True
            else:
                tin_sum += int(v)
        if "tokensOut" in ev:
            tout_present = True
            v = ev.get("tokensOut")
            if v is None:
                tout_unknown = True
            else:
                tout_sum += int(v)
    result: dict[str, Any] = {
        "assignmentWords": sum(words) if words else None,
        "tokensIn": None,
        "tokensOut": None,
    }
    if tin_present and not tin_unknown:
        result["tokensIn"] = tin_sum
    if tout_present and not tout_unknown:
        result["tokensOut"] = tout_sum
    return result


def _coverage_summary(events: list[dict[str, Any]], scope: dict[str, Any], seq: int | None) -> dict[str, Any]:
    methods: set[str] = set()
    variants: set[str] = set()
    runs = 0
    attempts: list[int] = []
    for ev in events:
        if ev.get("kind") != "test_exec":
            continue
        if seq is not None and ev.get("seq") is not None and int(ev.get("seq")) > seq:
            continue
        if not _event_in_scope(ev, scope):
            continue
        method = ev.get("method")
        variant = ev.get("variant")
        if isinstance(method, str):
            methods.add(method)
        if isinstance(variant, str):
            variants.add(variant)
        runs += 1
        att = ev.get("attempt")
        if isinstance(att, int):
            attempts.append(att)
    return {
        "methods": sorted(methods),
        "methodCount": len(methods),
        "variants": sorted(variants),
        "variantCount": len(variants),
        "executions": runs,
        "attempts": sorted(set(attempts)),
        "seq": seq,
    }


def summarize_events(
    events: list[dict[str, Any]],
    *,
    scope: dict[str, Any],
    seq: int | None = None,
    window: dict[str, str] | None = None,
    raw: bool = False,
) -> dict[str, Any]:
    """Сводка по списку событий без побочных эффектов."""
    unique = list(events) if raw else dedupe_events(events)
    w_start = _parse_ts(window["start"]) if window and window.get("start") else None
    w_end = _parse_ts(window["end"]) if window and window.get("end") else None

    closed, unknown_intervals = _collect_intervals(unique, scope)
    if raw:
        totals_ms = {cat: 0 for cat in INTERVAL_CATEGORIES}
        for start, end, cat, _rep in closed:
            if w_start and end <= w_start:
                continue
            if w_end and start >= w_end:
                continue
            clip_start = max(start, w_start) if w_start else start
            clip_end = min(end, w_end) if w_end else end
            if clip_end > clip_start:
                totals_ms[cat] += _ms_between(clip_start, clip_end)
    else:
        totals_ms, _extra = _segmentize(closed, window_start=w_start, window_end=w_end)
    duration_ms = {cat: totals_ms.get(cat, 0) for cat in sorted(INTERVAL_CATEGORIES)}
    total_ms = sum(duration_ms.values())
    if w_start and w_end:
        total_ms = _ms_between(w_start, w_end)

    workflow = scope.get("workflow")
    launch = scope.get("launch")
    if not workflow:
        for ev in unique:
            if _event_in_scope(ev, scope) and ev.get("workflow"):
                workflow = ev.get("workflow")
                break
    counters = _counter_totals(unique, scope, raw=raw)
    metrics = _merge_metrics(unique, scope)
    coverage = _coverage_summary(unique, scope, seq)

    launches = {ev.get("launch") for ev in unique if ev.get("launch")}
    reviews_registered = counters.get("review", 0)

    factual_reviews = (
        counters.get("review", 0)
        + counters.get("content_return", 0)
        + counters.get("reserve_pass", 0)
        + counters.get("technical_resync", 0)
    )
    if counters.get("technical_resync", 0) > 0:
        factual_reviews = max(0, factual_reviews - counters.get("technical_resync", 0) + 1)

    summary = {
        "schema": 1,
        "scope": dict(scope),
        "seq": seq,
        "workflow": workflow,
        "launch": launch,
        "durationsMs": duration_ms,
        "durationsMinutes": {k: v // 60_000 for k, v in duration_ms.items()},
        "totalMs": total_ms,
        "totalMinutes": total_ms // 60_000,
        "unknownIntervals": unknown_intervals,
        "testRunRepeats": _count_repeats(unique, scope),
        "launches": len(launches) if scope.get("level") == "epic" else 1,
        "reviews": reviews_registered,
        "factualReviews": factual_reviews,
        "counters": counters,
        "metrics": metrics,
        "coverage": coverage,
        "eventCount": len(unique),
    }
    return summary


def render_markdown(summary: dict[str, Any]) -> str:
    """Текстовое представление той же сводки."""
    lines: list[str] = ["# Статистика workflow", ""]
    scope = summary.get("scope") or {}
    lines.append(f"- Уровень: {scope.get('level', 'epic')}")
    if scope.get("launch"):
        lines.append(f"- Запуск: {scope['launch']}")
    if scope.get("task"):
        lines.append(f"- Задача: {scope['task']}")
    if scope.get("workflow"):
        lines.append(f"- Режим: {scope['workflow']}")
    if summary.get("seq") is not None:
        lines.append(f"- seq: {summary['seq']}")
    lines.append("")

    mins = summary.get("durationsMinutes") or {}
    lines.append("## Интервалы (мин)")
    for cat in ("execution", "review", "user_wait", "test_run", "idle"):
        lines.append(f"- {cat}: {mins.get(cat, 0)}")
    lines.append(f"- всего: {summary.get('totalMinutes', 0)}")
    repeats = summary.get("testRunRepeats", 0)
    if repeats:
        lines.append(f"- повторы прогонов: {repeats}")
    unknown = summary.get("unknownIntervals") or []
    if unknown:
        lines.append(f"- неизвестные интервалы: {len(unknown)}")
    lines.append("")

    metrics = summary.get("metrics") or {}
    lines.append("## Метрики")
    words = metrics.get("assignmentWords")
    lines.append(f"- объём поручения (слова): {words if words is not None else NO_DATA}")
    for key, label in (("tokensIn", "входные токены"), ("tokensOut", "выходные токены")):
        val = metrics.get(key)
        if val is None:
            lines.append(f"- {label}: {NO_DATA}")
        else:
            lines.append(f"- {label}: {val}")
    lines.append("")

    cov = summary.get("coverage") or {}
    if cov.get("methodCount"):
        lines.append("## Покрытие тестов")
        lines.append(f"- методы: {cov.get('methodCount')}")
        lines.append(f"- варианты: {cov.get('variantCount')}")
        lines.append(f"- исполнения: {cov.get('executions')}")
        lines.append(f"- попытки: {', '.join(str(a) for a in cov.get('attempts') or [])}")
    lines.append("")
    return "\n".join(lines)


def token_display(value: Any) -> str:
    if value is None:
        return NO_DATA
    return str(int(value))


def summaries_match_json_markdown(summary: dict[str, Any], markdown: str) -> bool:
    metrics = summary.get("metrics") or {}
    for key, label in (("tokensIn", "входные токены"), ("tokensOut", "выходные токены")):
        expected = token_display(metrics.get(key))
        if f"- {label}: {expected}" not in markdown:
            return False
    words = metrics.get("assignmentWords")
    word_text = str(words) if words is not None else NO_DATA
    if f"- объём поручения (слова): {word_text}" not in markdown:
        return False
    return True


def prove_stats_red(*, fixture_root: str) -> dict[str, Any]:
    """Контрактный RED: дубликат события удваивает длительность."""
    root = Path(fixture_root)
    sample = root / ".cursor" / "stats-fixture" / "duplicate-interval.json"
    if sample.is_file():
        try:
            payload = json.loads(sample.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return {"status": "ERROR", "detail": classify_red_outcome(exc)}
        events = payload.get("events", [])
    else:
        events = [
            {
                "eventId": "dup-1",
                "kind": "interval",
                "category": "execution",
                "start": "2026-12-24T09:00:00Z",
                "end": "2026-12-24T09:10:00Z",
                "launch": "L1",
                "task": "T1",
                "workflow": "STANDARD",
            },
            {
                "eventId": "dup-1",
                "kind": "interval",
                "category": "execution",
                "start": "2026-12-24T09:00:00Z",
                "end": "2026-12-24T09:10:00Z",
                "launch": "L1",
                "task": "T1",
                "workflow": "STANDARD",
            },
        ]
    scope = {"level": "launch", "launch": "L1"}
    naive = summarize_events(events, scope=scope, raw=True)
    deduped = summarize_events(events, scope=scope)
    ten_min = 10 * 60_000
    if naive.get("durationsMs", {}).get("execution", 0) <= ten_min:
        return {
            "status": "FAILED",
            "reason": "false_red",
            "profile": "TESTS",
            "executionMs": naive.get("durationsMs", {}).get("execution"),
        }
    if deduped.get("durationsMs", {}).get("execution") != ten_min:
        return {
            "status": "FAILED",
            "reason": "not_sensitive",
            "profile": "TESTS",
        }
    return {
        "status": "RED",
        "reason": "duplicate_event_inflates_duration",
        "profile": "TESTS",
        "executionMs": naive.get("durationsMs", {}).get("execution"),
    }


def load_events_file(root: Path, rel: str) -> tuple[list[dict[str, Any]] | None, str | None]:
    resolved = resolve_inside_root(root, rel)
    if resolved is None or not resolved.is_file():
        return None, "events_path"
    try:
        data = json.loads(resolved.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None, "events_parse"
    if isinstance(data, list):
        return data, None
    if isinstance(data, dict) and isinstance(data.get("events"), list):
        return data["events"], None
    return None, "events_shape"


def handle_stats(
    root: Path,
    *,
    actor: str,
    epic_id: str,
    expected_seq: int | None,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor not in STATS_ACTORS:
        return response_envelope(status="DENIED", reason="agent_limit_override_denied", next_ops=[])

    scope = payload.get("scope")
    if not isinstance(scope, dict):
        return response_envelope(status="INVALID", reason="stats_scope", next_ops=["stats"])

    fmt = payload.get("format", "json")
    if fmt not in ("json", "markdown"):
        return response_envelope(status="INVALID", reason="stats_format", next_ops=["stats"])

    if ("eventsPath" in payload or scope.get("epic", epic_id) != epic_id
            or scope.get("level") not in ("epic", "launch", "task", "workflow")):
        return response_envelope(status="INVALID", reason="stats_scope", next_ops=["stats"])
    epic_dir = resolve_epic_dir(root, epic_id)
    if epic_dir is None:
        return response_envelope(status="INVALID", reason="epic_not_found", next_ops=[])
    queue = queue_dir_for_epic(epic_dir)
    if resolve_inside_root(root, str((queue / "events").relative_to(root))) is None:
        return response_envelope(status="INVALID", reason="stats_scope", next_ops=[])
    history, err = load_journal_events(queue)
    if err or any(not e.get("digest") or e["seq"] != i for i, e in enumerate(history, 1)):
        return response_envelope(status="BLOCKED", reason=err or "journal_chain", next_ops=[])
    seq = len(history)
    claimed = payload.get("seq", seq)
    if type(claimed) is not int or claimed != seq or expected_seq not in (None, seq):
        return response_envelope(status="INVALID", reason="stats_seq", next_ops=["stats"])
    events = []
    for event in history:
        result = event.get("result", {})
        assignment = result.get("response", {}).get("data", {})
        row = dict(event)
        row["eventId"] = event.get("eventId") or event.get("requestId") or f"seq:{event['seq']}"
        for key in ("task", "launch", "workflow", "step"):
            value = event.get("scope", {}).get(key) or result.get(key) or assignment.get(key)
            if value is not None:
                row.setdefault(key, value)
        if _event_in_scope(row, scope):
            events.append(row)

    window = payload.get("window")
    if window is not None and not isinstance(window, dict):
        return response_envelope(status="INVALID", reason="stats_window", next_ops=["stats"])

    try:
        summary = summarize_events(events, scope=scope, seq=seq, window=window)
    except (ValueError, TypeError, AttributeError):
        return response_envelope(status="INVALID", reason="stats_window", next_ops=[])
    data: dict[str, Any] = {"summary": summary, "queueModified": False}
    if fmt == "markdown":
        data["markdown"] = render_markdown(summary)
    digest = hashlib.sha256(
        json.dumps(summary, ensure_ascii=False, sort_keys=True).encode("utf-8")
    ).hexdigest()
    data["summaryDigest"] = digest
    return response_envelope(status="OK", reason="stats_ready", action="NONE", seq=seq, data=data, next_ops=[])
