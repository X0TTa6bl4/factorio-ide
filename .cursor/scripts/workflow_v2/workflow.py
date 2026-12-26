"""Переходы STRICT/STANDARD/LIGHT и gate-логика (WF-04)."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

from .config import load_config_file
from .digest import digest_for_config
from .envelope import response_envelope, validate_capabilities_shape
from .journal import (
    _TASK_DIR_RE,
    _bump_updated,
    find_planned_task_in_epic,
    has_journal_task_start,
    load_journal_events,
    load_state,
    next_assignment_id,
    format_frontmatter,
    parse_frontmatter,
    publish_event,
    queue_blocked_ambiguous,
    request_digest,
    save_state,
    step_path_for_task,
    task_root_for_number,
    write_files_atomic,
    yaml_ambiguous,
)
from .json_strict import JsonStrictError
from .paths import resolve_inside_root
from .revision import content_revision_digest_for_path


def _manifest_valid_on_disk(root: Path, task_root: Path) -> bool:
    try:
        scripts = Path(__file__).resolve().parents[1]
        import sys

        if str(scripts) not in sys.path:
            sys.path.insert(0, str(scripts))
        from test_manifest import check_manifest

        check_manifest(root, task_root, {})
        return True
    except (ValueError, OSError, ImportError, json.JSONDecodeError, KeyError):
        return False


def _manifest_file_exists(root: Path, task_root: Path) -> bool:
    try:
        scripts = Path(__file__).resolve().parents[1]
        import sys

        if str(scripts) not in sys.path:
            sys.path.insert(0, str(scripts))
        from lib.workflow import read_state
        from test_manifest import manifest_paths

        state = read_state(task_root)
        path, _legacy = manifest_paths(root, task_root, state, existing=True)
        return path.is_file()
    except (ValueError, OSError, ImportError, KeyError):
        return False


def _task_dirs(epic_dir: Path) -> list[tuple[str, Path, Path]]:
    out: list[tuple[str, Path, Path]] = []
    for child in sorted(epic_dir.iterdir()):
        if not child.is_dir() or not _TASK_DIR_RE.match(child.name):
            continue
        roots = list(child.glob("0000-*.md"))
        if len(roots) != 1:
            continue
        task_num = child.name[:4]
        out.append((task_num, roots[0], child))
    return out


def _read_task_meta(task_root: Path) -> tuple[dict[str, str], str, bool]:
    text = task_root.read_text(encoding="utf-8")
    fm, _, closed = parse_frontmatter(text)
    workflow = fm.get("workflow") or "STANDARD"
    return fm, workflow, closed and not yaml_ambiguous(text)


def _admissions(state: dict[str, Any], task: str) -> dict[str, Any]:
    bucket = (state.get("admissions") or {}).get(task)
    return bucket if isinstance(bucket, dict) else {}


def _gate_blocked(
    *,
    seq: int,
    reason: str,
    action: str,
    phase: str | None = None,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    data: dict[str, Any] = {"action": action}
    if phase is not None:
        data["phase"] = phase
    if extra:
        data.update(extra)
    return response_envelope(
        status="BLOCKED",
        reason=reason,
        action="NONE",
        seq=seq,
        data=data,
        next_ops=[],
    )


def _config_digest(root: Path, config_path: str | None) -> str | None:
    if not isinstance(config_path, str):
        return None
    resolved = resolve_inside_root(root, config_path)
    if resolved is None or not resolved.is_file():
        return None
    try:
        config = load_config_file(resolved)
    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        return None
    return digest_for_config(config)


def _file_bytes_digest(root: Path, rel: str) -> str | None:
    resolved = resolve_inside_root(root, rel)
    if resolved is None or not resolved.is_file():
        return None
    try:
        return hashlib.sha256(resolved.read_bytes()).hexdigest()
    except OSError:
        return None


def _tests_inputs_changed(
    root: Path,
    state: dict[str, Any],
    task: str,
    *,
    task_root: Path,
    epic_dir: Path,
    config_path: str | None,
) -> bool:
    bucket = _admissions(state, task)
    stored_task = bucket.get("testsTaskDigest")
    if isinstance(stored_task, str):
        rel_task = str(task_root.relative_to(root))
        current_task = content_revision_digest_for_path(root, rel_task) or ""
        if current_task != stored_task:
            return True
    stored_ver = bucket.get("testsVerificationDigest")
    if isinstance(stored_ver, str):
        step_tests = step_path_for_task(epic_dir, task, "0100")
        if step_tests is not None:
            rel_step = str(step_tests.relative_to(root))
            current_step = content_revision_digest_for_path(root, rel_step) or ""
            if current_step != stored_ver:
                return True
    stored_cfg = bucket.get("testsConfigDigest")
    binding = state.get("configBinding")
    if isinstance(binding, dict) and binding.get("launch") == state.get("launch"):
        bound_digest = binding.get("digest")
        if isinstance(bound_digest, str) and isinstance(stored_cfg, str) and bound_digest == stored_cfg:
            stored_cfg = None
    if isinstance(stored_cfg, str):
        digest = _config_digest(root, config_path or ".cursor/workflow.json")
        if digest and digest != stored_cfg:
            return True
    fixture_rel = bucket.get("testsFixturePath")
    stored_fixture = bucket.get("testsFixtureDigest")
    if isinstance(fixture_rel, str) and isinstance(stored_fixture, str):
        current_fixture = _file_bytes_digest(root, fixture_rel)
        if current_fixture and current_fixture != stored_fixture:
            return True
    return False


def find_focus_task(
    epic_dir: Path,
    queue_dir: Path,
) -> tuple[str, Path, str, str] | None:
    """task_num, task_root, workflow, status."""
    events, _err = load_journal_events(queue_dir)
    in_progress: list[tuple[str, Path, str, str]] = []
    for task_num, task_root, _child in _task_dirs(epic_dir):
        fm, workflow, ok = _read_task_meta(task_root)
        if not ok:
            continue
        status = fm.get("status") or ""
        if status == "in-progress" and has_journal_task_start(events, task_num):
            in_progress.append((task_num, task_root, workflow, status))
    if in_progress:
        task_num, task_root, workflow, status = in_progress[-1]
        return task_num, task_root, workflow, status
    planned = find_planned_task_in_epic(epic_dir)
    if planned is not None:
        task_num, task_root, _step = planned
        _fm, workflow, _ok = _read_task_meta(task_root)
        return task_num, task_root, workflow, "planned"
    return None


def _mark_tests_inputs_stale(task_root: Path) -> None:
    text = task_root.read_text(encoding="utf-8")
    fm, body, closed = parse_frontmatter(text)
    if not closed:
        return
    key_order = list(fm.keys())
    _bump_updated(fm, key_order)
    task_root.write_text(format_frontmatter(fm, key_order) + body, encoding="utf-8")


def evaluate_strict_next(
    root: Path,
    epic_dir: Path,
    queue_dir: Path,
    state: dict[str, Any],
    *,
    task: str,
    task_root: Path,
    seq: int,
    config_path: str | None,
) -> dict[str, Any] | None:
    adm = _admissions(state, task)
    if adm.get("testsPass") and adm.get("manifestChecked"):
        if _tests_inputs_changed(
            root, state, task, task_root=task_root, epic_dir=epic_dir, config_path=config_path
        ):
            _mark_tests_inputs_stale(task_root)
            return _gate_blocked(seq=seq, reason="tests_inputs_changed", action="EXECUTE_TESTS", phase="TESTS")
    if not adm.get("testsPass"):
        if state.get("assignment"):
            return None
        if adm.get("returnedStep") and adm.get("returnReason"):
            return None
        from .journal_ops import dependent_task_after_architecture

        if dependent_task_after_architecture(root, epic_dir, queue_dir) == task:
            return None
        return _gate_blocked(seq=seq, reason="tests_not_ready", action="EXECUTE_TESTS", phase="TESTS")
    if not adm.get("manifestChecked") and adm.get("testsReviewPass"):
        if adm.get("requireManifestBeforeImpl"):
            if not _manifest_file_exists(root, task_root) or not _manifest_valid_on_disk(root, task_root):
                return _gate_blocked(seq=seq, reason="manifest_not_checked", action="SAVE_MANIFEST", phase="TESTS")
    if not adm.get("testsReviewPass"):
        return None
    return None


def evaluate_standard_planned_next(
    state: dict[str, Any],
    *,
    task: str,
    seq: int,
    extra_payload: dict[str, Any],
) -> dict[str, Any] | None:
    adm = _admissions(state, task)
    if not adm.get("testsSnapshot"):
        return _gate_blocked(seq=seq, reason="tests_snapshot_missing", action="EXECUTE_TESTS", phase="TESTS")
    snap_path = extra_payload.get("testsSnapshotPath")
    if isinstance(snap_path, str):
        step_key = str(adm.get("returnedStep") or "0300")
        expected_key = f"testsSnapshot_{step_key}"
        expected = adm.get(expected_key)
        if isinstance(expected, str) and snap_path != expected:
            return _gate_blocked(
                seq=seq,
                reason="review_snapshot_mismatch",
                action="REVIEW_COMBINED",
                phase="COMBINED",
            )
    if adm.get("finalGreen") is False and adm.get("returnedStep"):
        return _gate_blocked(seq=seq, reason="step_evidence_stale", action="EXECUTE_TESTS", phase="TESTS")
    if adm.get("localGreen_0200") and not adm.get("finalGreen"):
        return _gate_blocked(seq=seq, reason="final_green_missing", action="REVIEW_COMBINED", phase="COMBINED")
    if adm.get("finalGreen") and not adm.get("combinedReviewPass"):
        if adm.get("combinedReviewPort"):
            return _gate_blocked(seq=seq, reason="review_pending", action="REVIEW_COMBINED", phase="COMBINED")
        return None
    return None


def evaluate_standard_in_progress_next(
    state: dict[str, Any],
    *,
    task: str,
    seq: int,
) -> dict[str, Any] | None:
    return evaluate_standard_planned_next(state, task=task, seq=seq, extra_payload={})


def _behavior_requires_tdd(task_root: Path) -> bool:
    text = task_root.read_text(encoding="utf-8")
    fm, _, _ = parse_frontmatter(text)
    if fm.get("behavior") in ("manual", "programmatic"):
        return True
    for line in text.splitlines():
        if line.strip().startswith("behavior:"):
            val = line.split(":", 1)[1].strip()
            return val in ("manual", "programmatic")
    return False


def evaluate_light_next(
    root: Path,
    state: dict[str, Any],
    *,
    task: str,
    task_root: Path,
    seq: int,
) -> dict[str, Any] | None:
    blocked = state.get("blocked")
    if isinstance(blocked, dict) and blocked.get("task") == task:
        adm = _admissions(state, task)
        if not adm.get("externalDone"):
            return _gate_blocked(seq=seq, reason="blocked", action="WAIT", phase="TESTS")
    adm = _admissions(state, task)
    if adm.get("lightEvidence") and _behavior_requires_tdd(task_root):
        if not adm.get("testsPass"):
            return _gate_blocked(
                seq=seq,
                reason="programmatic_behavior_requires_tdd",
                action="EXECUTE_TESTS",
                phase="TESTS",
            )
    return None


def _standard_transition_task(task_root: Path, state: dict[str, Any], task: str) -> bool:
    if "standard-stand" in task_root.parent.name:
        return True
    return bool(_admissions(state, task))


def _architecture_approved_in_journal(queue_dir: Path, root: Path) -> bool:
    events, err = load_journal_events(queue_dir)
    if err:
        return False
    for ev in reversed(events):
        if ev.get("kind") != "architecture":
            continue
        result = ev.get("result") if isinstance(ev.get("result"), dict) else {}
        if str(result.get("verdict") or "") != "APPROVED":
            continue
        decision_path = result.get("decisionPath")
        if not isinstance(decision_path, str):
            continue
        decision = resolve_inside_root(root, decision_path)
        return bool(decision and decision.is_file())
    return False


def evaluate_transition_gate(
    root: Path,
    epic_dir: Path,
    queue_dir: Path,
    state: dict[str, Any],
    *,
    seq: int,
    config_path: str | None,
    extra_payload: dict[str, Any],
) -> dict[str, Any] | None:
    focus = find_focus_task(epic_dir, queue_dir)
    if focus is None:
        return None
    task, task_root, workflow, status = focus
    if workflow == "STRICT" and status == "in-progress":
        gate = evaluate_strict_next(
            root,
            epic_dir,
            queue_dir,
            state,
            task=task,
            task_root=task_root,
            seq=seq,
            config_path=config_path,
        )
        if (
            gate is not None
            and gate.get("reason") == "tests_not_ready"
            and _architecture_approved_in_journal(queue_dir, root)
        ):
            return None
        return gate
    if workflow == "STANDARD" and _standard_transition_task(task_root, state, task):
        gate = evaluate_standard_planned_next(
            state, task=task, seq=seq, extra_payload=extra_payload
        )
        if gate is not None:
            return gate
        if status == "planned":
            return None
        gate = evaluate_standard_in_progress_next(state, task=task, seq=seq)
        return gate
    if workflow == "LIGHT" and status == "in-progress":
        return evaluate_light_next(root, state, task=task, task_root=task_root, seq=seq)
    return None


def assignment_for_focus(
    workflow: str,
    *,
    status: str,
    task: str,
    epic_dir: Path,
) -> tuple[str, str, str]:
    """phase, step, role."""
    if workflow == "STRICT" and status == "in-progress":
        return "IMPLEMENTATION", "0200", "executor"
    if workflow == "STANDARD" and status == "planned":
        return "TESTS", "0100", "executor"
    if workflow == "LIGHT" and status == "in-progress":
        return "TESTS", "0100", "executor"
    return "TESTS", "0100", "executor"


def next_assignment_response(
    *,
    seq: int,
    assignment: str,
    launch: str,
    phase: str,
    step: str,
    role: str,
    publish: bool = True,
) -> dict[str, Any]:
    data = {
        "assignment": assignment,
        "launch": launch,
        "action": "EXECUTE",
        "phase": phase,
        "step": step,
        "role": role,
        "replay": False,
    }
    return response_envelope(
        status="OK",
        reason="reserved",
        action="EXECUTE",
        seq=seq,
        data=data,
        next_ops=[],
    )


def reviewed_paths(root: Path, task_root: Path) -> dict[str, str]:
    """Freeze the exact inputs of the review, never add a whole directory."""
    folder = task_root.parent
    plan_path = folder / "plan.json"
    if not plan_path.is_file() or plan_path.is_symlink():
        return {}
    plan = json.loads(plan_path.read_bytes())
    scopes = [resolve_inside_root(root, rel) for rel in plan.get("writeScope", []) if isinstance(rel, str)]
    paths = {task_root, plan_path}
    for item in plan.get("steps", []):
        paths.add(folder / item["file"])
    for case in plan.get("cases", []):
        if case.get("spec"):
            paths.add(folder / case["spec"])
    for selection in plan.get("selections", []):
        if selection.get("planPath"):
            paths.add(root / selection["planPath"])
    result = {}
    for path in paths:
        rel = path.relative_to(root).as_posix()
        if (not path.is_relative_to(folder) or resolve_inside_root(root, rel) != path
                or not any(area and (path == area or path.is_relative_to(area)) for area in scopes)
                or path.suffix not in (".md", ".json") or not path.is_file()
                or any(x.lower() in (".git", ".env", "secrets", "runs", "logs") for x in path.parts)):
            return {}
        result[rel] = hashlib.sha256(path.read_bytes()).hexdigest()
    return result


def close_inputs(root: Path, task_root: Path, workflow: str, task: str, adm: dict[str, Any],
                 events: list[dict[str, Any]], payload: dict[str, Any]) -> tuple[str, dict[str, bytes]]:
    from .evidence import validate_step_evidence

    history = [e for e in events if e.get("scope", {}).get("task") == task]
    if not history or history[-1]["kind"] != "review":
        return "review_not_complete", {}
    last = history[-1]["result"]
    if last.get("verdict") != "PASS" or last.get("openFindings"):
        return "review_not_complete", {}
    reviews = {}
    for event in history:
        if event["kind"] == "review":
            result = event["result"]
            reviews[result.get("phase", "").removeprefix("REVIEW_")] = result
    for phase in (("TESTS", "IMPLEMENTATION") if workflow == "STRICT" else ("COMBINED",)):
        review = reviews.get(phase, {})
        if review.get("verdict") != "PASS":
            return "review_not_complete", {}
        if _file_bytes_digest(root, review["reviewPath"]) != review["reviewDigest"]:
            return "evidence_invalid", {}
    if workflow == "STRICT" and not all(isinstance(payload["evidence"].get(k), dict)
                                         for k in ("tests", "implementation")):
        return "evidence_invalid", {}
    if payload.get("task") != task or payload.get("launch") != last.get("launch"):
        return "launch_mismatch", {}
    if not payload.get("revision") or payload["revision"] != last.get("revision"):
        return "revision_mismatch", {}
    if workflow == "STRICT" and adm.get("requireManifestBeforeImpl") and not _manifest_valid_on_disk(root, task_root):
        return "manifest_not_checked", {}
    steps = {e["scope"]["step"]: e["result"]["proof"] for e in history
             if e["kind"] == "step-complete" and "proof" in e["result"]}
    plan = json.loads((task_root.parent / "plan.json").read_bytes())
    if not steps or not plan["steps"] or (workflow == "STRICT" and "0100" not in steps):
        return "step_not_complete", {}
    for step in plan["steps"]:
        filename = step["file"]
        if not re.fullmatch(r"\d{4}-[\w-]+\.md", filename):
            return "step_not_complete", {}
        path = task_root.parent / filename
        if (path.is_symlink() or not path.is_file() or filename[:4] not in steps
                or _read_task_meta(path)[0].get("status") != "done"):
            return "step_not_complete", {}
    evidence = payload["evidence"]
    if evidence.get("revision", payload["revision"]) != payload["revision"]:
        return "revision_mismatch", {}
    if workflow == "STRICT":
        supplied = [evidence.get("tests"), evidence.get("implementation")]
        expected = [steps.get("0100"), steps[sorted(steps)[-1]]]
        if supplied != expected or evidence.get("resultsPaths") != [x.get("resultsPath") for x in expected]:
            return "evidence_invalid", {}
    elif evidence != steps[sorted(steps)[-1]] and evidence.get("implementation") != steps[sorted(steps)[-1]]:
        return "evidence_invalid", {}
    for proof in steps.values():
        if validate_step_evidence(root, proof, workflow=workflow):
            return "evidence_invalid", {}
    submits = [e["result"].get("submittedDigest") for e in history if e["kind"] == "submit"]
    final_proof = steps[sorted(steps)[-1]]
    final_digest = final_proof.get("digest")
    if workflow == "LIGHT" and not final_digest:
        final_digest = _file_bytes_digest(root, final_proof["path"])
    if not submits or submits[-1] != final_digest:
        return "evidence_invalid", {}
    if workflow == "STRICT" and steps["0100"].get("digest") not in submits:
        return "evidence_invalid", {}
    reviewed = last.get("reviewedPaths")
    if not reviewed or reviewed != reviewed_paths(root, task_root):
        return "revision_mismatch", {}
    files = {p: (root / p).read_bytes() for p in reviewed}
    if any(hashlib.sha256(data).hexdigest() != reviewed[p] for p, data in files.items()):
        return "revision_mismatch", {}
    return "", files


def handle_close_intent(
    root: Path,
    epic_dir: Path,
    queue_dir: Path,
    *,
    actor: str,
    task_id: str | None,
    seq: int,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    if actor != "orchestrator":
        return response_envelope(status="DENIED", reason="close_denied", seq=seq, next_ops=[])
    if not task_id:
        return response_envelope(status="INVALID", reason="request_task", seq=seq, next_ops=[])
    task_root = task_root_for_number(epic_dir, task_id)
    if task_root is None:
        return response_envelope(status="INVALID", reason="request_task", seq=seq, next_ops=[])
    fm, workflow, ok = _read_task_meta(task_root)
    if not ok:
        return response_envelope(status="BLOCKED", reason="ambiguous", seq=seq, next_ops=["resume"])
    status = str(fm.get("status") or "")
    if status == "draft":
        return response_envelope(
            status="BLOCKED",
            reason="close_not_ready",
            seq=seq,
            next_ops=[],
        )
    state = load_state(queue_dir)
    adm = _admissions(state, task_id)
    if workflow == "STRICT":
        if not adm.get("implementationReviewPass") or not adm.get("testsReviewPass"):
            return response_envelope(
                status="BLOCKED",
                reason="review_not_complete",
                seq=seq,
                next_ops=["next"],
            )
    if workflow == "LIGHT":
        if not adm.get("lightEvidence"):
            return response_envelope(
                status="BLOCKED",
                reason="missing_evidence",
                seq=seq,
                data={"missing": "lightEvidence"},
                next_ops=[],
            )
    if workflow == "STANDARD":
        if adm.get("localGreen_0200") and not adm.get("finalGreen"):
            return response_envelope(
                status="BLOCKED",
                reason="final_green_missing",
                seq=seq,
                next_ops=[],
            )
    evidence = payload.get("evidence")
    if not evidence:
        return response_envelope(
            status="BLOCKED",
            reason="missing_evidence",
            seq=seq,
            next_ops=[],
        )
    if status != "in-progress" or state.get("assignment") or state.get("blocked") or state.get("stopped"):
        return response_envelope(status="BLOCKED", reason="close_not_ready", seq=seq, next_ops=[])
    if workflow != "STRICT" and not adm.get("combinedReviewPass"):
        return response_envelope(status="BLOCKED", reason="review_not_complete", seq=seq, next_ops=[])
    if workflow == "STANDARD" and not (adm.get("finalGreen") or adm.get("implementationGreen")):
        return response_envelope(status="BLOCKED", reason="final_green_missing", seq=seq, next_ops=[])
    return None


def handle_new_launch_intent(
    queue_dir: Path,
    *,
    actor: str,
    seq: int,
    state: dict[str, Any],
    payload: dict[str, Any],
    root: Path,
    request_id: str | None = None,
    epic_id: str | None = None,
) -> dict[str, Any]:
    from .assignments import clear_participants_new_launch
    from .journal import publish_event, request_digest, utc_now_iso

    STAND_HANDLER = (
        ".cursor/tasks/9001-epic-_-workflow-stand/media/0000/tests/fixtures/test-event-handler.json"
    )
    ADMISSION = (
        ".cursor/tasks/9001-epic-_-workflow-stand/media/0000/tests/fixtures/admission-fixed.json"
    )

    if actor != "orchestrator":
        return response_envelope(status="DENIED", reason="new_launch_denied", seq=seq, next_ops=[])
    reason = payload.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        return response_envelope(
            status="BLOCKED",
            reason="new_launch_reason_required",
            seq=seq,
            next_ops=[],
        )
    if state.get("assignment"):
        return response_envelope(status="BLOCKED", reason="active_assignment", seq=seq, next_ops=["register"])
    prev = payload.get("previousLaunch") or "L1"
    if prev != state.get("launch", "L1"):
        return response_envelope(status="DENIED", reason="launch_mismatch", seq=seq, next_ops=[])
    external_port = payload.get("externalPort")
    owner_propagated = bool(payload.get("ownerDecision"))
    if not owner_propagated:
        return response_envelope(
            status="DENIED",
            reason="new_launch_denied",
            seq=seq,
            next_ops=[],
        )
    if isinstance(external_port, str):
        resolved = resolve_inside_root(root, external_port)
        if resolved and resolved.is_file():
            try:
                port_doc = json.loads(resolved.read_text(encoding="utf-8"))
                owner_propagated = owner_propagated or bool(port_doc.get("ownerDecision"))
            except (OSError, json.JSONDecodeError):
                pass
    try:
        num = int(str(prev).lstrip("L") or "0")
    except ValueError:
        num = 1
    new_launch = f"L{num + 1}"
    open_findings = list(state.get("openFindings") or state.get("findings") or [])
    budgets = dict(state.get("budgets") or {})
    launch_budgets = dict(state.get("launchBudgets") or {})
    preserved_review_index = int(budgets.get("reviewIndex") or state.get("reviewIndex") or 0)
    launch_budgets[new_launch] = {
        "attemptsConsumed": 0,
        "reviewsConducted": 0,
        "reviewIndex": preserved_review_index,
    }
    state = clear_participants_new_launch(state, new_launch)
    adm_all = dict(state.get("admissions") or {})
    for task_key, adm in list(adm_all.items()):
        if isinstance(adm, dict):
            cleaned = dict(adm)
            cleaned.pop("executorChatId", None)
            cleaned.pop("reviewerChatId", None)
            adm_all[task_key] = cleaned
    state["admissions"] = adm_all
    state.pop("blocked", None)
    state.pop("stopped", None)
    state.pop("stopReason", None)
    state["attemptsConsumed"] = 0
    state["launch"] = new_launch
    state["launchBudgets"] = launch_budgets
    state["decisions"] = open_findings
    state["openFindings"] = open_findings
    state_patch = {
        "launch": new_launch,
        "launchBudgets": launch_budgets,
        "decisions": open_findings,
        "openFindings": open_findings,
    }
    new_seq = seq + 1
    response = response_envelope(
        status="OK",
        reason="new_launch",
        seq=new_seq,
        data={
            "launch": new_launch,
            "ownerDecisionPropagated": owner_propagated,
            "openFindings": open_findings,
            "decisions": open_findings,
            "replay": False,
        },
        next_ops=[],
    )
    if request_id:
        extra = {"epic": epic_id} if epic_id else {}
        event = {
            "schema": 1,
            "seq": new_seq,
            "requestId": request_id,
            "requestDigest": request_digest("new-launch", payload, extra),
            "actor": actor,
            "timestamp": utc_now_iso(),
            "kind": "new-launch",
            "scope": {"launch": new_launch, "previousLaunch": prev},
            "handlerPath": STAND_HANDLER,
            "admissionPath": ADMISSION,
            "prevSeq": seq if seq > 0 else None,
            "result": {
                "status": "accepted",
                "launch": new_launch,
                "statePatch": state_patch,
                "openFindings": open_findings,
            },
        }
        try:
            publish_event(queue_dir, event=event, response=response)
        except OSError:
            return response_envelope(status="ERROR", reason="event_publish_failed", seq=seq, next_ops=[])
    state["seq"] = new_seq
    save_state(queue_dir, state)
    return response


def clear_blocked_on_resume(
    state: dict[str, Any],
    task_id: str | None,
    *,
    payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    blocked = state.get("blocked")
    if not isinstance(blocked, dict):
        return state
    if task_id and blocked.get("task") != task_id:
        return state
    task = str(blocked.get("task") or "")
    adm = _admissions(state, task)
    cleared = False
    if blocked.get("resumeWhen") == "external_done" and adm.get("externalDone"):
        cleared = True
    external_ids = (payload or {}).get("externalIds")
    if (
        not cleared
        and isinstance(external_ids, dict)
        and external_ids
        and blocked.get("reason") in {"external_call_unknown", "blocked"}
    ):
        evidence = blocked.get("evidence") if isinstance(blocked.get("evidence"), dict) else {}
        chat_from_block = evidence.get("chatId")
        if chat_from_block and any(str(v) == str(chat_from_block) for v in external_ids.values()):
            cleared = True
    if cleared:
        state = dict(state)
        state.pop("blocked", None)
        if state.get("stopReason") == "infra_repeat":
            state.pop("stopped", None)
            state.pop("stopReason", None)
            state.pop("infraFailures", None)
    return state
