"""Доказательства WF-07: TDD, сверка результатов, submit."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from .envelope import response_envelope
from .paths import resolve_inside_root

SUBMIT_ACTORS = frozenset({"orchestrator"})
SUBMIT_PAYLOAD_KEYS = frozenset({"resultPath", "digest", "eventsPath"})

_INFRA_RED_MARKERS = (
    "importerror",
    "modulenotfounderror",
    "no module named",
    "unknown_command",
    "request_parse",
)


def case_key(entry: dict[str, Any]) -> str:
    return "|".join(
        [
            str(entry.get("path")),
            str(entry.get("fullName")),
            str(entry.get("id")),
            str(entry.get("variant", "default")),
            str(entry.get("profile")),
            str(entry.get("repeat", 1)),
        ]
    )


def normalize_plan_case_key(key: str) -> str:
    return str(key).replace("\x00", "|")


def is_contract_red_reason(reason: str) -> bool:
    blob = (reason or "").lower()
    return not any(marker in blob for marker in _INFRA_RED_MARKERS)


def classify_red_outcome(exc: BaseException) -> str:
    name = type(exc).__name__.lower()
    text = str(exc).lower()
    if isinstance(exc, (ImportError, ModuleNotFoundError)):
        return "infra"
    if "unknown_command" in text or name == "modulenotfounderror":
        return "infra"
    return "contract" if is_contract_red_reason(text or name) else "infra"


def finished_keys_from_events(events: list[dict[str, Any]]) -> list[str]:
    keys: list[str] = []
    seen: set[str] = set()
    for event in events:
        if event.get("kind") != "finish":
            continue
        key = event.get("caseKey")
        if not key:
            continue
        normalized = normalize_plan_case_key(str(key))
        if normalized in seen:
            continue
        seen.add(normalized)
        keys.append(normalized)
    return sorted(keys)


def compare_multisets(
    assigned: list[str],
    discovered: list[str],
    finished: list[str],
) -> list[str]:
    errors: list[str] = []
    if sorted(assigned) != sorted(discovered):
        errors.append("assigned_vs_discovery")
    if sorted(assigned) != sorted(finished):
        errors.append("assigned_vs_finished")
    if len(assigned) != len(set(assigned)):
        errors.append("assigned_duplicates")
    if len(finished) != len(set(finished)):
        errors.append("finished_duplicates")
    return errors


def detect_evidence_tamper(original: dict[str, Any], tampered: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    for field in ("runId", "command", "digest"):
        if original.get(field) != tampered.get(field):
            issues.append(f"field:{field}")
    if original.get("counters") != tampered.get("counters"):
        issues.append("counters")
    if original.get("terminal") != tampered.get("terminal"):
        issues.append("terminal")
    return issues


def restore_derivable_fields(report: dict[str, Any], events: list[dict[str, Any]]) -> dict[str, Any]:
    restored = json.loads(json.dumps(report))
    restored["finishedKeys"] = finished_keys_from_events(events)
    end = [e for e in events if e.get("kind") == "end"]
    if end:
        restored.setdefault("terminal", {})["outcome"] = end[-1].get("outcome")
    restored.setdefault("counters", {})["finished"] = len(restored["finishedKeys"])
    return restored


def synthesize_results_report(
    *,
    plan: dict[str, Any],
    discovered: list[dict[str, Any]],
    events: list[dict[str, Any]],
    command: str,
    run_id: str,
    attempt: int,
    log_path: str,
) -> dict[str, Any]:
    assigned = sorted(case_key(item) for item in plan.get("cases", []))
    disc = sorted(case_key(item) for item in discovered)
    finished = finished_keys_from_events(events)
    log_bytes = b""
    log_file = Path(log_path)
    if log_file.is_file():
        log_bytes = log_file.read_bytes()
    end = [e for e in events if e.get("kind") == "end"]
    end_outcome = end[-1].get("outcome") if end else None
    outcomes: dict[str, Any] = {}
    for event in events:
        if event.get("kind") != "finish":
            continue
        key = event.get("caseKey")
        if key:
            outcomes[normalize_plan_case_key(str(key))] = event.get("outcome") or "UNKNOWN"
    return {
        "schema": 1,
        "revision": plan.get("revision"),
        "runId": run_id,
        "selectionId": plan.get("selectionId"),
        "profile": plan.get("profile"),
        "command": command,
        "deadlines": {"plan": plan.get("timeout"), "outer": 600},
        "attempt": attempt,
        "assignedKeys": assigned,
        "discoveredKeys": disc,
        "finishedKeys": finished,
        "terminal": {"outcome": end_outcome, "exitCode": 0 if end_outcome == "PASS" else 1},
        "counters": {
            "assigned": len(assigned),
            "discovered": len(disc),
            "finished": len(finished),
        },
        "outcomes": outcomes,
        "digest": hashlib.sha256(log_bytes).hexdigest() if log_bytes else None,
        "proofPaths": {"events": None, "results": None, "log": log_path},
    }


def verify_results_report(report: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    if report.get("schema") != 1:
        issues.append("schema")
    for field in ("assignedKeys", "discoveredKeys", "finishedKeys"):
        if not isinstance(report.get(field), list):
            issues.append(field)
    assigned = report.get("assignedKeys") or []
    discovered = report.get("discoveredKeys") or []
    finished = report.get("finishedKeys") or []
    if isinstance(assigned, list) and isinstance(discovered, list) and isinstance(finished, list):
        issues.extend(compare_multisets(assigned, discovered, finished))
    if not assigned:
        issues.append("empty_applicable_set")
    return issues


def prove_tdd_red(*, fixture_root: str) -> dict[str, Any]:
    """Контрактный RED: свойство нарушено осмысленной проверкой, не инфраструктурой."""
    root = Path(fixture_root)
    property_path = root / ".cursor" / "evidence-tdd" / "property.json"
    if property_path.is_file():
        try:
            baseline = json.loads(property_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return {"status": "ERROR", "reason": "fixture_parse", "detail": classify_red_outcome(exc)}
    else:
        baseline = {"expectedSum": 5, "inputs": [2, 3], "implValue": 6}

    parts = [int(x) for x in baseline.get("inputs", [])]
    expected = int(baseline.get("expectedSum", 0))
    impl_value = int(baseline.get("implValue", expected + 1))
    actual_sum = sum(parts)

    if impl_value == actual_sum == expected:
        return {"status": "FAILED", "reason": "false_green", "profile": "TESTS"}

    test_would_fail = impl_value != expected
    if not test_would_fail:
        return {"status": "FAILED", "reason": "not_sensitive", "profile": "TESTS"}

    return {
        "status": "RED",
        "reason": "expected_property_violation",
        "profile": "TESTS",
        "expected": expected,
        "observed": impl_value,
        "inputs": parts,
    }


def _load_events(path: Path) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            events.append(json.loads(line))
    return events


def reconcile_submit(
    root: Path,
    report: dict[str, Any],
    *,
    events_path: str | None,
) -> list[str]:
    issues = verify_results_report(report)
    if not events_path:
        return issues
    resolved = resolve_inside_root(root, events_path)
    if resolved is None or not resolved.is_file():
        issues.append("missing_events")
        return issues
    events = _load_events(resolved)
    derived_finished = finished_keys_from_events(events)
    if sorted(report.get("finishedKeys") or []) != sorted(derived_finished):
        issues.append("finished_keys_mismatch")
    return issues


def handle_submit(
    root: Path,
    *,
    actor: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor not in SUBMIT_ACTORS:
        return response_envelope(
            status="DENIED",
            reason="submit_denied",
            next_ops=["submit"],
        )

    extra = set(payload) - SUBMIT_PAYLOAD_KEYS
    if extra:
        return response_envelope(status="INVALID", reason="payload_unknown", next_ops=["submit"])

    result_path = payload.get("resultPath")
    if not isinstance(result_path, str) or not result_path:
        return response_envelope(status="INVALID", reason="result_path", next_ops=["submit"])

    resolved = resolve_inside_root(root, result_path)
    if resolved is None or not resolved.is_file():
        return response_envelope(
            status="BLOCKED",
            reason="missing_result",
            data={"path": result_path},
            next_ops=["submit"],
        )

    try:
        raw = resolved.read_bytes()
        report = json.loads(raw.decode("utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return response_envelope(
            status="INVALID",
            reason="result_parse",
            data={"path": result_path},
            next_ops=["submit"],
        )

    if not isinstance(report, dict):
        return response_envelope(status="INVALID", reason="result_shape", next_ops=["submit"])

    digest = payload.get("digest")
    if isinstance(digest, str) and digest:
        file_digest = hashlib.sha256(raw).hexdigest()
        if file_digest != digest:
            return response_envelope(
                status="BLOCKED",
                reason="repair_evidence",
                data={"field": "digest", "expected": digest, "observed": file_digest},
                next_ops=["submit"],
            )

    events_path = payload.get("eventsPath")
    issues = reconcile_submit(
        root,
        report,
        events_path=events_path if isinstance(events_path, str) else None,
    )
    if issues:
        return response_envelope(
            status="BLOCKED",
            reason="repair_evidence",
            data={"issues": issues, "resultPath": result_path},
            next_ops=["submit"],
        )

    return response_envelope(
        status="OK",
        reason="submitted",
        data={"resultPath": result_path, "runId": report.get("runId"), "revision": report.get("revision")},
        next_ops=["register"],
    )