"""Помощники TESTS WF-15: жизненный цикл назначений через публичный CLI."""

from __future__ import annotations

import copy
import hashlib
import importlib.util
import json
import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from w01_support import (
    DEFAULT_CAPABILITIES,
    REPO_ROOT,
    WORKFLOW_PY,
    assert_exit_matches_status,
    assert_response_envelope,
    parse_cli_envelope,
)
from w02_support import (
    STAND_EPIC_DIR,
    STAND_EPIC_SLUG,
    load_fixture as load_w02_fixture,
    minimal_plan,
    parse_yaml_front_matter,
    yaml_step,
    yaml_task_root,
)
from w03_support import empty_queue_state, queue_seq
from w04_support import guard_transition_cli
from w05_support import W05Stand, default_next_payload, load_fixture as load_w05_fixture

W15_FIXTURES = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0015-task-_-cli-lifecycle"
    / "media"
    / "0000"
    / "tests"
    / "fixtures"
)

EPIC_9002_SLUG = "9002-epic-_-workflow-stand-alt"
EPIC_9002_DIR = f".cursor/tasks/{EPIC_9002_SLUG}"
W15_LIFECYCLE_CLI_OPS = frozenset({"review", "return", "block"})


def task_slugs_for_workflow(workflow: str) -> dict[str, str]:
    wf = workflow.lower()
    return {
        "lifecycle": f"0001-task-_-lifecycle-{wf}",
        "plain": f"0001-task-_-plain-{wf}",
        "custom": f"0001-task-_-analytics-{wf}",
    }


def slug_tail(slug: str) -> str:
    marker = "-task-_-"
    return slug.split(marker, 1)[-1] if marker in slug else slug


def assert_task_path_matches_slug(path: str, slug: str) -> None:
    tail = slug_tail(slug)
    if f"task-_-{tail}" not in path:
        raise AssertionError(f"ожидался фрагмент task-_-{tail!r} в пути задачи {path!r}")


def return_payload_for_finding(
    *,
    finding_id: str,
    assignment: str,
    revision: str,
    affected: list[str] | None = None,
    reason: str = "accepted_test_defect",
) -> dict[str, Any]:
    return {
        "reason": reason,
        "affected": affected or ["0100"],
        "evidence": {
            "findingId": finding_id,
            "assignment": assignment,
            "revision": revision,
        },
    }
REVISION_DEFAULT = "stand-admission-v1"
DECISION_NAME = "admission-decision.json"

W90_TEST_FILES = (
    "tests/W90-01.md",
    "tests/W90-01-push-true.md",
    "tests/W90-02.md",
    "tests/W90-02-contradict.md",
    "tests/W90-02-actor-same.md",
    "tests/W90-02-actor-other.md",
)


def load_fixture(name: str) -> dict[str, Any]:
    path = W15_FIXTURES / name
    if not path.is_file():
        raise AssertionError(f"нет фикстуры {name!r} в {W15_FIXTURES}")
    return json.loads(path.read_text(encoding="utf-8"))


def selection_id_for_tests_step(stand: W05Stand, task_root: str) -> str:
    task_dir = str(Path(task_root).parent)
    plan_path = f"{task_dir}/plan.json"
    if not (stand.root / plan_path).is_file():
        raise AssertionError(f"нет plan.json у задачи {task_root!r}")
    plan = json.loads(stand.read_text(plan_path))
    for step in plan.get("steps") or []:
        if step.get("file") == "0100-tests.md":
            picks = step.get("selections") or []
            if picks:
                return str(picks[0])
    raise AssertionError(f"в plan.json нет selection для 0100-tests.md ({task_root})")


def selection_case_keys(selection_id: str) -> list[str]:
    if selection_id == "SEL-W90-02":
        pairs = (("W90-02", "base"), ("W90-02", "contradict"))
    else:
        pairs = (("W90-01", "base"), ("W90-01", "push-true"))
    return sorted(f"{case_id}|{variant}|P(02)|1" for case_id, variant in pairs)


W90_EXEC_ROOT = "test/fixtures/w15-w90-exec"


def _w90_execution_case_defs(selection_id: str) -> list[dict[str, Any]]:
    if selection_id == "SEL-W90-02":
        rows = (
            ("W90-02", "base", "[W90-02] base"),
            ("W90-02", "contradict", "[W90-02] contradict"),
        )
    else:
        rows = (
            ("W90-01", "base", "[W90-01] base"),
            ("W90-01", "push-true", "[W90-01] push-true"),
        )
    cases: list[dict[str, Any]] = []
    for case_id, variant, full_name in rows:
        slug = case_id.lower().replace("-", "")
        rel = f"{W90_EXEC_ROOT}/{slug}-{variant}.test.mjs"
        cases.append(
            {
                "path": rel,
                "fullName": full_name,
                "id": case_id,
                "variant": variant,
                "profile": "P(02)",
                "repeat": 1,
                "level": "module",
                "timeout": 30,
            }
        )
    return cases


def materialize_w90_execution_tree(stand: W15Stand) -> None:
    dev_dst = stand.root / "dev"
    if not dev_dst.exists():
        shutil.copytree(
            REPO_ROOT / "dev",
            dev_dst,
            ignore=shutil.ignore_patterns("artifacts", "node_modules", "__pycache__"),
        )
    unit_dst = stand.root / "test" / "unit"
    if not unit_dst.exists() and (REPO_ROOT / "test" / "unit").is_dir():
        unit_dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(REPO_ROOT / "test" / "unit", unit_dst)
    for selection_id in ("SEL-W90-01", "SEL-W90-02"):
        for case in _w90_execution_case_defs(selection_id):
            path = stand.root / case["path"]
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(
                f"// plan-timeout: {int(case['timeout'])}\n"
                f"// plan-variant: {case['variant']}\n"
                f"// plan-profile: {case['profile']}\n"
                f"// plan-level: {case['level']}\n"
                'import test from "node:test";\n'
                'import { mkdirSync, writeFileSync } from "node:fs";\n'
                'import path from "node:path";\n'
                f"test({json.dumps(case['fullName'])}, () => {{\n"
                "  const dir = process.env.F_LOGIC_PLAN_MARKER_DIR;\n"
                "  if (dir) {\n"
                "    mkdirSync(dir, { recursive: true });\n"
                f'    writeFileSync(path.join(dir, {json.dumps(case["id"] + "-" + case["variant"] + ".marker")}), "ran\\n");\n'
                "  }\n"
                "});\n",
                encoding="utf-8",
            )


def materialize_w90_assignment_plans(stand: W15Stand, task_root: str) -> None:
    task_dir = str(Path(task_root).parent)
    plan_path = f"{task_dir}/plan.json"
    if not (stand.root / plan_path).is_file():
        raise AssertionError(f"нет plan.json у задачи {task_root!r}")
    task_plan = json.loads(stand.read_text(plan_path))
    selections = []
    for selection_id in ("SEL-W90-01", "SEL-W90-02"):
        cases = _w90_execution_case_defs(selection_id)
        rel = f"{task_dir}/media/0000/tests/fixtures/{selection_id.lower()}.json"
        stand.write_text(
            rel,
            json.dumps(
                {
                    "schema": 1,
                    "selectionId": selection_id,
                    "profile": "P(02)",
                    "timeout": 180,
                    "cases": cases,
                },
                ensure_ascii=False,
                indent=2,
                sort_keys=True,
            )
            + "\n",
        )
        selections.append(
            {
                "id": selection_id,
                "scope": "step",
                "profile": "P(02)",
                "timeout": 180,
                "planPath": rel,
                "cases": [{"id": item["id"], "variant": item["variant"]} for item in cases],
            }
        )
    task_plan["selections"] = selections
    stand.write_text(plan_path, json.dumps(task_plan, ensure_ascii=False, indent=2, sort_keys=True) + "\n")


def run_assigned_selection_evidence(
    stand: W15Stand,
    *,
    task_root: str,
    task_num: str,
    selection_id: str,
    phase: str,
    variant_id: str,
) -> tuple[str, str, dict[str, Any]]:
    materialize_w90_execution_tree(stand)
    materialize_w90_assignment_plans(stand, task_root)
    run_id = f"w15-{variant_id}-{phase.lower()}"
    events_rel = f".cursor/{variant_id}-assigned-events.jsonl"
    results_rel = f".cursor/{variant_id}-assigned-results.json"
    log_rel = f".cursor/{variant_id}-assigned.log"
    for rel in (events_rel, results_rel):
        (stand.root / rel).parent.mkdir(parents=True, exist_ok=True)
    test_resp = stand.run_op(
        "test",
        {
            "selectionId": selection_id,
            "scope": "step",
            "phase": phase,
            "eventsPath": events_rel,
            "resultsPath": results_rel,
            "runId": run_id,
        },
        actor="executor",
        task=task_num,
        request_id=f"{variant_id}-assigned-test",
        expected_seq=queue_seq(stand),
    )
    assert_cli(stand, test_resp, variant_id=f"{variant_id}-assigned-test", op="test")
    if test_resp.get("status") != "OK":
        raise AssertionError(
            f"{variant_id}: назначенный test неуспешен, отчёт не синтезируется: {test_resp!r}"
        )
    proc = stand.last_proc
    log_body = ""
    if proc is not None:
        log_body = (proc.stderr or "") + "\n" + (proc.stdout or "")
    stand.write_text(log_rel, log_body or "assigned-test\n")
    results_path = stand.root / results_rel
    ev_path = stand.root / events_rel
    if not results_path.is_file() or not ev_path.is_file():
        raise AssertionError(f"{variant_id}: CLI не выдал results/events назначенного test")
    report = json.loads(results_path.read_text(encoding="utf-8"))
    digest = hashlib.sha256(results_path.read_bytes()).hexdigest()
    evidence = {
        "resultsPath": results_rel,
        "digest": digest,
        "eventsPath": events_rel,
        "runId": (test_resp.get("data") or {}).get("runId") or run_id,
        "finishedKeys": report.get("finishedKeys") or [],
        "selectionId": selection_id,
    }
    return results_rel, digest, evidence


def agreed_results_report(
    *,
    selection_id: str,
    phase: str,
    results_rel: str,
    outcome: str = "PASS",
) -> dict[str, Any]:
    keys = selection_case_keys(selection_id)
    return {
        "schema": 1,
        "revision": REVISION_DEFAULT,
        "runId": f"w15-{selection_id.lower()}-{phase.lower()}",
        "selectionId": selection_id,
        "profile": "P(02)",
        "command": "stand-agreed-result",
        "deadlines": {"plan": 180, "outer": 600},
        "attempt": 1,
        "assignedKeys": keys,
        "discoveredKeys": list(keys),
        "finishedKeys": list(keys),
        "terminal": {"outcome": outcome, "exitCode": 0 if outcome == "PASS" else 1},
        "counters": {"assigned": len(keys), "discovered": len(keys), "finished": len(keys)},
        "outcomes": {key: outcome for key in keys},
        "digest": None,
        "proofPaths": {"events": None, "results": results_rel, "log": None},
    }


def light_manual_evidence(*, variant_id: str, rel: str) -> dict[str, Any]:
    return {
        "schema": 1,
        "kind": "manual",
        "id": "W90-01",
        "expected": "LIGHT manual confirmed",
        "observed": "LIGHT manual confirmed",
        "role": "executor",
        "revision": REVISION_DEFAULT,
        "path": rel,
        "observation": f"{variant_id}: LIGHT manual confirmed",
    }


def review_finding(
    *,
    finding_id: str,
    origin: str,
    severity: str,
    requirement: str,
    location: str,
    state: str = "OPEN",
    missed_proof: dict[str, Any] | None = None,
) -> dict[str, Any]:
    finding = {
        "id": finding_id,
        "origin": origin,
        "severity": severity,
        "requirement": requirement,
        "location": location,
        "state": state,
    }
    if missed_proof is not None:
        finding["missedProof"] = missed_proof
    return finding


def full_review_summary(
    *,
    task: str,
    data: dict[str, Any],
    verdict: str = "PASS",
    findings: list[dict[str, Any]] | None = None,
    review_index: int = 1,
    phase: str | None = None,
) -> dict[str, Any]:
    summary = dict(load_fixture("review-summary-pass.json"))
    findings = list(findings or [])
    summary.update(
        {
            "task": task,
            "phase": phase or data.get("phase") or "TESTS",
            "launch": data.get("launch") or "L1",
            "assignment": data.get("assignment"),
            "executorId": data.get("executorId") or "composer-2.5",
            "reviewerId": data.get("modelId") or "grok",
            "attempt": int(data.get("attempt") or 1),
            "reviewIndex": review_index,
            "revision": data.get("revision") or REVISION_DEFAULT,
            "verdict": verdict,
            "findings": findings,
        }
    )
    if verdict != "PASS":
        summary["counts"] = {
            "BLOCKER": sum(1 for item in findings if item.get("severity") == "BLOCKER"),
            "MAJOR": sum(1 for item in findings if item.get("severity") == "MAJOR"),
            "MINOR": 0,
            "SUGGESTION": 0,
        }
        if summary["counts"]["BLOCKER"] == 0 and summary["counts"]["MAJOR"] == 0:
            summary["counts"]["BLOCKER"] = 1
    return summary


def recorded_transfer_state(state: dict[str, Any]) -> Any:
    for key in ("decisions", "openFindings", "findings"):
        value = state.get(key)
        if value:
            return value
    return state.get("decisions") or state.get("openFindings") or []


def known_workflow_ops() -> frozenset[str]:
    spec = importlib.util.spec_from_file_location("workflow_cli_ops", WORKFLOW_PY)
    if spec is None or spec.loader is None:
        return frozenset()
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return frozenset(getattr(mod, "KNOWN_OPS", ()))


def task_num_from_root(task_root: str) -> str:
    for part in Path(task_root).parts:
        if len(part) >= 4 and part[:4].isdigit() and "-task-" in part:
            return part[:4]
    return "0001"


def epic_id_from_task_root(task_root: str) -> str:
    for part in Path(task_root).parts:
        if part.startswith("9002-"):
            return "9002"
        if part.startswith("9001-"):
            return "9001"
    return "9001"


def epic_dir_for(epic_id: str) -> str:
    return EPIC_9002_DIR if epic_id == "9002" else STAND_EPIC_DIR


def events_rel(epic_id: str = "9001") -> str:
    return f"{epic_dir_for(epic_id)}/media/queue/events"


def state_rel(epic_id: str = "9001") -> str:
    return f"{epic_dir_for(epic_id)}/media/queue/state.json"


def decision_rel(epic_id: str = "9001") -> str:
    return f"{epic_dir_for(epic_id)}/media/0000/tests/fixtures/{DECISION_NAME}"


def task_yaml_status(stand: W15Stand, rel: str) -> str:
    meta = parse_yaml_front_matter(stand.read_text(rel))
    return str(meta.get("status") or "")


def journal_event_kinds(stand: W15Stand, *, epic_id: str = "9001") -> list[str]:
    events_dir = stand.root / events_rel(epic_id)
    if not events_dir.is_dir():
        return []
    kinds: list[str] = []
    for path in sorted(events_dir.glob("*.json")):
        try:
            body = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        kind = body.get("kind")
        if isinstance(kind, str):
            kinds.append(kind)
    return kinds


def count_epic_events(stand: W15Stand, *, epic_id: str = "9001") -> int:
    events_dir = stand.root / events_rel(epic_id)
    if not events_dir.is_dir():
        return 0
    return sum(1 for p in events_dir.iterdir() if p.is_file() and p.suffix == ".json")


def load_epic_state(stand: W15Stand, *, epic_id: str = "9001") -> dict[str, Any]:
    rel = state_rel(epic_id)
    if not (stand.root / rel).is_file():
        return {}
    return json.loads(stand.read_text(rel))


def snapshot_paths(stand: W15Stand, task_root: str, *, epic_id: str = "9001") -> dict[str, bytes]:
    rels = [task_root, state_rel(epic_id)]
    out: dict[str, bytes] = {}
    for rel in rels:
        path = stand.root / rel
        if path.is_file():
            out[rel] = path.read_bytes()
    events_dir = stand.root / events_rel(epic_id)
    if events_dir.is_dir():
        for path in sorted(events_dir.glob("*.json")):
            rel = path.relative_to(stand.root).as_posix()
            out[rel] = path.read_bytes()
    return out


def file_sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def assert_cli(stand: W15Stand, response: dict[str, Any], *, variant_id: str, op: str) -> dict[str, Any]:
    guard_transition_cli(response, variant_id=variant_id, op=op)
    assert_response_envelope(response)
    if stand.last_proc is None:
        raise AssertionError(f"{variant_id}: нет процесса CLI для {op}")
    assert_exit_matches_status(response, stand.last_proc.returncode)
    return response


def budget_view(stand: W15Stand, *, epic_id: str = "9001") -> dict[str, Any]:
    state = load_epic_state(stand, epic_id=epic_id)
    budgets = state.get("budgets") if isinstance(state.get("budgets"), dict) else {}
    return {
        "reviewsConducted": int(budgets.get("reviewsConducted") or state.get("reviewsConducted") or 0),
        "attemptsConsumed": int(budgets.get("attemptsConsumed") or state.get("attemptsConsumed") or 0),
        "reviewIndex": int(budgets.get("reviewIndex") or state.get("reviewIndex") or 0),
        "stopped": bool(budgets.get("stopped") or state.get("stopped")),
        "launch": state.get("launch"),
        "seq": int(state.get("seq") or 0),
    }


def assert_review_pass_effect(
    stand: W15Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    task_root: str,
) -> None:
    assert_cli(stand, response, variant_id=variant_id, op="review")
    if response.get("status") != "OK":
        raise AssertionError(f"{variant_id}: ожидался OK review: {response!r}")
    kinds = journal_event_kinds(stand)
    if "review" not in kinds:
        raise AssertionError(f"{variant_id}: в журнале нет события review, виды={kinds!r}")
    state = load_epic_state(stand)
    admissions = (state.get("admissions") or {}).get(task_num_from_root(task_root)) or {}
    passed = bool(
        admissions.get("testsReviewPass")
        or admissions.get("implementationReviewPass")
        or admissions.get("combinedReviewPass")
    )
    if not passed:
        raise AssertionError(
            f"{variant_id}: PASS не записан в admissions/журнал, ответ сам по себе недостаточен: {response!r} state={admissions!r}"
        )


def assert_no_review_pass(stand: W15Stand, task_root: str, *, variant_id: str) -> None:
    state = load_epic_state(stand)
    admissions = (state.get("admissions") or {}).get(task_num_from_root(task_root)) or {}
    if admissions.get("testsReviewPass") or admissions.get("implementationReviewPass") or admissions.get("combinedReviewPass"):
        raise AssertionError(f"{variant_id}: отказ review записал PASS: {admissions!r}")


def assert_cli_op_implemented(op: str, *, variant_id: str) -> None:
    if op not in known_workflow_ops():
        raise AssertionError(f"{variant_id}: операция {op!r} не подключена в workflow.py (аудит B1)")


def invoke_unknown_or_missing(stand: W15Stand, op: str, payload: dict[str, Any], *, request_id: str) -> dict[str, Any]:
    return stand.run_op(
        op,
        payload,
        actor="orchestrator",
        request_id=request_id,
        expected_seq=queue_seq(stand),
    )


def assert_approve_observed_effect(
    stand: W15Stand,
    task_root: str,
    response: dict[str, Any],
    *,
    variant_id: str,
    epic_id: str | None = None,
) -> None:
    epic_id = epic_id or epic_id_from_task_root(task_root)
    guard_transition_cli(response, variant_id=variant_id, op="approve")
    assert_response_envelope(response)
    if response.get("status") != "OK":
        raise AssertionError(f"{variant_id}: ожидался OK approve: {response!r}")
    status = task_yaml_status(stand, task_root)
    if status != "planned":
        raise AssertionError(f"{variant_id}: после approve задача остаётся {status!r}, нужен planned")
    kinds = journal_event_kinds(stand, epic_id=epic_id)
    if "approve" not in kinds:
        raise AssertionError(f"{variant_id}: в журнале нет события approve, виды={kinds!r}")
    data = response.get("data") or {}
    digest = data.get("decisionDigest") or data.get("digest") or data.get("revision")
    if not digest:
        raise AssertionError(f"{variant_id}: ответ approve без digest решения: {data!r}")


def assert_ok_without_approve_effect(
    response: dict[str, Any],
    stand: W15Stand,
    task_root: str,
    *,
    variant_id: str,
) -> None:
    try:
        assert_approve_observed_effect(stand, task_root, response, variant_id=variant_id)
    except AssertionError:
        return
    raise AssertionError(f"{variant_id}: фиктивный OK без эффекта не отклонён наблюдателем")


def assert_register_reserve_occupied(
    stand: W15Stand,
    *,
    variant_id: str,
    assignment_before: str,
    epic_id: str = "9001",
) -> None:
    state = load_epic_state(stand, epic_id=epic_id)
    reserved = state.get("activePackage") or state.get("assignment")
    if not reserved:
        raise AssertionError(
            f"{variant_id}: резерв снят после register (ожидался занятый резерв {assignment_before!r})"
        )
    wait = stand.next(
        request_id=f"{variant_id}-wait",
        extra_payload=default_next_payload(),
        epic=epic_id,
    )
    if wait.get("status") != "WAIT":
        raise AssertionError(f"{variant_id}: повторный next должен дать WAIT: {wait!r}")
    data = wait.get("data") or {}
    if data.get("assignment") and data.get("assignment") != assignment_before:
        raise AssertionError(f"{variant_id}: WAIT с другим assignment {data!r}")


def run_approve_effect_paired_control(variant_id: str) -> None:
    stand = W15Stand()
    try:
        path = stand.materialize_draft_task("STRICT")
        fake_ok = {
            "schema": 1,
            "seq": 1,
            "status": "OK",
            "action": "NONE",
            "reason": "accepted",
            "data": {"digest": "a" * 64, "replay": False},
            "next": [],
        }
        try:
            assert_approve_observed_effect(stand, path, fake_ok, variant_id=f"{variant_id}-fake")
        except AssertionError:
            planned = stand.read_text(path).replace("status: draft", "status: planned", 1)
            stand.write_text(path, planned)
            events = stand.root / events_rel("9001")
            events.mkdir(parents=True, exist_ok=True)
            (events / "0001-approve.json").write_text(
                json.dumps({"schema": 1, "seq": 1, "kind": "approve", "requestId": "sens"}, sort_keys=True)
                + "\n",
                encoding="utf-8",
            )
            good = {
                "schema": 1,
                "seq": 1,
                "status": "OK",
                "action": "NONE",
                "reason": "accepted",
                "data": {"digest": "a" * 64},
                "next": [],
            }
            assert_approve_observed_effect(stand, path, good, variant_id=f"{variant_id}-good")
            return
        raise AssertionError(f"{variant_id}: фиктивный OK без planned не отклонён")
    finally:
        stand.close()


def run_register_reserve_paired_control(variant_id: str) -> None:
    occupied = {"assignment": "A1", "activePackage": {"assignment": "A1"}}
    empty = {"assignment": None, "activePackage": None}
    if bool(occupied.get("activePackage") or occupied.get("assignment")) == bool(
        empty.get("activePackage") or empty.get("assignment")
    ):
        raise AssertionError(f"{variant_id}: парный контроль резерва не различает состояния")
    if not (occupied.get("activePackage") or occupied.get("assignment")):
        raise AssertionError(f"{variant_id}: занятый резерв не распознан")
    if empty.get("activePackage") or empty.get("assignment"):
        raise AssertionError(f"{variant_id}: пустой резерв ошибочно принят")


def run_slug_naming_paired_control(variant_id: str) -> None:
    """CLI: после submit REVIEW_COMBINED; без submit — не reviewer."""
    print(f"SUBTEST {variant_id}", flush=True)

    def after_submit_phase(workflow: str, *, slug: str, vid: str) -> tuple[str | None, str | None]:
        stand = W15Stand()
        try:
            path, task = stand.create_draft_task(
                workflow,
                slug=slug,
                request_id=f"{vid}-create",
            )
            stand.validate_task(path, request_id=f"{vid}-val")
            stand.senior_approve(path, request_id=f"{vid}-appr")
            nxt = stand.next(request_id=f"{vid}-n1", extra_payload=default_next_payload())
            assert_cli(stand, nxt, variant_id=f"{vid}-n1", op="next")
            pkg = nxt.get("data") or {}
            stand.register(
                task=task,
                actor="orchestrator",
                payload={
                    "agentId": "ex",
                    "chatId": pkg.get("chatId") or "C-sens",
                    "modelId": pkg.get("modelId"),
                    "role": pkg.get("role"),
                },
                request_id=f"{vid}-reg",
            )
            step_path = path.replace(path.split("/")[-1], "0100-tests.md")
            stand.run_op(
                "step-start",
                {"step": "0100", "path": step_path},
                actor="executor",
                task=task,
                step="0100",
                request_id=f"{vid}-start",
                expected_seq=queue_seq(stand),
            )
            if workflow == "LIGHT":
                rel = f".cursor/{vid}-light.json"
                evidence = light_manual_evidence(variant_id=vid, rel=rel)
                digest = stand.write_submit_result(rel, evidence)
            else:
                rel, digest, evidence = run_assigned_selection_evidence(
                    stand,
                    task_root=path,
                    task_num=task,
                    selection_id="SEL-W90-01",
                    phase="TESTS",
                    variant_id=vid,
                )
            stand.run_op(
                "step-complete",
                {"step": "0100", "path": step_path, "evidence": evidence},
                actor="executor",
                task=task,
                step="0100",
                request_id=f"{vid}-done",
                expected_seq=queue_seq(stand),
            )
            sub = stand.run_op(
                "submit",
                {"resultPath": rel, "digest": digest},
                actor="orchestrator",
                request_id=f"{vid}-sub",
                expected_seq=queue_seq(stand),
            )
            assert_cli(stand, sub, variant_id=f"{vid}-sub", op="submit")
            rev = stand.next(request_id=f"{vid}-next2", extra_payload=default_next_payload())
            assert_cli(stand, rev, variant_id=f"{vid}-next2", op="next")
            data = rev.get("data") or {}
            return data.get("phase"), data.get("role")
        finally:
            stand.close()

    slug_l = task_slugs_for_workflow("STANDARD")["lifecycle"]
    with_evidence = after_submit_phase("STANDARD", slug=slug_l, vid=f"{variant_id}-full")
    without = W15Stand()
    try:
        slug_name = slug_l
        path, task = without.create_draft_task(
            "STANDARD", slug=slug_name, request_id=f"{variant_id}-short-create"
        )
        without.validate_task(path, request_id=f"{variant_id}-short-val")
        without.senior_approve(path, request_id=f"{variant_id}-short-appr")
        nxt = without.next(request_id=f"{variant_id}-short-n1", extra_payload=default_next_payload())
        assert_cli(without, nxt, variant_id=f"{variant_id}-short-n1", op="next")
        pkg = nxt.get("data") or {}
        without.register(
            task=task,
            actor="orchestrator",
            payload={
                "agentId": "ex",
                "chatId": pkg.get("chatId") or "C-sens",
                "modelId": pkg.get("modelId"),
                "role": pkg.get("role"),
            },
            request_id=f"{variant_id}-short-reg",
        )
        step_path = path.replace(path.split("/")[-1], "0100-tests.md")
        without.run_op(
            "step-start",
            {"step": "0100", "path": step_path},
            actor="executor",
            task=task,
            step="0100",
            request_id=f"{variant_id}-short-start",
            expected_seq=queue_seq(without),
        )
        premature = without.next(
            request_id=f"{variant_id}-short-next2", extra_payload=default_next_payload()
        )
        assert_cli(without, premature, variant_id=f"{variant_id}-short-next2", op="next")
        pdata = premature.get("data") or {}
        no_submit = (pdata.get("phase"), pdata.get("role"))
    finally:
        without.close()

    if with_evidence == no_submit:
        raise AssertionError(
            f"{variant_id}: submit и отсутствие submit дают одинаковую фазу/роль {with_evidence!r}"
        )
    phase_ok, role_ok = with_evidence
    if phase_ok != "REVIEW_COMBINED" or role_ok != "reviewer":
        raise AssertionError(
            f"{variant_id}: база после submit ожидала REVIEW_COMBINED/reviewer, факт {with_evidence!r}"
        )
    if no_submit == ("REVIEW_COMBINED", "reviewer"):
        raise AssertionError(f"{variant_id}: дефектный вариант без submit ошибочно получил reviewer")


def run_lifecycle_ops_paired_control(variant_id: str) -> None:
    ops = known_workflow_ops()
    missing = [op for op in sorted(W15_LIFECYCLE_CLI_OPS) if op not in ops]
    present = [op for op in sorted(W15_LIFECYCLE_CLI_OPS) if op in ops]
    if missing and present and set(missing) == set(present):
        raise AssertionError(f"{variant_id}: контроль операций не различает наличие")
    for op in missing:
        try:
            assert_cli_op_implemented(op, variant_id=f"{variant_id}-{op}")
        except AssertionError:
            continue
        raise AssertionError(f"{variant_id}: отсутствие {op} не обнаружено")


def plan_for_task_dir(task_dir: str, *, task_id: str) -> dict[str, Any]:
    plan = copy.deepcopy(minimal_plan(task_id=task_id))
    plan["writeScope"] = [f"{task_dir}/"]
    return plan


class W15Stand(W05Stand):
    def register(self, *, task, actor, payload, request_id):
        response = super().register(task=task, actor=actor, payload=payload, request_id=request_id)
        if response.get("status") == "OK" and payload.get("agentId") and payload.get("role"):
            participants = self.__dict__.setdefault("_registered_roles", {})
            participants[task, payload["role"]] = payload["agentId"]
        return response

    def run_op(self, op: str, payload: dict[str, Any], **kwargs: Any) -> dict[str, Any]:
        if op != "test":
            return super().run_op(op, payload, **kwargs)
        if not WORKFLOW_PY.is_file():
            return {
                "schema": 1,
                "status": "ERROR",
                "reason": "workflow_entry_missing",
                "data": {},
                "next": [],
            }
        request: dict[str, Any] = {
            "schema": 1,
            "epic": kwargs.get("epic", "9001"),
            "actor": kwargs.get("actor", "orchestrator"),
            "requestId": kwargs.get("request_id") or f"w15-{op}-{self._req_counter}",
            "expectedSeq": kwargs.get("expected_seq", 0),
            "payload": payload,
        }
        self._req_counter += 1
        if kwargs.get("task") is not None:
            request["task"] = kwargs.get("task")
        if kwargs.get("step") is not None:
            request["step"] = kwargs.get("step")
        req_path = self.root / ".cursor/w15-request.json"
        req_path.write_text(json.dumps(request, ensure_ascii=False), encoding="utf-8")
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), op, "--request", ".cursor/w15-request.json"],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=240,
        )
        self.last_proc = proc
        parsed = parse_cli_envelope(proc.stdout)
        if parsed is not None:
            return parsed
        return {
            "schema": 1,
            "status": "ERROR",
            "reason": "workflow_cli_failed",
            "data": {"stderr": (proc.stderr or "")[-2000:]},
            "next": [],
        }

    def materialize_epic_queue_shell(self) -> None:
        super().materialize_epic_queue_shell()
        self.write_text(
            f"{STAND_EPIC_DIR}/0000-stand.md",
            "---\n"
            "type: epic\n"
            "status: draft\n"
            "priority: high\n"
            "created: 2026-12-24\n"
            "updated: 2026-12-24\n"
            "module: workflow-stand\n"
            "---\n\n"
            "# Stand epic 9001\n",
        )
        self._copy_w15_fixtures(STAND_EPIC_DIR)

    def _copy_w15_fixtures(self, epic_dir: str) -> None:
        fixtures = self.root / epic_dir / "media" / "0000" / "tests" / "fixtures"
        fixtures.mkdir(parents=True, exist_ok=True)
        for name in (
            "admission-decision.json",
            "admission-fixed.json",
            "requirements-stand.json",
            "decision-valid.json",
            "workflow-base.json",
            "review-summary-pass.json",
        ):
            src = W15_FIXTURES / name
            if src.is_file():
                self.write_text(f"{epic_dir}/media/0000/tests/fixtures/{name}", src.read_text(encoding="utf-8"))

    def materialize_second_epic(self) -> str:
        (self.root / EPIC_9002_DIR).mkdir(parents=True, exist_ok=True)
        self.write_text(
            f"{EPIC_9002_DIR}/0000-stand-alt.md",
            "---\n"
            "type: epic\n"
            "status: draft\n"
            "priority: high\n"
            "created: 2026-12-24\n"
            "updated: 2026-12-24\n"
            "module: workflow-stand\n"
            "---\n\n"
            "# Stand epic 9002\n",
        )
        queue = f"{EPIC_9002_DIR}/media/queue"
        (self.root / queue / "events").mkdir(parents=True, exist_ok=True)
        self.write_text(f"{queue}/state.json", json.dumps(empty_queue_state(), indent=2, sort_keys=True) + "\n")
        self._copy_w15_fixtures(EPIC_9002_DIR)
        return EPIC_9002_DIR

    def materialize_draft_task(
        self,
        workflow: str,
        *,
        task_num: str = "0001",
        status: str = "draft",
        epic_dir: str = STAND_EPIC_DIR,
    ) -> str:
        if epic_dir == STAND_EPIC_DIR:
            self.materialize_epic_queue_shell()
        task_slug = f"{task_num}-task-_-lifecycle-{workflow.lower()}"
        task_dir = f"{epic_dir}/{task_slug}"
        (self.root / task_dir / "tests").mkdir(parents=True, exist_ok=True)
        (self.root / task_dir / ".cursor").mkdir(parents=True, exist_ok=True)
        task_root = f"{task_dir}/0000-sample.md"
        epic_slug = Path(epic_dir).name
        parent_name = "0000-stand-alt.md" if epic_slug.startswith("9002") else "0000-stand.md"
        root_yaml = yaml_task_root(workflow=workflow, status=status).replace(
            f"parent: ../{STAND_EPIC_SLUG}/0000-stand.md",
            f"parent: ../{epic_slug}/{parent_name}",
        )
        self.write_text(task_root, root_yaml)
        self.write_text(f"{task_dir}/0100-tests.md", yaml_step())
        self.write_text(f"{task_dir}/0200-core.md", yaml_step().replace("TESTS", "Core"))
        for rel in W90_TEST_FILES:
            self.write_text(f"{task_dir}/{rel}", f"# {Path(rel).stem}\n")
        self.write_text(
            f"{task_dir}/plan.json",
            json.dumps(plan_for_task_dir(task_dir, task_id=task_num), ensure_ascii=False, indent=2, sort_keys=True)
            + "\n",
        )
        req = load_w02_fixture("requirements-stand.json")
        self.write_text(
            f"{task_dir}/.cursor/requirements-stand.json",
            json.dumps(req, ensure_ascii=False, indent=2) + "\n",
        )
        epic_root_md = (
            f"{epic_dir}/0000-stand-alt.md" if epic_dir.endswith(EPIC_9002_SLUG) else f"{epic_dir}/0000-stand.md"
        )
        epic_map = self.read_text(epic_root_md) if (self.root / epic_root_md).is_file() else ""
        link = f"- [ ] [{task_num}. LC](./{task_slug}/0000-sample.md)"
        if epic_map and task_slug not in epic_map:
            self.write_text(epic_root_md, epic_map.rstrip() + f"\n{link}\n")
        return task_root

    def materialize_two_drafts_reverse_map(self, workflow: str = "STRICT") -> tuple[str, str]:
        first = self.materialize_draft_task(workflow, task_num="0002")
        second = self.materialize_draft_task(workflow, task_num="0001")
        epic_md = self.read_text(f"{STAND_EPIC_DIR}/0000-stand.md")
        lines = [ln for ln in epic_md.splitlines() if "0001-task" in ln or "0002-task" in ln]
        others = [ln for ln in epic_md.splitlines() if ln not in lines]
        body = "\n".join(others).rstrip() + "\n" + "\n".join(reversed(lines)) + "\n"
        self.write_text(f"{STAND_EPIC_DIR}/0000-stand.md", body)
        return first, second

    def config_read(self, *, request_id: str) -> dict[str, Any]:
        return self.run_op(
            "config",
            {"configPath": ".cursor/workflow.json", "capabilities": DEFAULT_CAPABILITIES},
            actor="owner",
            epic=None,
            request_id=request_id,
            expected_seq=0,
        )

    def create_draft_task(
        self,
        workflow: str,
        *,
        slug: str,
        request_id: str,
        epic_dir: str = STAND_EPIC_DIR,
    ) -> tuple[str, str]:
        if epic_dir == STAND_EPIC_DIR:
            self.materialize_epic_queue_shell()
        parent_name = "0000-stand-alt.md" if epic_dir.endswith(EPIC_9002_SLUG) else "0000-stand.md"
        parent = f"{epic_dir}/{parent_name}"
        resp = self.run_op(
            "create",
            {
                "author": "author",
                "kind": "task",
                "slug": slug,
                "parent": parent,
                "template": "task",
                "fields": {"workflow": workflow},
            },
            actor="author",
            epic=None,
            request_id=request_id,
            expected_seq=0,
        )
        assert_cli(self, resp, variant_id=request_id, op="create")
        if resp.get("status") != "OK":
            raise AssertionError(f"{request_id}: create не создал draft: {resp!r}")
        paths = (resp.get("data") or {}).get("paths") or []
        roots = [p for p in paths if "/0000-" in str(p)]
        if not roots:
            raise AssertionError(f"{request_id}: create без корня задачи: {resp!r}")
        path = str(roots[0])
        return path, task_num_from_root(path)

    def remove_etalon(self, task_root: str) -> None:
        task_dir = str(Path(task_root).parent)
        for rel in (
            f"{task_dir}/.cursor/requirements-stand.json",
            f"{task_dir}/requirements.json",
            f"{epic_dir_for(epic_id_from_task_root(task_root))}/requirements.json",
            f"{epic_dir_for(epic_id_from_task_root(task_root))}/media/0000/tests/fixtures/requirements-stand.json",
        ):
            path = self.root / rel
            if path.is_file():
                path.unlink()

    def write_submit_result(self, rel: str, report: dict[str, Any]) -> str:
        raw = json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
        self.write_text(rel, raw)
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def write_review_summary(self, rel: str, summary: dict[str, Any]) -> str:
        # Для сквозного стенда заменяем шаблонные имена моделей из W08
        # фактическими участниками успешных register данного задания.
        summary = dict(summary)
        task = str(summary.get("task") or "")
        placeholders = load_fixture("review-summary-pass.json")
        for role in ("executor", "reviewer"):
            key = role + "Id"
            registered = getattr(self, "_registered_roles", {}).get((task, role))
            if registered and summary.get(key) == placeholders[key]:
                summary[key] = registered
        # Не заменяем пустые наборы и подменённые поля отрицательных контролей.
        plans = list((self.root / STAND_EPIC_DIR).glob(f"{task}-*/plan.json"))
        if len(plans) == 1:
            plan = json.loads(plans[0].read_bytes())
            if summary.get("filesChecked") == placeholders["filesChecked"]:
                folder = plans[0].parent
                checked = [plans[0], *folder.glob("[0-9][0-9][0-9][0-9]-*.md")]
                summary["filesChecked"] = sorted(p.relative_to(self.root).as_posix() for p in checked)
            for name in ("criteria", "cases"):
                if summary.get(name) == placeholders[name]:
                    summary[name] = [entry["id"] for entry in plan[name]]
        raw = json.dumps(summary, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
        self.write_text(rel, raw)
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def interrupt_cli(
        self,
        op: str,
        payload: dict[str, Any],
        *,
        request_id: str,
        actor: str = "orchestrator",
        task: str | None = None,
        watch_yaml: str | None = None,
        watch_state: bool = False,
    ) -> dict[str, Any]:
        request: dict[str, Any] = {
            "schema": 1,
            "epic": "9001",
            "actor": actor,
            "requestId": request_id,
            "expectedSeq": queue_seq(self),
            "payload": payload,
        }
        if task is not None:
            request["task"] = task
        req_rel = ".cursor/w15-interrupt.json"
        self.write_text(req_rel, json.dumps(request, ensure_ascii=False))
        events_dir = self.root / events_rel("9001")
        before_events = {p.name for p in events_dir.glob("*.json")} if events_dir.is_dir() else set()
        yaml_before = self.read_bytes(watch_yaml) if watch_yaml and (self.root / watch_yaml).is_file() else b""
        state_before = self.read_bytes(state_rel("9001")) if (self.root / state_rel("9001")).is_file() else b""
        proc = subprocess.Popen(
            [sys.executable, "-B", str(WORKFLOW_PY), op, "--request", req_rel],
            cwd=self.root,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        frozen: list[tuple[Path, int]] = []
        freeze_targets: list[Path] = []
        if watch_yaml:
            freeze_targets.append(self.root / watch_yaml)
        if watch_state:
            freeze_targets.append(self.root / state_rel("9001"))
        for target in freeze_targets:
            if target.is_file():
                mode = target.stat().st_mode
                frozen.append((target, mode))
                target.chmod(0o444)
        killed = False
        deadline = time.time() + 5
        try:
            while time.time() < deadline:
                now_events = {p.name for p in events_dir.glob("*.json")} if events_dir.is_dir() else set()
                yaml_now = self.read_bytes(watch_yaml) if watch_yaml and (self.root / watch_yaml).is_file() else b""
                state_now = self.read_bytes(state_rel("9001")) if (self.root / state_rel("9001")).is_file() else b""
                event_published = bool(now_events - before_events)
                projection_pending = (watch_yaml and yaml_now == yaml_before) or (
                    watch_state and state_now == state_before
                )
                if event_published and projection_pending:
                    if proc.poll() is None:
                        proc.send_signal(signal.SIGKILL)
                        killed = True
                    break
                if proc.poll() is not None:
                    break
                time.sleep(0.001)
            stdout, stderr = proc.communicate(timeout=5)
        finally:
            for target, mode in frozen:
                try:
                    target.chmod(mode)
                except OSError:
                    pass
        self.last_proc = subprocess.CompletedProcess(
            proc.args, proc.returncode if proc.returncode is not None else -9, stdout, stderr
        )
        now_events = {p.name for p in events_dir.glob("*.json")} if events_dir.is_dir() else set()
        yaml_now = self.read_bytes(watch_yaml) if watch_yaml and (self.root / watch_yaml).is_file() else b""
        state_now = self.read_bytes(state_rel("9001")) if (self.root / state_rel("9001")).is_file() else b""
        return {
            "killed": killed,
            "returncode": self.last_proc.returncode,
            "stdout": stdout,
            "stderr": stderr,
            "eventsBefore": sorted(before_events),
            "eventPublished": bool(now_events - before_events),
            "projectionUnchanged": (not watch_yaml or yaml_now == yaml_before)
            and (not watch_state or state_now == state_before),
        }

    def validate_task(self, path: str, *, request_id: str) -> dict[str, Any]:
        return self.run_op(
            "validate",
            {"path": path, "author": "author"},
            actor="author",
            epic=None,
            request_id=request_id,
            expected_seq=0,
        )

    def senior_approve(
        self,
        task_root: str,
        *,
        request_id: str,
        revision: str = REVISION_DEFAULT,
        decision_path: str | None = None,
        actor: str = "senior",
        epic: str | None = None,
    ) -> dict[str, Any]:
        epic_id = epic or epic_id_from_task_root(task_root)
        task = task_num_from_root(task_root)
        return self.run_op(
            "approve",
            {
                "path": task_root,
                "revision": revision,
                "decisionPath": decision_path or decision_rel(epic_id),
            },
            actor=actor,
            epic=epic_id,
            task=task,
            request_id=request_id,
            expected_seq=queue_seq(self) if epic_id == "9001" else int(load_epic_state(self, epic_id=epic_id).get("seq") or 0),
        )

    def next(self, **kwargs: Any) -> dict[str, Any]:
        if "expected_seq" not in kwargs:
            epic_id = str(kwargs.get("epic") or "9001")
            if epic_id == "9001":
                kwargs["expected_seq"] = queue_seq(self)
            else:
                kwargs["expected_seq"] = int(load_epic_state(self, epic_id=epic_id).get("seq") or 0)
        return super().next(**kwargs)

    def simulate_crash_after_event(self, task_root: str, *, request_id: str, epic_id: str = "9001") -> None:
        seq = int(load_epic_state(self, epic_id=epic_id).get("seq") or 0) + 1
        event = {
            "schema": 1,
            "seq": seq,
            "requestId": request_id,
            "actor": "orchestrator",
            "kind": "next",
            "scope": {"task": task_num_from_root(task_root), "step": "0100"},
            "result": {"status": "accepted"},
            "prevSeq": seq - 1 if seq > 1 else None,
        }
        path = self.root / events_rel(epic_id) / f"{seq:04d}-{request_id}.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(event, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
        text = self.read_text(task_root)
        close = text.index("---", 4)
        self.write_text(task_root, text[:close] + "---\n")

    def resume_queue(self, *, request_id: str, epic_id: str = "9001") -> dict[str, Any]:
        expected = (
            queue_seq(self)
            if epic_id == "9001"
            else int(load_epic_state(self, epic_id=epic_id).get("seq") or 0)
        )
        return self.run_op(
            "resume",
            {"launch": "L1", "action": "recover"},
            actor="orchestrator",
            epic=epic_id,
            request_id=request_id,
            expected_seq=expected,
        )


def reject_register_mutations(
    stand: W15Stand,
    task: str,
    *,
    variant_id: str,
) -> None:
    samples = dict(load_w05_fixture("register-identity-mutations.json")["samples"])
    samples.update({"reviewPass": True, "verdict": "PASS", "agentId": "foreign-agent"})
    assignment_before = (load_epic_state(stand).get("activePackage") or {}).get("assignment") or load_epic_state(
        stand
    ).get("assignment")
    for field, wrong in samples.items():
        sub = f"{variant_id}-{field}"
        print(f"SUBTEST {sub}", flush=True)
        resp = stand.register(task=task, actor="orchestrator", payload={field: wrong}, request_id=sub)
        if resp.get("status") == "OK" and field in ("reviewPass", "verdict"):
            raise AssertionError(f"{sub}: ложный PASS при {field}={wrong!r}")
        if resp.get("status") not in ("DENIED", "BLOCKED", "FAILED", "INVALID"):
            raise AssertionError(f"{sub}: ожидался отказ register: {resp!r}")
        state = load_epic_state(stand)
        reserved = state.get("activePackage") or state.get("assignment")
        if assignment_before and not reserved:
            raise AssertionError(f"{sub}: отказ register освободил назначение")
        if resp.get("data", {}).get("verdict") == "PASS" or resp.get("reason") == "PASS":
            raise AssertionError(f"{sub}: отказ не должен давать PASS: {resp!r}")
