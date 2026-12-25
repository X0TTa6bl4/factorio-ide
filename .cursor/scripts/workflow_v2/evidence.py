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


def verify_terminal_outcomes(
    report: dict[str, Any],
    events: list[dict[str, Any]] | None = None,
) -> list[str]:
    """Только PASS допускает step-complete и submit (WF-07, W16-03)."""
    issues: list[str] = []
    terminal = report.get("terminal")
    if not isinstance(terminal, dict) or terminal.get("outcome") != "PASS" or terminal.get("exitCode") != 0:
        issues.append("terminal_not_pass")
    outcomes = report.get("outcomes")
    keys = report.get("assignedKeys")
    if not isinstance(outcomes, dict) or not outcomes or not isinstance(keys, list):
        issues.append("missing_outcomes")
    else:
        if sorted(normalize_plan_case_key(k) for k in outcomes) != sorted(map(str, keys)):
            issues.append("outcome_keys_mismatch")
        for value in outcomes.values():
            if value != "PASS":
                issues.append(f"non_pass_outcome:{value}")
                break
    for counter in ("fail", "skip", "cancelled", "timeout"):
        if report.get(counter, 0) != 0:
            issues.append(f"counter_{counter}")
            break
    if events is not None:
        ends = [e for e in events if e.get("kind") == "end"]
        if len(ends) != 1 or ends[0].get("outcome") != "PASS":
            issues.append("end_outcome")
        for event in events:
            if event.get("kind") not in ("finish", "end"):
                continue
            if not report.get("runId") or event.get("runId") != report["runId"]:
                issues.append("event_runId")
                break
            if event.get("outcome") != "PASS":
                issues.append(f"event_outcome:{event.get('outcome')}")
                break
            if event.get("kind") == "finish" and not event.get("caseKey"):
                issues.append("missing_case_key")
                break
    return issues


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
        if not isinstance(report.get(field), list) or not all(isinstance(k, str) for k in report[field]):
            return [field]
    assigned = report.get("assignedKeys") or []
    discovered = report.get("discoveredKeys") or []
    finished = report.get("finishedKeys") or []
    if isinstance(assigned, list) and isinstance(discovered, list) and isinstance(finished, list):
        issues.extend(compare_multisets(assigned, discovered, finished))
    if not assigned:
        issues.append("empty_applicable_set")
    issues.extend(verify_terminal_outcomes(report))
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
        return issues + ["missing_events"]
    resolved = resolve_inside_root(root, events_path)
    if resolved is None or not resolved.is_file():
        issues.append("missing_events")
        return issues
    try:
        events = _load_events(resolved)
    except (ValueError, OSError):
        return issues + ["events_parse"]
    if not events or any(not isinstance(event, dict) for event in events):
        return issues + ["events_shape"]
    raw_finish: list[str] = []
    for event in events:
        if event.get("kind") != "finish":
            continue
        key = event.get("caseKey")
        if key:
            raw_finish.append(normalize_plan_case_key(str(key)))
    if len(raw_finish) != len(set(raw_finish)):
        issues.append("finished_duplicates")
    derived_finished = finished_keys_from_events(events)
    finished = report.get("finishedKeys")
    if not isinstance(finished, list) or sorted(map(str, finished)) != sorted(derived_finished):
        issues.append("finished_keys_mismatch")
    issues.extend(verify_terminal_outcomes(report, events))
    return list(dict.fromkeys(issues))


def validate_step_evidence(
    root: Path,
    evidence: dict[str, Any],
    *,
    state: dict[str, Any] | None = None,
    workflow: str | None = None,
) -> list[str]:
    issues: list[str] = []
    if not isinstance(evidence, dict):
        return ["evidence_shape"]
    kind = evidence.get("kind")
    if kind == "manual":
        if workflow != "LIGHT":
            issues.append("manual_not_allowed")
        else:
            linked = "resultsPath" in evidence
            path = evidence.get("resultsPath" if linked else "path")
            target = resolve_inside_root(root, path) if isinstance(path, str) else None
            if not target or not target.is_file():
                return ["manual_confirm"]
            try:
                raw = target.read_bytes()
                record = json.loads(raw)
            except (OSError, ValueError):
                return ["manual_confirm"]
            if (not isinstance(record, dict) or record.get("kind") != "manual"
                    or not record.get("role") or record["role"] != evidence.get("role")
                    or not record.get("observation") or record.get("path") != path
                    or (not linked and record != evidence)):
                return ["manual_confirm"]
            if linked and hashlib.sha256(raw).hexdigest() != evidence.get("digest"):
                issues.append("digest")
        return issues
    for field in ("resultsPath", "digest", "eventsPath", "runId"):
        if not isinstance(evidence.get(field), str) or not evidence[field]:
            issues.append(f"missing_{field}")
    results_rel = evidence.get("resultsPath")
    events_rel = evidence.get("eventsPath")
    digest = evidence.get("digest")
    if isinstance(results_rel, str):
        resolved = resolve_inside_root(root, results_rel)
        if resolved is None or not resolved.is_file():
            issues.append("missing_results")
        elif isinstance(digest, str):
            file_digest = hashlib.sha256(resolved.read_bytes()).hexdigest()
            if file_digest != digest:
                issues.append("digest")
    else:
        resolved = None
    if isinstance(events_rel, str):
        ev_resolved = resolve_inside_root(root, events_rel)
        if ev_resolved is None or not ev_resolved.is_file():
            issues.append("missing_events")
    if resolved and resolved.is_file():
        try:
            report = json.loads(resolved.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError, UnicodeDecodeError):
            issues.append("results_parse")
            report = None
        if not isinstance(report, dict):
            issues.append("results_shape")
        else:
            issues.extend(
                reconcile_submit(
                    root,
                    report,
                    events_path=events_rel if isinstance(events_rel, str) else None,
                )
            )
            run_id = evidence.get("runId")
            if run_id != report.get("runId"):
                issues.append("runId")
            for field in ("selectionId", "revision"):
                if field in evidence and evidence[field] != report.get(field):
                    issues.append(field)
            package = (state or {}).get("activePackage") or {}
            if package.get("assignment"):
                for field in ("assignment", "launch", "revision"):
                    if report.get(field) != package.get(field) or (
                        field in evidence and evidence[field] != package.get(field)
                    ):
                        issues.append(field)
                if report.get("scope") != "step" or report.get("step") != package.get("step"):
                    issues.append("step")
                paths = report.get("proofPaths")
                if not isinstance(paths, dict) or paths.get("events") != events_rel or paths.get("results") != results_rel:
                    issues.append("proof_paths")
            variants_in_plan: set[str] = set()
            assigned = report.get("assignedKeys")
            for key in assigned if isinstance(assigned, list) else []:
                parts = str(key).split("|")
                if len(parts) >= 4:
                    variants_in_plan.add(parts[3])
            if evidence.get("variant") is not None and variants_in_plan:
                if str(evidence.get("variant")) not in variants_in_plan:
                    issues.append("variant")
            log_rel = evidence.get("log")
            if isinstance(log_rel, str) and log_rel.strip():
                log_resolved = resolve_inside_root(root, log_rel)
                if log_resolved is None or not log_resolved.is_file():
                    issues.append("log")
                else:
                    run_id = evidence.get("runId")
                    norm = log_rel.replace("\\", "/")
                    if isinstance(run_id, str) and run_id:
                        stem = run_id.removesuffix("-run")
                        if run_id not in norm and stem not in norm:
                            issues.append("log")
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
    file_digest = hashlib.sha256(raw).hexdigest()
    if file_digest != digest:
        return response_envelope(
            status="BLOCKED",
            reason="repair_evidence",
            data={"field": "digest", "expected": digest, "observed": file_digest},
            next_ops=["submit"],
        )

    events_path = payload.get("eventsPath")
    # В контракте submit достаточно resultPath и digest. Путь из отчёта
    # защищён проверенным выше digest, сами события по-прежнему обязательны.
    paths = report.get("proofPaths")
    if "eventsPath" not in payload and isinstance(paths, dict):
        events_path = paths.get("events")
    if isinstance(paths, dict) and paths.get("events") and events_path != paths["events"]:
        return response_envelope(status="BLOCKED", reason="repair_evidence",
                                 data={"field": "eventsPath"}, next_ops=["submit"])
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
