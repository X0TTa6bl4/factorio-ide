"""Ревью WF-07: пакет, вердикты, происхождение, бюджет."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

from .paths import resolve_inside_root

VERDICTS = frozenset({"PASS", "CHANGES_REQUIRED", "CONTRACT_CONFLICT", "BLOCKED"})
SEVERITIES = frozenset({"BLOCKER", "MAJOR", "MINOR", "SUGGESTION"})
BLOCKING_SEVERITIES = frozenset({"BLOCKER", "MAJOR"})
ORIGINS = frozenset(
    {"INITIAL", "REGRESSION", "NEW_CHANGE", "UNBLOCKED", "MISSED", "CONTRACT_CHANGE"}
)

DEFAULT_LIMITS: dict[str, int] = {
    "primary": 3,
    "fallback": 3,
    "earlySwitch": 2,
    "reviews": 8,
    "sameInfra": 2,
}

PACKAGE_REQUIRED = frozenset(
    {
        "schema",
        "task",
        "phase",
        "launch",
        "revision",
        "previewDigest",
        "previewFiles",
        "criteria",
        "cases",
        "resultsDigest",
        "baseRevision",
    }
)

SUMMARY_REQUIRED = frozenset(
    {
        "schema",
        "task",
        "phase",
        "launch",
        "assignment",
        "executorId",
        "reviewerId",
        "attempt",
        "reviewIndex",
        "revision",
        "base",
        "verdict",
        "filesChecked",
        "criteria",
        "cases",
        "counts",
        "findings",
    }
)

FINDING_REQUIRED = frozenset(
    {
        "id",
        "severity",
        "origin",
        "requirement",
        "location",
        "state",
    }
)

_INFRA_RED_MARKERS = (
    "importerror",
    "modulenotfounderror",
    "no module named",
    "unknown_command",
    "request_parse",
)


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


def validate_review_package(pkg: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    if pkg.get("schema") != 1:
        issues.append("schema")
    for key in PACKAGE_REQUIRED:
        if key not in pkg:
            issues.append(f"missing:{key}")
    preview_files = pkg.get("previewFiles")
    if isinstance(preview_files, list) and len(preview_files) == 0:
        issues.append("empty_preview")
    if not pkg.get("previewDigest"):
        issues.append("missing_preview_digest")
    revision = pkg.get("revision")
    verified = pkg.get("verifiedRevision")
    if verified is not None and revision != verified:
        issues.append("unverified_revision")
    return issues


def admit_review_call(
    pkg: dict[str, Any],
    *,
    called: bool,
) -> dict[str, Any]:
    issues = validate_review_package(pkg)
    if issues:
        return {
            "allowed": False,
            "reason": "repair_evidence",
            "issues": issues,
            "spendReview": False,
        }
    if not called:
        return {"allowed": True, "reason": "ready", "spendReview": False}
    return {"allowed": True, "reason": "review_admitted", "spendReview": True}


def open_blocking_findings(findings: list[dict[str, Any]]) -> list[dict[str, Any]]:
    open_states = {"OPEN", "REOPENED", "ESCALATED"}
    blocking: list[dict[str, Any]] = []
    for item in findings:
        if not isinstance(item, dict):
            continue
        sev = str(item.get("severity", "")).upper()
        state = str(item.get("state", "OPEN")).upper()
        if sev in BLOCKING_SEVERITIES and state in open_states:
            blocking.append(item)
    return blocking


def validate_pass_eligibility(
    summary: dict[str, Any],
    *,
    package: dict[str, Any] | None = None,
) -> list[str]:
    issues: list[str] = []
    if summary.get("verdict") != "PASS":
        issues.append("verdict_not_pass")
    findings = list(summary.get("findings") or [])
    if open_blocking_findings(findings):
        issues.append("open_blockers")
    files_checked = set(summary.get("filesChecked") or [])
    omitted = set(summary.get("omitted") or [])
    if package:
        required = {str(p) for p in package.get("mandatoryFiles") or []}
        missing = required - files_checked - omitted
        if missing:
            issues.append("incomplete_coverage")
        if required and not summary.get("relatedChecksComplete", True):
            issues.append("related_checks_incomplete")
    criteria = set(summary.get("criteria") or [])
    cases = set(summary.get("cases") or [])
    if package:
        exp_crit = set(package.get("criteria") or [])
        exp_cases = set(package.get("cases") or [])
        if exp_crit - criteria:
            issues.append("criteria_gap")
        if exp_cases - cases:
            issues.append("cases_gap")
    return issues


def reject_incomplete_pass(
    summary: dict[str, Any],
    *,
    package: dict[str, Any],
) -> list[str]:
    return validate_pass_eligibility(summary, package=package)


def validate_summary_shape(summary: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    if summary.get("schema") != 1:
        issues.append("schema")
    for key in SUMMARY_REQUIRED:
        if key not in summary:
            issues.append(f"missing:{key}")
    verdict = summary.get("verdict")
    if verdict not in VERDICTS:
        issues.append("verdict")
    for finding in summary.get("findings") or []:
        if not isinstance(finding, dict):
            issues.append("finding_shape")
            continue
        for fk in FINDING_REQUIRED:
            if fk not in finding:
                issues.append(f"finding_missing:{fk}")
        sev = str(finding.get("severity", "")).upper()
        if sev not in SEVERITIES:
            issues.append(f"severity:{finding.get('id')}")
        origin = str(finding.get("origin", "")).upper()
        if origin not in ORIGINS and origin != "INITIAL":
            issues.append(f"origin:{finding.get('id')}")
    return issues


def confirm_missed(
    finding: dict[str, Any],
    *,
    prior_revision: str,
    defect_available: bool,
    id_match_only: bool = False,
) -> bool:
    if str(finding.get("origin", "")).upper() != "MISSED":
        return False
    if id_match_only:
        return False
    if not defect_available:
        return False
    proof = finding.get("missedProof") or {}
    if proof.get("priorRevision") != prior_revision:
        return False
    return bool(proof.get("defectAvailable"))


def derive_verdict_from_findings(
    findings: list[dict[str, Any]],
    *,
    external_blocked: bool = False,
    contract_conflict: bool = False,
) -> str:
    if contract_conflict:
        return "CONTRACT_CONFLICT"
    if external_blocked:
        return "BLOCKED"
    if open_blocking_findings(findings):
        return "CHANGES_REQUIRED"
    return "PASS"


def parse_summary_markdown(text: str) -> dict[str, Any]:
    match = re.search(r"```json\s*(\{.*?\})\s*```", text, re.DOTALL)
    if not match:
        raise ValueError("summary_json_missing")
    return json.loads(match.group(1))


def finding_card_path(finding_id: str) -> str:
    safe = re.sub(r"[^a-zA-Z0-9_-]+", "-", finding_id).strip("-") or "finding"
    return f"findings/cards/{safe}.json"


def rebuild_derivatives(
    summaries: list[dict[str, Any]],
    *,
    media_root: Path | None = None,
) -> dict[str, Any]:
    index_findings: list[dict[str, Any]] = []
    cards: dict[str, dict[str, Any]] = {}
    for summary in summaries:
        for finding in summary.get("findings") or []:
            if not isinstance(finding, dict):
                continue
            fid = str(finding.get("id") or "")
            if not fid:
                continue
            entry = {
                "id": fid,
                "severity": finding.get("severity"),
                "origin": finding.get("origin"),
                "state": finding.get("state"),
                "previousId": finding.get("previousId"),
                "reviewIndex": summary.get("reviewIndex"),
                "revision": summary.get("revision"),
            }
            index_findings.append(entry)
            cards[fid] = dict(finding)
    index = {
        "schema": 1,
        "findings": sorted(index_findings, key=lambda x: x["id"]),
        "sourceSummaries": [
            {
                "reviewIndex": s.get("reviewIndex"),
                "revision": s.get("revision"),
                "verdict": s.get("verdict"),
            }
            for s in summaries
        ],
    }
    if media_root is not None:
        findings_dir = media_root / "findings"
        cards_dir = findings_dir / "cards"
        cards_dir.mkdir(parents=True, exist_ok=True)
        (findings_dir / "index.json").write_text(
            json.dumps(index, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        for fid, card in cards.items():
            path = cards_dir / f"{re.sub(r'[^a-zA-Z0-9_-]+', '-', fid).strip('-') or 'finding'}.json"
            path.write_text(
                json.dumps(card, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
                encoding="utf-8",
            )
    return {"index": index, "cards": cards}


def normalize_infra_signature(error: dict[str, Any]) -> str:
    component = str(error.get("component") or error.get("operation") or "unknown")
    code = str(error.get("code") or error.get("reason") or "infra")
    return f"{component}|{code}"


def _primary_limit(state: dict[str, Any], limits: dict[str, int]) -> int:
    if state.get("earlySwitch"):
        return limits["earlySwitch"]
    return limits["primary"]


def budget_deltas(event: dict[str, Any]) -> tuple[int, int]:
    kind = event.get("kind")
    if kind == "repair_package":
        return 0, 0
    if kind == "handoff_error":
        return 0, 0
    if kind == "infra_failure":
        return 0, 0
    if kind == "review_missed":
        executor_fault = bool(event.get("executorBlocking"))
        return 1, 1 if executor_fault else 0
    if kind == "review_call":
        origins = [str(f.get("origin", "")).upper() for f in event.get("findings") or [] if isinstance(f, dict)]
        only_missed = origins and all(o == "MISSED" for o in origins)
        executor_fault = bool(event.get("executorFault"))
        if only_missed and not executor_fault:
            return 1, 0
        if executor_fault:
            return 1, 1
        verdict = str(event.get("verdict") or "").upper()
        if verdict == "PASS":
            return 1, 0
        if verdict in ("CHANGES_REQUIRED", "CONTRACT_CONFLICT", "BLOCKED"):
            return 1, 1
        return 1, 0
    return 0, 0


def apply_budget_event(
    state: dict[str, Any],
    event: dict[str, Any],
    *,
    limits: dict[str, int] | None = None,
) -> dict[str, Any]:
    limits = limits or DEFAULT_LIMITS
    state = json.loads(json.dumps(state))
    dr, da = budget_deltas(event)
    state["reviewsConducted"] = int(state.get("reviewsConducted") or 0) + dr
    state["attemptsConsumed"] = int(state.get("attemptsConsumed") or 0) + da
    if dr:
        state["reviewIndex"] = int(state.get("reviewIndex") or 0) + dr
    kind = event.get("kind")
    if kind == "infra_failure":
        sig = normalize_infra_signature(event)
        failures = list(state.get("infraFailures") or [])
        failures.append(sig)
        state["infraFailures"] = failures
        if len(failures) >= limits["sameInfra"] and len(set(failures[-limits["sameInfra"] :])) == 1:
            state["stopped"] = True
            state["stopReason"] = "infra_repeat"
    if event.get("earlySwitchEligible"):
        state["earlySwitch"] = True
    if state["reviewsConducted"] >= limits["reviews"]:
        if str(event.get("verdict")).upper() != "PASS":
            state["stopped"] = True
            state["stopReason"] = "reviews_exhausted"
    primary = _primary_limit(state, limits)
    fallback = limits["fallback"]
    total_attempts = limits["primary"] + limits["fallback"]
    if state.get("earlySwitch"):
        total_attempts = limits["earlySwitch"] + limits["fallback"]
    if state["attemptsConsumed"] >= total_attempts:
        if str(event.get("verdict")).upper() != "PASS":
            state["stopped"] = True
            state["stopReason"] = "attempts_exhausted"
    return state


def apply_budget_sequence(
    initial: dict[str, Any],
    events: list[dict[str, Any]],
    *,
    limits: dict[str, int] | None = None,
) -> dict[str, Any]:
    state = dict(initial)
    for event in events:
        state = apply_budget_event(state, event, limits=limits)
    return state


def next_assignment_after_budget(
    state: dict[str, Any],
    *,
    limits: dict[str, int] | None = None,
) -> dict[str, Any]:
    limits = limits or DEFAULT_LIMITS
    if state.get("stopped"):
        return {"action": "stop", "reason": state.get("stopReason") or "stopped"}
    reviews = int(state.get("reviewsConducted") or 0)
    attempts = int(state.get("attemptsConsumed") or 0)
    if reviews >= limits["reviews"]:
        return {"action": "stop", "reason": "reviews_exhausted"}
    primary = _primary_limit(state, limits)
    fallback = limits["fallback"]
    max_attempts = primary + fallback
    if state.get("earlySwitch"):
        max_attempts = limits["earlySwitch"] + limits["fallback"]
    if attempts >= max_attempts:
        return {"action": "stop", "reason": "attempts_exhausted"}
    role = "composer-2.5"
    if state.get("earlySwitch") or attempts >= primary:
        role = "grok"
    return {
        "action": "assign",
        "role": role,
        "attempt": attempts + 1,
        "reviewIndex": int(state.get("reviewIndex") or 0) + 1,
    }


def merge_open_findings(
    previous: list[dict[str, Any]],
    current: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    by_id: dict[str, dict[str, Any]] = {}
    for item in previous:
        if isinstance(item, dict) and item.get("id"):
            by_id[str(item["id"])] = dict(item)
    for item in current:
        if not isinstance(item, dict) or not item.get("id"):
            continue
        fid = str(item["id"])
        prev = by_id.get(fid)
        if prev and str(item.get("origin", "")).upper() != "MISSED":
            merged = dict(prev)
            merged.update({k: v for k, v in item.items() if v is not None})
            by_id[fid] = merged
        else:
            by_id[fid] = dict(item)
    return sorted(by_id.values(), key=lambda x: str(x.get("id")))


def prove_review_red(*, fixture_root: str) -> dict[str, Any]:
    """Контрактный RED: проверка полноты пакета ревью до реализации порта."""
    root = Path(fixture_root)
    sample = root / ".cursor" / "review-fixture" / "package-incomplete.json"
    if sample.is_file():
        try:
            pkg = json.loads(sample.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return {"status": "ERROR", "detail": classify_red_outcome(exc)}
    else:
        pkg = {
            "schema": 1,
            "task": "0008",
            "phase": "TESTS",
            "launch": "L1",
            "revision": "r1",
            "criteria": ["AC-01"],
            "cases": ["W08-01-a"],
        }
    issues = validate_review_package(pkg)
    if not issues:
        return {"status": "FAILED", "reason": "false_red", "profile": "TESTS"}
    return {
        "status": "RED",
        "reason": "incomplete_review_package",
        "profile": "TESTS",
        "issues": issues,
    }


def register_review_summary(
    root: Path,
    summary: dict[str, Any],
    *,
    report_path: str,
) -> list[str]:
    issues = validate_summary_shape(summary)
    if issues:
        return issues
    resolved = resolve_inside_root(root, report_path)
    if resolved is None:
        return ["report_path_outside_root"]
    return []


def digest_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()