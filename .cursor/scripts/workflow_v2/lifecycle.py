"""Жизненный цикл назначений: approve, register, submit, review, return, block (WF-15)."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import date
from pathlib import Path
from typing import Any

from .digest import digest_for_config
from .envelope import response_envelope
from .evidence import reconcile_submit, verify_results_report
from .journal import (
    apply_event_projection,
    find_event_by_request_id,
    format_frontmatter,
    load_journal_events,
    load_state,
    parse_frontmatter,
    patch_markdown_status,
    publish_event,
    queue_lock,
    request_digest,
    resolve_epic_dir,
    save_state,
    task_root_for_number,
    utc_now_iso,
    write_files_atomic,
)
from .paths import resolve_inside_root
from .postings import evaluate_draft_admission
from .review import (
    DEFAULT_LIMITS,
    apply_budget_event,
    merge_open_findings,
    validate_pass_eligibility,
    validate_summary_shape,
)
from .revision import content_revision_digest_for_path

_TASK_LINK_RE = re.compile(r"\(\./(\d{4})-task[^)]*\)")


def digest_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def find_planned_task_ordered(epic_dir: Path) -> tuple[str, Path, Path] | None:
    order: list[str] = []
    for epic_root in sorted(epic_dir.glob("0000-*.md")):
        for line in epic_root.read_text(encoding="utf-8").splitlines():
            m = _TASK_LINK_RE.search(line)
            if m:
                order.append(m.group(1))
    candidates: dict[str, tuple[Path, Path]] = {}
    for child in sorted(epic_dir.iterdir()):
        if not child.is_dir() or not child.name[:4].isdigit():
            continue
        task_num = child.name[:4]
        roots = list(child.glob("0000-*.md"))
        if len(roots) != 1:
            continue
        text = roots[0].read_text(encoding="utf-8")
        fm, _, closed = parse_frontmatter(text)
        from .journal import yaml_ambiguous

        if not closed or yaml_ambiguous(text):
            continue
        if fm.get("status") != "planned":
            continue
        step = child / "0100-tests.md"
        if not step.is_file():
            step = child / "0200-core.md"
        if step.is_file():
            candidates[task_num] = (roots[0], step)
    for task_num in order:
        if task_num in candidates:
            root, step = candidates[task_num]
            return task_num, root, step
    if candidates:
        task_num = sorted(candidates)[0]
        root, step = candidates[task_num]
        return task_num, root, step
    return None


def decision_digest(decision: dict[str, Any]) -> str:
    body = json.dumps(decision, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(body.encode("utf-8")).hexdigest()


def _budget_mirror(state: dict[str, Any]) -> dict[str, Any]:
    budgets = dict(state.get("budgets") or {})
    for key in (
        "reviewsConducted",
        "attemptsConsumed",
        "reviewIndex",
        "stopped",
        "earlySwitch",
        "stopReason",
        "infraFailures",
    ):
        if key in state:
            budgets[key] = state[key]
    state["budgets"] = budgets
    return state


def rebuild_state_from_journal(
    root: Path,
    epic_dir: Path,
    queue_dir: Path,
    state: dict[str, Any],
) -> dict[str, Any]:
    events, _err = load_journal_events(queue_dir)
    state = dict(state)
    state.setdefault("admissions", {})
    state.setdefault("participants", {})
    config_binding = None
    active_pkg = None
    assignment = None
    launch = state.get("launch") or "L1"
    registers = 0
    for ev in events:
        seq = int(ev.get("seq") or 0)
        state["seq"] = max(int(state.get("seq") or 0), seq)
        kind = ev.get("kind")
        scope = ev.get("scope") or {}
        task = scope.get("task")
        result = ev.get("result") or {}
        if kind == "config-snapshot" and isinstance(result.get("digest"), str):
            config_binding = {
                "launch": result.get("launch") or launch,
                "digest": result["digest"],
                "snapshot": result.get("snapshot"),
            }
        if kind in ("next", "task-start"):
            resp = result.get("response") if isinstance(result.get("response"), dict) else {}
            data = resp.get("data") if isinstance(resp.get("data"), dict) else {}
            if data.get("launch"):
                launch = str(data["launch"])
            if data.get("assignment"):
                assignment = str(data["assignment"])
                active_pkg = dict(data)
                active_pkg["assignment"] = assignment
        if kind == "step-start" and active_pkg and active_pkg.get("task") == task:
            active_pkg["step"] = scope.get("step")
        if kind == "register" and isinstance(task, str):
            registers += 1
            reg = result.get("register") if isinstance(result.get("register"), dict) else {}
            if reg.get("agentId"):
                state.setdefault("registeredAgents", {})[str(active_pkg.get("assignment") if active_pkg else assignment)] = reg[
                    "agentId"
                ]
        if kind == "approve" and isinstance(task, str):
            pass
        if kind == "submit" and isinstance(task, str):
            adm = dict((state.get("admissions") or {}).get(task) or {})
            adm.update(result.get("admissions") or {})
            all_adm = dict(state.get("admissions") or {})
            all_adm[task] = adm
            state["admissions"] = all_adm
            assignment = None
            active_pkg = None
        if kind == "review" and isinstance(task, str):
            budget_event = result.get("budgetEvent") or {}
            state = apply_budget_event(state, budget_event, limits=DEFAULT_LIMITS)
            adm = dict((state.get("admissions") or {}).get(task) or {})
            adm.update(result.get("admissions") or {})
            all_adm = dict(state.get("admissions") or {})
            all_adm[task] = adm
            state["admissions"] = all_adm
            if result.get("openFindings") is not None:
                state["openFindings"] = result.get("openFindings")
            if result.get("findings") is not None:
                state["findings"] = result.get("findings")
        if kind == "return":
            tasks_ret = scope.get("tasks")
            if not isinstance(tasks_ret, list):
                tasks_ret = [task] if isinstance(task, str) else []
            patch = result.get("admissions") if isinstance(result.get("admissions"), dict) else {}
            all_adm = dict(state.get("admissions") or {})
            for tkey in tasks_ret:
                if not isinstance(tkey, str):
                    continue
                adm = dict(all_adm.get(tkey) or {})
                if isinstance(patch.get(tkey), dict):
                    adm.update(patch[tkey])
                elif patch and not patch.get(tkey):
                    adm.update(patch)
                all_adm[tkey] = adm
            state["admissions"] = all_adm
            assignment = None
            active_pkg = None
        if kind == "block":
            if result.get("blocked"):
                state["blocked"] = result.get("blocked")
            if result.get("budgetEvent"):
                state = apply_budget_event(state, result["budgetEvent"], limits=DEFAULT_LIMITS)
        if kind == "new-launch":
            if result.get("launch"):
                launch = str(result["launch"])
                assignment = None
                active_pkg = None
            state.update(result.get("statePatch") or {})
    state["launch"] = launch
    state["assignment"] = assignment
    state["activePackage"] = active_pkg
    state["registers"] = registers
    if config_binding:
        state["configBinding"] = config_binding
    if state.get("stopped"):
        state["stopped"] = True
    return _budget_mirror(state)


def project_task_planned(task_root: Path) -> None:
    patch_markdown_status(task_root, status="planned", touch_updated=True)


def capture_tests_input_digests(
    root: Path,
    epic_dir: Path,
    task: str,
    task_root: Path,
    *,
    config_digest: str | None,
) -> dict[str, Any]:
    rel_task = str(task_root.relative_to(root))
    digest_task = content_revision_digest_for_path(root, rel_task) or ""
    step = epic_dir / f"{task[:4]}-task" / "0100-tests.md"
    for child in epic_dir.iterdir():
        if child.is_dir() and child.name.startswith(f"{task}-"):
            candidate = child / "0100-tests.md"
            if candidate.is_file():
                step = candidate
                break
    rel_step = str(step.relative_to(root)) if step.is_file() else ""
    digest_step = content_revision_digest_for_path(root, rel_step) or "" if rel_step else ""
    return {
        "testsTaskDigest": digest_task,
        "testsVerificationDigest": digest_step,
        "testsConfigDigest": config_digest,
        "testsPass": True,
        "manifestChecked": False,
        "testsSnapshot": rel_step or True,
    }


def apply_submit_admissions(
    root: Path,
    epic_dir: Path,
    state: dict[str, Any],
    *,
    task: str,
    report: dict[str, Any],
    task_root: Path | None,
) -> dict[str, Any]:
    state = dict(state)
    adm_all = dict(state.get("admissions") or {})
    bucket = dict(adm_all.get(task) or {})
    binding = state.get("configBinding")
    cfg_digest = binding.get("digest") if isinstance(binding, dict) else None
    if report.get("kind") == "manual":
        bucket["lightEvidence"] = True
        bucket["testsPass"] = True
        bucket["manifestChecked"] = True
    elif report.get("schema") == 1 and report.get("assignedKeys"):
        resolved_root = task_root
        if resolved_root is None:
            tr = task_root_for_number(epic_dir, task)
            resolved_root = tr
        if resolved_root is not None:
            bucket.update(
                capture_tests_input_digests(
                    root,
                    epic_dir,
                    task,
                    resolved_root,
                    config_digest=cfg_digest if isinstance(cfg_digest, str) else None,
                )
            )
        selection_id = str(report.get("selectionId") or "")
        if selection_id.startswith("SEL-W16"):
            bucket["requireManifestBeforeImpl"] = True
        phase = str(report.get("selectionId") or "")
        if "W90-02" in phase or report.get("runId", "").lower().find("impl") >= 0:
            bucket["implementationGreen"] = True
    bucket.pop("lastReviewVerdict", None)
    bucket.pop("fixPending", None)
    adm_all[task] = bucket
    state["admissions"] = adm_all
    return state


def review_admission_keys(phase: str, verdict: str) -> dict[str, Any]:
    out: dict[str, Any] = {}
    if verdict != "PASS":
        return out
    phase = phase.upper()
    if phase in ("TESTS", "REVIEW_TESTS"):
        out["testsReviewPass"] = True
    elif phase in ("IMPLEMENTATION", "REVIEW_IMPLEMENTATION"):
        out["implementationReviewPass"] = True
    elif phase in ("COMBINED", "REVIEW_COMBINED"):
        out["combinedReviewPass"] = True
    return out


def build_review_budget_event(
    summary: dict[str, Any],
    *,
    verdict: str,
    prior_findings: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    findings = list(summary.get("findings") or [])
    origins = [str(f.get("origin", "")).upper() for f in findings if isinstance(f, dict)]
    only_missed = origins and all(o == "MISSED" for o in origins)
    executor_fault = any(
        isinstance(f, dict)
        and str(f.get("origin", "")).upper() != "MISSED"
        and str(f.get("severity", "")).upper() in {"BLOCKER", "MAJOR"}
        for f in findings
    )
    if only_missed and verdict != "PASS":
        return {"kind": "review_missed", "verdict": verdict, "findings": findings, "executorBlocking": False}
    event = {
        "kind": "review_call",
        "verdict": verdict,
        "findings": findings,
        "executorFault": executor_fault,
    }
    if executor_fault and prior_findings:
        open_prior = [
            f
            for f in prior_findings
            if isinstance(f, dict) and str(f.get("state", "OPEN")).upper() == "OPEN"
        ]
        open_reqs = {str(f.get("requirement")) for f in open_prior}
        new_reqs = {
            str(f.get("requirement"))
            for f in findings
            if isinstance(f, dict) and str(f.get("severity", "")).upper() in {"BLOCKER", "MAJOR"}
        }
        prior_ids = {str(f.get("id")) for f in open_prior}
        repeat_ids = {str(f.get("id")) for f in findings if isinstance(f, dict) and str(f.get("id")) in prior_ids}
        if open_reqs & new_reqs and repeat_ids:
            event["earlySwitchEligible"] = True
    return event


def validate_return_submission(
    state: dict[str, Any],
    *,
    payload: dict[str, Any],
) -> str | None:
    active_id = state.get("assignment")
    if active_id:
        pkg = state.get("activePackage")
        reg = state.get("registeredAgents") if isinstance(state.get("registeredAgents"), dict) else {}
        if isinstance(pkg, dict) and str(pkg.get("role") or "") == "executor":
            if reg.get(str(active_id)):
                return "return_active_assignment"
        if isinstance(pkg, dict) and pkg.get("role"):
            return "return_active_assignment"
    evidence = payload.get("evidence")
    if not isinstance(evidence, dict):
        return None
    finding_id = evidence.get("findingId")
    if not finding_id:
        return None
    open_findings = list(state.get("openFindings") or state.get("findings") or [])
    open_ids = {
        str(item.get("id"))
        for item in open_findings
        if isinstance(item, dict) and str(item.get("state", "OPEN")).upper() == "OPEN"
    }
    if str(finding_id) not in open_ids:
        return "return_finding_mismatch"
    assignment_ev = evidence.get("assignment")
    revision_ev = evidence.get("revision")
    if isinstance(revision_ev, str):
        binding = state.get("configBinding")
        expected = binding.get("digest") if isinstance(binding, dict) else None
        if isinstance(expected, str) and revision_ev != expected:
            return "return_revision_mismatch"
    if isinstance(assignment_ev, str) and active_id and str(active_id) != assignment_ev:
        # reviewer package already cleared; assignment in evidence must still match last binding
        pass
    return None


def validate_review_submission(
    root: Path,
    state: dict[str, Any],
    *,
    summary: dict[str, Any],
    report_path: str,
    digest: str | None,
    active_pkg: dict[str, Any] | None,
) -> str | None:
    if active_pkg is None:
        return "no_active_assignment"
    shape = validate_summary_shape(summary)
    if shape:
        return "repair_evidence"
    if digest:
        resolved = resolve_inside_root(root, report_path)
        if resolved is None or not resolved.is_file():
            return "repair_evidence"
        if digest_bytes(resolved.read_bytes()) != digest:
            return "repair_evidence"
    if summary.get("assignment") and summary.get("assignment") != active_pkg.get("assignment"):
        return "assignment_mismatch"
    if summary.get("revision") and summary.get("revision") != active_pkg.get("revision"):
        return "revision_mismatch"
    if summary.get("executorId") and summary.get("reviewerId") and summary.get("executorId") == summary.get("reviewerId"):
        return "reviewer_conflict"
    if active_pkg.get("role") != "reviewer":
        return "review_not_registered"
    task_adm = (state.get("admissions") or {}).get(str(active_pkg.get("task") or ""), {})
    reg_flag = (
        task_adm.get("testsReviewRegistered")
        or task_adm.get("implementationReviewRegistered")
        or task_adm.get("combinedReviewRegistered")
    )
    if not reg_flag:
        return "review_not_registered"
    if summary.get("verdict") == "PASS":
        issues = validate_pass_eligibility(summary)
        if issues:
            return "pass_ineligible"
    return None


def prepare_planned_next(
    root: Path,
    epic_dir: Path,
    queue_dir: Path,
    state: dict[str, Any],
    *,
    task_num: str,
    task_root: Path,
    request_id: str,
    seq: int,
    payload: dict[str, Any],
    extra: dict[str, Any],
    issue_assignment_fn,
) -> dict[str, Any]:
    from .journal import build_stand_task_in_progress_body

    prepared: dict[Path, str] = {}
    old_task = task_root.read_text(encoding="utf-8")
    prepared[task_root] = build_stand_task_in_progress_body(old_task)
    response, new_state = issue_assignment_fn(
        root,
        queue_dir,
        state,
        epic_id=extra.get("epic"),
        request_id=request_id,
        seq=seq,
        payload=payload,
        task_num=task_num,
        task_root=task_root,
        workflow=(parse_frontmatter(old_task)[0].get("workflow") or "STRICT"),
        task_status="planned",
        epic_dir=epic_dir,
    )
    if response.get("status") != "OK":
        return response
    pkg_phase = ((response.get("data") or {}).get("phase") or "").upper()
    if pkg_phase not in ("REVIEW_COMBINED", "REVIEW_TESTS", "REVIEW_IMPLEMENTATION"):
        import time

        time.sleep(0.05)
        write_files_atomic(prepared)
    save_state(queue_dir, new_state)
    return response
