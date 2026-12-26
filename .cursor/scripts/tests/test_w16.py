"""TESTS WF-16: фактический запуск, Docker и доказательства (launch 1, попытка 5)."""

from __future__ import annotations

import copy
import hashlib
import json
import os
import subprocess
import time
import unittest
from pathlib import Path
from typing import Any


def hashlib_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

import w01_support  # noqa: F401
import w03_support  # noqa: F401
import w05_support  # noqa: F401
import w06_support  # noqa: F401
import w07_support  # noqa: F401
import w15_support  # noqa: F401

from w03_support import queue_seq
from w06_support import case_key, compare_discovery_to_plan, mutate_plan_field
from w07_support import import_evidence_port
from w15_support import (
    assert_cli,
    budget_view,
    count_epic_events,
    journal_event_kinds,
    full_review_summary,
    light_manual_evidence,
)
from w16_support import (
    PLAN_ENV_REAL,
    W16_TASK_REL,
    W16Stand,
    assert_ok_without_markers_rejected,
    assert_test_completed_with_markers,
    concurrent_test_lock_probe,
    discover_assigned,
    docker_unavailable_env,
    guard_w16_cli,
    load_fixture,
    marker_plan_env,
    mutate_report_field,
    new_process_read_stand,
    orphan_not_in_plan_keys,
    reconcile_like_product,
    run_w16_paired_controls,
)


PLAN_REL = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-two-in-file.json"
MARKER_IDS = ["W16-M1-A", "W16-M1-B"]


def _one_case_plan(
    *,
    run_id: str,
    selection_id: str,
    path: str,
    full_name: str,
    case_id: str,
    timeout: int = 60,
) -> dict:
    return {
        "schema": 1,
        "runId": run_id,
        "selectionId": selection_id,
        "timeout": timeout,
        "cases": [
            {
                "path": path,
                "fullName": full_name,
                "id": case_id,
                "variant": "default",
                "profile": "unit",
                "repeat": 1,
                "level": "unit",
                "timeout": 30,
            }
        ],
    }


class WorkflowW16Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def _assert_discovery_rejection(self, stand: W16Stand, plan: dict, field: str, vid: str) -> None:
        """Сверка должна остановить оба тела до старта по единственному изменённому полю."""
        original = load_fixture("plan-w16-two-in-file.json")
        rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-mut-{field}.json"
        stand.write_plan(rel, plan)
        marker_rel = stand.enable_marker_dir(stand.marker_dir_rel(vid))
        events_rel = f".cursor/tmp/w16-mut-{field}.jsonl"
        results_rel = f".cursor/tmp/w16-mut-{field}.json"
        resp = stand.run_test_op(
            {
                "selectionId": original["selectionId"],
                "planPath": rel,
                "eventsPath": events_rel,
                "resultsPath": results_rel,
                "runId": f"w16-mut-{field}",
            },
            request_id=vid,
        )
        guard_w16_cli(stand, resp, variant_id=vid, op="test")
        self.assertFalse(list((stand.root / marker_rel).iterdir()), "до отказа запущено тело теста")
        self.assertFalse(any(e["kind"] == "start" for e in stand.read_events(events_rel)))
        self.assertEqual(("FAILED", "test_plan_discovery"), (resp["status"], resp["reason"]))
        summary = json.loads(stand.read_text(results_rel))
        self.assertEqual("plan_discovery_mismatch", summary["reason"])
        self.assertEqual(1, len(summary["mismatch"]))
        mismatch = summary["mismatch"][0]
        self.assertEqual(case_key(plan["cases"][0]), mismatch["key"].replace("\x00", "|"))
        if field in ("path", "fullName", "id"):
            self.assertEqual("missing_in_discovery", mismatch["kind"])
        else:
            self.assertEqual(f"field_{field}", mismatch["kind"])
            self.assertEqual(plan["cases"][0][field], mismatch["expected"])
            self.assertEqual(original["cases"][0][field], mismatch["actual"])
        if field in ("variant", "profile", "repeat"):
            self.assertEqual(sorted(map(case_key, original["cases"])), summary["discoveredKeys"])
            self.assertNotEqual(summary["assignedKeys"], summary["discoveredKeys"])

    def _marker_run(
        self,
        stand: W16Stand,
        *,
        variant_id: str,
        run_id: str,
        selection_id: str,
        task: str | None = None,
        plan_rel: str = PLAN_REL,
        from_assignment: bool = False,
    ) -> tuple[dict, str, str, str]:
        marker_rel = stand.marker_dir_rel(variant_id)
        events_rel = f".cursor/tmp/{variant_id}-events.jsonl"
        results_rel = f".cursor/tmp/{variant_id}-results.json"
        payload: dict = {
            "selectionId": selection_id,
            "eventsPath": events_rel,
            "resultsPath": results_rel,
            "runId": run_id,
        }
        if from_assignment:
            if not task:
                raise AssertionError(f"{variant_id}: from_assignment требует task")
            stand.enable_marker_dir(marker_rel)
            payload["scope"] = "step"
            payload["phase"] = "TESTS"
        else:
            payload["planPath"] = plan_rel
            payload["planEnv"] = marker_plan_env(marker_rel)
        resp = stand.run_test_op(
            payload,
            request_id=f"{variant_id}-test",
            task=task,
        )
        return resp, marker_rel, events_rel, results_rel

    def _assigned_payload(
        self,
        *,
        selection_id: str,
        events_rel: str,
        results_rel: str,
        run_id: str,
        timeout: int | None = None,
    ) -> dict:
        payload: dict = {
            "selectionId": selection_id,
            "eventsPath": events_rel,
            "resultsPath": results_rel,
            "runId": run_id,
            "scope": "step",
            "phase": "TESTS",
        }
        if timeout is not None:
            payload["timeout"] = timeout
        return payload

    def _cli_digest(self, stand: W16Stand, rel: str) -> str:
        path = stand.root / rel
        if not path.is_file():
            raise AssertionError(f"CLI не выдал файл {rel}")
        return hashlib_sha256(path.read_bytes())

    def _refuse_progress(
        self,
        stand: W16Stand,
        response: dict,
        *,
        variant_id: str,
        step_path: str | None = None,
        broken: str,
    ) -> None:
        self.assertNotEqual(response.get("status"), "OK", f"{variant_id}: ложный OK при {broken}")
        if step_path:
            self.assertNotEqual(stand.step_status(step_path), "done")
        budget_before = budget_view(stand).get("reviewsConducted", 0)
        review_next = stand.next(
            request_id=f"{variant_id}-rn",
            extra_payload=w05_support.default_next_payload(),
        )
        budget_after = budget_view(stand).get("reviewsConducted", 0)
        self.assertEqual(budget_before, budget_after, f"{variant_id}: отказ комплектности не должен расходовать ревью")
        self.assertNotEqual((review_next.get("data") or {}).get("role"), "reviewer")
        reason = str(response.get("reason") or "")
        self.assertTrue(reason, f"{variant_id}: нет причины отказа для связи {broken}")

    def _response_mentions_outcome(self, response: dict, outcome: str) -> bool:
        blob = json.dumps(response, ensure_ascii=False)
        lowered = blob.lower()
        return outcome in blob or outcome.lower() in lowered or "outcome" in lowered

    def _assert_assigned_fail_or_skip(
        self,
        stand: W16Stand,
        *,
        variant_id: str,
        selection_id: str,
        plan: dict,
        plan_name: str,
        case_id: str,
        outcome: str,
        run_id: str,
    ) -> None:
        task_root, task_num, assign, _rel = stand.prepare_assigned_w16(
            variant_id=variant_id,
            selection_id=selection_id,
            plan=plan,
            plan_name=plan_name,
        )
        step0100 = task_root.replace(task_root.split("/")[-1], "0100-tests.md")
        events_rel = f".cursor/tmp/{variant_id}.jsonl"
        results_rel = f".cursor/tmp/{variant_id}.json"
        payload = self._assigned_payload(
            selection_id=selection_id,
            events_rel=events_rel,
            results_rel=results_rel,
            run_id=run_id,
        )
        self.assertNotIn("planPath", payload, f"{variant_id}: planPath не должен подменять назначенный план")
        self.assertNotIn("planEnv", payload, f"{variant_id}: planEnv не должен подменять окружение")
        self.assertEqual(payload.get("scope"), "step")
        self.assertEqual(payload.get("phase"), "TESTS")
        test_resp = stand.run_test_op(
            payload,
            request_id=f"{variant_id}-test",
            task=task_num,
        )
        guard_w16_cli(stand, test_resp, variant_id=f"{variant_id}-test", op="test")
        if not (stand.root / events_rel).is_file() or not (stand.root / results_rel).is_file():
            raise AssertionError(
                f"{variant_id}: CLI не выдал results/events, digest не подставляется: {test_resp!r}"
            )
        events = stand.read_events(events_rel)
        finishes = [e for e in events if e.get("kind") == "finish" and e.get("caseId") == case_id]
        self.assertTrue(finishes, f"{variant_id}: нет терминального события {case_id}: {events!r}")
        self.assertEqual(
            finishes[-1].get("outcome"),
            outcome,
            f"{variant_id}: ожидался терминальный {outcome}, получено {finishes[-1]!r}",
        )
        self.assertNotEqual(test_resp.get("status"), "OK", f"{variant_id}: CLI принял {outcome} как OK")
        digest = self._cli_digest(stand, results_rel)
        report = json.loads(stand.read_text(results_rel))
        assignment_id = assign.get("assignmentId") or assign.get("assignment") or task_num
        evidence = {
            "runId": (test_resp.get("data") or {}).get("runId") or report.get("runId") or run_id,
            "assignment": assignment_id,
            "launch": assign.get("launch") or "L1",
            "revision": (test_resp.get("data") or {}).get("revision") or report.get("revision"),
            "digest": digest,
            "resultsPath": results_rel,
            "eventsPath": events_rel,
            "log": stand.write_cli_log(f".cursor/tmp/{run_id}.log"),
            "selectionId": selection_id,
        }
        complete = stand.run_op(
            "step-complete",
            {"step": "0100", "path": step0100, "evidence": evidence},
            actor="executor",
            task=task_num,
            step="0100",
            request_id=f"{variant_id}-complete",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, complete, variant_id=f"{variant_id}-complete", op="step-complete")
        self.assertNotEqual(complete.get("status"), "OK", f"{variant_id}: ложный OK step-complete при {outcome}")
        self.assertTrue(
            self._response_mentions_outcome(complete, outcome),
            f"{variant_id}: отказ step-complete не связан с исходом {outcome}: {complete!r}",
        )
        self._refuse_progress(
            stand,
            complete,
            variant_id=f"{variant_id}-complete",
            step_path=step0100,
            broken=outcome,
        )
        submitted = stand.run_op(
            "submit",
            {"resultPath": results_rel, "digest": digest, "eventsPath": events_rel},
            actor="orchestrator",
            task=task_num,
            request_id=f"{variant_id}-submit",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, submitted, variant_id=f"{variant_id}-submit", op="submit")
        self.assertNotEqual(submitted.get("status"), "OK", f"{variant_id}: ложный OK submit при {outcome}")
        self.assertTrue(
            self._response_mentions_outcome(submitted, outcome),
            f"{variant_id}: отказ submit не связан с исходом {outcome}: {submitted!r}",
        )
        self._refuse_progress(
            stand,
            submitted,
            variant_id=variant_id,
            step_path=step0100,
            broken=outcome,
        )

    def test_W16_01_sensitivity(self) -> None:
        run_w16_paired_controls("W16-01-sensitivity")

    def test_W16_02_sensitivity(self) -> None:
        run_w16_paired_controls("W16-02-sensitivity")

    def test_W16_03_sensitivity(self) -> None:
        run_w16_paired_controls("W16-03-sensitivity")

    def test_W16_fake_ok_without_effect(self) -> None:
        with self.case("W16-x-fake-test-ok"):
            with W16Stand() as stand:
                marker_rel = stand.marker_dir_rel("fake")
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-FAKE",
                        "planPath": PLAN_REL,
                        "eventsPath": ".cursor/tmp/w16-fake-events.jsonl",
                        "resultsPath": ".cursor/tmp/w16-fake-results.json",
                        "runId": "w16-fake",
                        "planEnv": marker_plan_env(marker_rel),
                    },
                    request_id="w16-x-fake",
                )
                assert_ok_without_markers_rejected(
                    stand,
                    resp,
                    variant_id="W16-x-fake-test-ok",
                    marker_rel=marker_rel,
                    case_ids=MARKER_IDS,
                )

    def test_W16_01(self) -> None:
        with self.case("W16-01-a"):
            with W16Stand() as stand:
                plan = load_fixture("plan-w16-two-in-file.json")
                discovered_all = stand.discover_w16()
                discovered = discover_assigned(stand, plan)
                orphan_not_in_plan_keys(plan, discovered_all)
                self.assertEqual([], compare_discovery_to_plan(plan, discovered))
                task_root, task_num = stand.prepare_strict_two_step_task(variant_id="W16-01-a")
                assign_rel = stand.materialize_w16_assignment_plan(task_root)
                stand.drive_assignment(task_root, task_num, variant_id="W16-01-a")
                resp, marker_rel, events_rel, results_rel = self._marker_run(
                    stand,
                    variant_id="W16-01-a",
                    run_id="w16-01-a",
                    selection_id="SEL-W16-01",
                    task=task_num,
                    plan_rel=assign_rel,
                    from_assignment=True,
                )
                assert_test_completed_with_markers(
                    stand,
                    resp,
                    variant_id="W16-01-a",
                    marker_rel=marker_rel,
                    case_ids=MARKER_IDS,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    plan=plan,
                )

        with self.case("W16-01-a-single-a"):
            with W16Stand() as stand:
                plan = _one_case_plan(
                    run_id="w16-stand-one-a",
                    selection_id="SEL-W16-01-A",
                    path="test/fixtures/workflow-plan-stand/w16/only-marker-a.test.mjs",
                    full_name="[W16-S1-A] single marker A",
                    case_id="W16-S1-A",
                )
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-one-a.json"
                stand.write_plan(rel, plan)
                self.assertEqual([], compare_discovery_to_plan(plan, discover_assigned(stand, plan)))
                resp, marker_rel, events_rel, results_rel = self._marker_run(
                    stand,
                    variant_id="W16-01-a-single-a",
                    run_id="w16-01-a1",
                    selection_id="SEL-W16-01-A",
                    plan_rel=rel,
                )
                assert_test_completed_with_markers(
                    stand,
                    resp,
                    variant_id="W16-01-a-single-a",
                    marker_rel=marker_rel,
                    case_ids=["W16-S1-A"],
                    events_rel=events_rel,
                    results_rel=results_rel,
                    plan=plan,
                )

        with self.case("W16-01-a-single-b"):
            with W16Stand() as stand:
                plan = _one_case_plan(
                    run_id="w16-stand-one-b",
                    selection_id="SEL-W16-01-B",
                    path="test/fixtures/workflow-plan-stand/w16/only-marker-b.test.mjs",
                    full_name="[W16-S1-B] single marker B",
                    case_id="W16-S1-B",
                )
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-one-b.json"
                stand.write_plan(rel, plan)
                self.assertEqual([], compare_discovery_to_plan(plan, discover_assigned(stand, plan)))
                resp, marker_rel, events_rel, results_rel = self._marker_run(
                    stand,
                    variant_id="W16-01-a-single-b",
                    run_id="w16-01-a2",
                    selection_id="SEL-W16-01-B",
                    plan_rel=rel,
                )
                assert_test_completed_with_markers(
                    stand,
                    resp,
                    variant_id="W16-01-a-single-b",
                    marker_rel=marker_rel,
                    case_ids=["W16-S1-B"],
                    events_rel=events_rel,
                    results_rel=results_rel,
                    plan=plan,
                )

        with self.case("W16-01-b-fail"):
            with W16Stand() as stand:
                plan = _one_case_plan(
                    run_id="w16-fail",
                    selection_id="SEL-W16-FAIL",
                    path="test/fixtures/workflow-plan-stand/w16/controlled-fail.test.mjs",
                    full_name="[W16-CTL-FAIL] fail",
                    case_id="W16-CTL-FAIL",
                )
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-fail.json"
                stand.write_plan(rel, plan)
                events_rel = ".cursor/tmp/w16-01-fail-events.jsonl"
                results_rel = ".cursor/tmp/w16-01-fail-results.json"
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-FAIL",
                        "planPath": rel,
                        "eventsPath": events_rel,
                        "resultsPath": results_rel,
                        "runId": "w16-fail",
                        "planEnv": {"F_LOGIC_PLAN_FAST": "", "F_LOGIC_BEHAVIOR_W16-CTL-FAIL": "fail"},
                    },
                    request_id="w16-01-b-fail",
                )
                guard_w16_cli(stand, resp, variant_id="W16-01-b-fail", op="test")
                self.assertNotEqual(resp.get("status"), "OK")
                summary = json.loads(stand.read_text(results_rel))
                self.assertGreater(summary.get("fail", 0), 0)
                end = [e for e in stand.read_events(events_rel) if e.get("kind") == "end"]
                self.assertTrue(end and end[-1].get("outcome") != "PASS")

        with self.case("W16-01-b-empty"):
            with W16Stand() as stand:
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-empty.json"
                stand.write_plan(rel, {"schema": 1, "runId": "e", "timeout": 30, "cases": []})
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-EMPTY",
                        "planPath": rel,
                        "eventsPath": ".cursor/tmp/w16-empty-ev.jsonl",
                        "resultsPath": ".cursor/tmp/w16-empty-res.json",
                        "runId": "w16-empty",
                    },
                    request_id="w16-01-b-empty",
                )
                guard_w16_cli(stand, resp, variant_id="W16-01-b-empty", op="test", request_id="w16-01-b-empty")
                self.assertIn(resp.get("status"), {"INVALID", "FAILED", "BLOCKED"})

        with self.case("W16-01-b-dup"):
            with W16Stand() as stand:
                plan = copy.deepcopy(load_fixture("plan-w16-two-in-file.json"))
                dup = plan["cases"][0]
                plan["cases"] = [dup, dup]
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-dup.json"
                stand.write_plan(rel, plan)
                results_rel = ".cursor/tmp/w16-dup-results.json"
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-DUP",
                        "planPath": rel,
                        "eventsPath": ".cursor/tmp/w16-dup-ev.jsonl",
                        "resultsPath": results_rel,
                        "runId": "w16-dup",
                        "planEnv": dict(PLAN_ENV_REAL),
                    },
                    request_id="w16-01-b-dup",
                )
                guard_w16_cli(stand, resp, variant_id="W16-01-b-dup", op="test")
                self.assertNotEqual(resp.get("status"), "OK")
                self.assertTrue((stand.root / results_rel).is_file(), "W16-01-b-dup: нет results CLI")
                summary = json.loads(stand.read_text(results_rel))
                self.assertTrue(
                    summary.get("duplicates"),
                    f"W16-01-b-dup: ожидался отказ дубля, duplicates={summary.get('duplicates')!r}",
                )

        meta = load_fixture("plan-field-mutations-w16.json")
        mutation_values = {
            "variant": "wrong",
            "profile": "wrong-profile",
            "repeat": 2,
            "level": "browser",
            "timeout": 999,
        }
        for field in meta.get("fields") or []:
            if field not in mutation_values:
                continue
            vid = f"W16-01-b-{field}"
            with self.case(vid):
                with W16Stand() as stand:
                    plan = copy.deepcopy(load_fixture("plan-w16-two-in-file.json"))
                    plan["cases"][0][field] = mutation_values[field]
                    self._assert_discovery_rejection(stand, plan, field, vid)

        for field in ("path", "fullName", "id"):
            with self.case(f"W16-01-b-{field}-x"):
                with W16Stand() as stand:
                    plan = copy.deepcopy(load_fixture("plan-w16-two-in-file.json"))
                    if field == "path":
                        plan = mutate_plan_field(
                            plan, "path", "test/fixtures/workflow-plan-stand/w16/missing.test.mjs"
                        )
                    elif field == "fullName":
                        plan = mutate_plan_field(plan, "fullName", "[WRONG] name")
                    else:
                        plan["cases"][0]["id"] = "WRONG-ID"
                    self._assert_discovery_rejection(stand, plan, field, f"W16-01-b-{field}-x")

        with self.case("W16-01-b-skip"):
            with W16Stand() as stand:
                plan = _one_case_plan(
                    run_id="w16-skip",
                    selection_id="SEL-W16-SKIP",
                    path="test/fixtures/workflow-plan-stand/w16/skip-case.test.mjs",
                    full_name="[W16-SKIP-1] skipped",
                    case_id="W16-SKIP-1",
                )
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-skip.json"
                stand.write_plan(rel, plan)
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-SKIP",
                        "planPath": rel,
                        "eventsPath": ".cursor/tmp/w16-skip.jsonl",
                        "resultsPath": ".cursor/tmp/w16-skip.json",
                        "runId": "w16-skip",
                        "planEnv": dict(PLAN_ENV_REAL),
                    },
                    request_id="w16-01-b-skip",
                )
                guard_w16_cli(stand, resp, variant_id="W16-01-b-skip", op="test", request_id="w16-01-b-skip")
                events = stand.read_events(".cursor/tmp/w16-skip.jsonl")
                skip_finishes = [
                    e for e in events if e.get("kind") == "finish" and e.get("caseId") == "W16-SKIP-1"
                ]
                if not skip_finishes or skip_finishes[-1].get("outcome") != "SKIP":
                    self.fail(f"RED: терминальный SKIP не зафиксирован: {skip_finishes!r}")
                self.assertNotEqual(resp.get("status"), "OK")

        with self.case("W16-01-b-cancel"):
            with W16Stand() as stand:
                plan = _one_case_plan(
                    run_id="w16-cancel",
                    selection_id="SEL-W16-CANCEL",
                    path="test/fixtures/workflow-plan-stand/w16/cancel-case.test.mjs",
                    full_name="[W16-CANCEL-1] cancelled",
                    case_id="W16-CANCEL-1",
                )
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-cancel.json"
                stand.write_plan(rel, plan)
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-CANCEL",
                        "planPath": rel,
                        "eventsPath": ".cursor/tmp/w16-cancel.jsonl",
                        "resultsPath": ".cursor/tmp/w16-cancel.json",
                        "runId": "w16-cancel",
                        "planEnv": dict(PLAN_ENV_REAL),
                    },
                    request_id="w16-01-b-cancel",
                )
                guard_w16_cli(stand, resp, variant_id="W16-01-b-cancel", op="test", request_id="w16-01-b-cancel")
                events = stand.read_events(".cursor/tmp/w16-cancel.jsonl")
                finishes = [e for e in events if e.get("kind") == "finish" and e.get("caseId") == "W16-CANCEL-1"]
                outcomes = {e.get("outcome") for e in finishes}
                if "CANCELLED" not in outcomes:
                    self.fail(f"RED: терминальная отмена не зафиксирована: {finishes!r}")
                self.assertNotEqual(resp.get("status"), "OK")

        with self.case("W16-01-b-missing-body"):
            with W16Stand() as stand:
                plan = _one_case_plan(
                    run_id="w16-missing-body",
                    selection_id="SEL-W16-MISSING-BODY",
                    path="test/fixtures/workflow-plan-stand/w16/missing-body.test.mjs",
                    full_name="[W16-MISSING-BODY] no test",
                    case_id="W16-MISSING-BODY",
                )
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-missing-body.json"
                stand.write_plan(rel, plan)
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-MISSING-BODY",
                        "planPath": rel,
                        "eventsPath": ".cursor/tmp/w16-missing-body.jsonl",
                        "resultsPath": ".cursor/tmp/w16-missing-body.json",
                        "runId": "w16-missing-body",
                        "planEnv": dict(PLAN_ENV_REAL),
                    },
                    request_id="w16-01-b-missing-body",
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-01-b-missing-body",
                    op="test",
                    request_id="w16-01-b-missing-body",
                )
                self.assertNotEqual(resp.get("status"), "OK")

        with self.case("W16-01-b-exit-no-pass"):
            with W16Stand() as stand:
                plan = _one_case_plan(
                    run_id="w16-no-pass",
                    selection_id="SEL-W16-NO-PASS",
                    path="test/fixtures/workflow-plan-stand/w16/exit-zero-no-pass.test.mjs",
                    full_name="[W16-NOPASS] declared no run",
                    case_id="W16-NOPASS",
                )
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-no-pass.json"
                stand.write_plan(rel, plan)
                events_rel = ".cursor/tmp/w16-no-pass.jsonl"
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-NO-PASS",
                        "planPath": rel,
                        "eventsPath": events_rel,
                        "resultsPath": ".cursor/tmp/w16-no-pass.json",
                        "runId": "w16-no-pass",
                        "planEnv": dict(PLAN_ENV_REAL),
                    },
                    request_id="w16-01-b-exit-no-pass",
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-01-b-exit-no-pass",
                    op="test",
                    request_id="w16-01-b-exit-no-pass",
                )
                finishes = [
                    e
                    for e in stand.read_events(events_rel)
                    if e.get("kind") == "finish" and e.get("caseId") == "W16-NOPASS"
                ]
                terminal_pass = bool(finishes) and finishes[-1].get("outcome") == "PASS"
                exit_code = stand.proc_exit("w16-01-b-exit-no-pass")
                if terminal_pass:
                    self.fail(
                        "RED: exit 0 без терминального PASS кейса должен отклоняться; "
                        f"продукт записал PASS при exit CLI {exit_code}: {finishes!r}"
                    )
                self.assertNotEqual(resp.get("status"), "OK")
                self.assertTrue(resp.get("reason"), "нужна конкретная причина расхождения")

        with self.case("W16-01-b-field-fixture"):
            meta = load_fixture("plan-field-mutations-w16.json")
            expected = {"path", "fullName", "id", "variant", "profile", "repeat", "level", "timeout"}
            self.assertEqual(expected, set(meta.get("fields") or []))
            plan = load_fixture("plan-w16-two-in-file.json")
            for field in meta["fields"]:
                mutated = copy.deepcopy(plan)
                if field == "path":
                    mutated["cases"][0][field] = "test/fixtures/workflow-plan-stand/w16/missing.test.mjs"
                elif field == "fullName":
                    mutated["cases"][0][field] = "[WRONG] name"
                elif field == "id":
                    mutated["cases"][0][field] = "WRONG-ID"
                elif field == "repeat":
                    mutated["cases"][0][field] = 2
                elif field == "timeout":
                    mutated["cases"][0][field] = 999
                else:
                    mutated["cases"][0][field] = f"wrong-{field}"
                self.assertNotEqual(plan["cases"][0][field], mutated["cases"][0][field])

        with self.case("W16-01-c-wrong-plan"):
            with W16Stand() as stand:
                task_root, task_num, _assign, _rel = stand.prepare_assigned_w16(variant_id="W16-01-c-wrong-plan")
                alt = copy.deepcopy(load_fixture("plan-w16-two-in-file.json"))
                alt["revision"] = "foreign-plan"
                alt_rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-foreign.json"
                stand.write_plan(alt_rel, alt)
                marker_rel = stand.marker_dir_rel("01-c-wrong-plan")
                stand.enable_marker_dir(marker_rel)
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-01",
                        "planPath": alt_rel,
                        "eventsPath": ".cursor/tmp/w16-c-plan.jsonl",
                        "resultsPath": ".cursor/tmp/w16-c-plan.json",
                        "runId": "w16-c-plan",
                        "scope": "step",
                        "phase": "TESTS",
                    },
                    request_id="w16-01-c-wrong-plan",
                    task=task_num,
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-01-c-wrong-plan",
                    op="test",
                    request_id="w16-01-c-wrong-plan",
                )
                if resp.get("status") == "OK":
                    self.fail(f"RED: чужой planPath дал GREEN: {resp!r}")
                self.assertNotEqual(resp.get("status"), "OK")
                self.assertTrue(resp.get("reason"))
                self.assertFalse((stand.root / marker_rel / "W16-M1-A.marker").is_file())

        with self.case("W16-01-c-wrong-selection"):
            with W16Stand() as stand:
                _task_root, task_num, _assign, _rel = stand.prepare_assigned_w16(
                    variant_id="W16-01-c-wrong-selection"
                )
                marker_rel = stand.marker_dir_rel("01-c-wrong-sel")
                stand.enable_marker_dir(marker_rel)
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-FOREIGN-SEL",
                        "eventsPath": ".cursor/tmp/w16-c-sel.jsonl",
                        "resultsPath": ".cursor/tmp/w16-c-sel.json",
                        "runId": "w16-c-sel",
                        "scope": "step",
                        "phase": "TESTS",
                    },
                    request_id="w16-01-c-wrong-selection",
                    task=task_num,
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-01-c-wrong-selection",
                    op="test",
                    request_id="w16-01-c-wrong-selection",
                )
                if resp.get("status") == "OK":
                    self.fail(f"RED: чужая selection дала GREEN: {resp!r}")
                if resp.get("reason") == "test_failed":
                    self.fail(f"RED: чужая selection маскируется test_failed: {resp!r}")
                if resp.get("reason") == "test_plan_path":
                    self.fail(
                        "RED: CLI отверг отсутствие planPath и не проверил чужую selection: "
                        f"{resp!r}"
                    )
                self.assertNotEqual(resp.get("status"), "OK")
                self.assertTrue(resp.get("reason"))
                self.assertFalse((stand.root / marker_rel / "W16-M1-A.marker").is_file())

        with self.case("W16-01-c-missing-plan"):
            with W16Stand() as stand:
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-01",
                        "planPath": f"{W16_TASK_REL}/media/0000/tests/fixtures/missing-plan.json",
                        "eventsPath": ".cursor/tmp/w16-c-missing.jsonl",
                        "resultsPath": ".cursor/tmp/w16-c-missing.json",
                        "runId": "w16-c-missing",
                    },
                    request_id="w16-01-c-missing-plan",
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-01-c-missing-plan",
                    op="test",
                    request_id="w16-01-c-missing-plan",
                )
                self.assertIn(resp.get("status"), {"INVALID", "BLOCKED"})

        with self.case("W16-01-c-fast-inherit"):
            with W16Stand() as stand:
                plan = _one_case_plan(
                    run_id="w16-fast",
                    selection_id="SEL-W16-FAST",
                    path="test/fixtures/workflow-plan-stand/w16/controlled-fail.test.mjs",
                    full_name="[W16-CTL-FAIL] fail",
                    case_id="W16-CTL-FAIL",
                )
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-fast-fail.json"
                stand.write_plan(rel, plan)
                marker_rel = stand.marker_dir_rel("01-c-fast")
                old_fast = os.environ.get("F_LOGIC_PLAN_FAST")
                os.environ["F_LOGIC_PLAN_FAST"] = "1"
                try:
                    resp = stand.run_test_op(
                        {
                            "selectionId": "SEL-W16-FAST",
                            "planPath": rel,
                            "eventsPath": ".cursor/tmp/w16-fast.jsonl",
                            "resultsPath": ".cursor/tmp/w16-fast.json",
                            "runId": "w16-fast",
                            "planEnv": {"F_LOGIC_PLAN_FAST": "", "F_LOGIC_PLAN_MARKER_DIR": marker_rel},
                        },
                        request_id="w16-01-c-fast-inherit",
                    )
                finally:
                    if old_fast is None:
                        os.environ.pop("F_LOGIC_PLAN_FAST", None)
                    else:
                        os.environ["F_LOGIC_PLAN_FAST"] = old_fast
                assert_ok_without_markers_rejected(
                    stand,
                    resp,
                    variant_id="W16-01-c-fast-inherit",
                    marker_rel=marker_rel,
                    case_ids=["W16-CTL-FAIL"],
                )
                if resp.get("status") == "OK":
                    self.fail("RED: FAST снаружи обошёл падающее тело без маркера")

        with self.case("W16-01-c-plan-env-substitute"):
            with W16Stand() as stand:
                plan = copy.deepcopy(load_fixture("plan-w16-two-in-file.json"))
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-canonical.json"
                stand.write_plan(rel, plan)
                bad_plan = copy.deepcopy(plan)
                bad_plan["revision"] = "substituted"
                bad_rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-substituted.json"
                stand.write_plan(bad_rel, bad_plan)
                marker_rel = stand.marker_dir_rel("01-c-sub")
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-01",
                        "planPath": rel,
                        "planPayloadPath": bad_rel,
                        "eventsPath": ".cursor/tmp/w16-sub.jsonl",
                        "resultsPath": ".cursor/tmp/w16-sub.json",
                        "runId": "w16-sub",
                        "planEnv": marker_plan_env(marker_rel),
                    },
                    request_id="w16-01-c-plan-env-substitute",
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-01-c-plan-env-substitute",
                    op="test",
                    request_id="w16-01-c-plan-env-substitute",
                )
                if resp.get("status") == "OK":
                    rev = (resp.get("data") or {}).get("summary", {}).get("revision")
                    self.fail(
                        "RED: подмена плана через payload разрешена при успешных маркерах канона: "
                        f"revision={rev!r} resp={resp!r}"
                    )
                self.assertNotEqual(resp.get("status"), "OK")
                self.assertTrue(resp.get("reason"), "нужна конкретная причина отказа подмены")

        with self.case("W16-01-c-slow-bypass"):
            with W16Stand() as stand:
                plan = _one_case_plan(
                    run_id="w16-slow-bypass",
                    selection_id="SEL-W16-SLOW-BYPASS",
                    path="test/fixtures/workflow-plan-stand/w16/controlled-fail.test.mjs",
                    full_name="[W16-CTL-FAIL] fail",
                    case_id="W16-CTL-FAIL",
                )
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/plan-w16-slow-bypass.json"
                stand.write_plan(rel, plan)
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-SLOW-BYPASS",
                        "planPath": rel,
                        "eventsPath": ".cursor/tmp/w16-slow-bypass.jsonl",
                        "resultsPath": ".cursor/tmp/w16-slow-bypass.json",
                        "runId": "w16-slow-bypass",
                        "planEnv": {
                            "F_LOGIC_PLAN_FAST": "",
                            "F_LOGIC_BEHAVIOR_W16-CTL-FAIL": "slow",
                            "F_LOGIC_PLAN_SLOW_MS": "10",
                        },
                    },
                    request_id="w16-01-c-slow-bypass",
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-01-c-slow-bypass",
                    op="test",
                    request_id="w16-01-c-slow-bypass",
                )
                if resp.get("status") == "OK":
                    self.fail("RED: slow/planEnv обошёл падающее тело")
                self.assertNotEqual(resp.get("status"), "OK")

    def _slow_plan(self, selection_id: str, *, follow: bool = False) -> dict:
        cases = [
            {
                "path": "test/fixtures/workflow-plan-stand/w16/controlled-slow.test.mjs",
                "fullName": "[W16-CTL-SLOW] slow",
                "id": "W16-CTL-SLOW",
                "variant": "default",
                "profile": "unit",
                "repeat": 1,
                "level": "unit",
                "timeout": 30,
            }
        ]
        if follow:
            cases.append(
                {
                    "path": "test/fixtures/workflow-plan-stand/w16/controlled-slow-follow.test.mjs",
                    "fullName": "[W16-CTL-FOLLOW] follow",
                    "id": "W16-CTL-FOLLOW",
                    "variant": "default",
                    "profile": "unit",
                    "repeat": 1,
                    "level": "unit",
                    "timeout": 30,
                }
            )
        return {
            "schema": 1,
            "runId": "w16-slow",
            "selectionId": selection_id,
            "timeout": 120,
            "cases": cases,
        }

    def test_W16_02(self) -> None:
        with self.case("W16-02-a"):
            with W16Stand() as stand:
                server_before = stand.docker_inspect_server()
                slow_plan = self._slow_plan("SEL-W16-SLOW")
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(
                    variant_id="W16-02-a",
                    selection_id="SEL-W16-SLOW",
                    plan=slow_plan,
                    plan_name="plan-w16-slow.json",
                )
                marker_a = stand.marker_dir_rel("lock-a")
                marker_b = stand.marker_dir_rel("lock-b")
                resp_a, resp_b, exit_a, exit_b, inspect_during, lock_during = concurrent_test_lock_probe(
                    stand,
                    task=task_num,
                    selection_id="SEL-W16-SLOW",
                    events_a=".cursor/tmp/w16-lock-a.jsonl",
                    results_a=".cursor/tmp/w16-lock-a.json",
                    events_b=".cursor/tmp/w16-lock-b.jsonl",
                    results_b=".cursor/tmp/w16-lock-b.json",
                    marker_a=marker_a,
                    marker_b=marker_b,
                    release_rel=".cursor/tmp/w16-lock-release",
                )
                guard_w16_cli(stand, resp_a, variant_id="W16-02-a-first", op="test", exit_code=exit_a)
                guard_w16_cli(stand, resp_b, variant_id="W16-02-a-second", op="test", exit_code=exit_b)
                self.assertTrue(inspect_during, "RED: во время первого запуска нет контейнера f-logic-tests")
                self.assertEqual(inspect_during.get("name"), "f-logic-tests")
                self.assertTrue(inspect_during.get("id"))
                lock_run = lock_during.get("runId")
                owner_run = inspect_during.get("ownerRunId")
                self.assertEqual(lock_run, owner_run, "lock и inspect должны указывать одного владельца")
                winner_run = lock_run
                self.assertIn(winner_run, {"w16-lock-a", "w16-lock-b"})
                if winner_run == "w16-lock-a":
                    self.assertEqual(resp_b.get("status"), "BLOCKED")
                    self.assertEqual(resp_b.get("reason"), "test_run_in_progress")
                    self.assertEqual(exit_b, 4)
                    self.assertNotEqual(resp_a.get("status"), "BLOCKED")
                    winner_marker = stand.root / marker_a
                    loser_marker = stand.root / marker_b
                else:
                    self.assertEqual(resp_a.get("status"), "BLOCKED")
                    self.assertEqual(resp_a.get("reason"), "test_run_in_progress")
                    self.assertEqual(exit_a, 4)
                    self.assertNotEqual(resp_b.get("status"), "BLOCKED")
                    winner_marker = stand.root / marker_b
                    loser_marker = stand.root / marker_a
                self.assertTrue(
                    winner_marker.is_dir() and any(winner_marker.glob("*.marker")),
                    f"победитель {winner_run}: нет маркера старта",
                )
                self.assertFalse(
                    loser_marker.is_dir() and any(loser_marker.glob("*.marker")),
                    "проигравший не должен стартовать тело",
                )
                self.assertEqual(inspect_during.get("ownerRunId"), winner_run)
                server_after = stand.docker_inspect_server()
                if server_before or server_after:
                    self.assertEqual(
                        (server_before or {}).get("id"),
                        (server_after or {}).get("id"),
                        "сервер f-logic-server должен сохранить Docker ID",
                    )
                else:
                    self.assertIsNone(server_before)
                    self.assertIsNone(server_after)

        with self.case("W16-02-b-foreign-owner"):
            with W16Stand() as stand:
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(variant_id="W16-02-b")
                foreign_owner = "foreign-owner-real"
                inspect_before = stand.ensure_foreign_tests_container(foreign_owner)
                foreign_id = inspect_before.get("id")
                resp = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02b.jsonl",
                        results_rel=".cursor/tmp/w16-02b.json",
                        run_id="w16-02b",
                    ),
                    request_id="w16-02-b",
                    task=task_num,
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-02-b-foreign-owner",
                    op="test",
                    request_id="w16-02-b",
                )
                exit_b = stand.proc_exit("w16-02-b")
                self.assertEqual(exit_b, 4, "чужой владелец — BLOCKED exit 4 как W06-03-b")
                self.assertEqual(resp.get("status"), "BLOCKED")
                self.assertEqual(resp.get("reason"), "container_owner_mismatch")
                inspect_after = stand.docker_inspect_tests()
                self.assertEqual(inspect_after and inspect_after.get("id"), foreign_id)
                self.assertEqual(inspect_after and inspect_after.get("ownerRunId"), foreign_owner)
                self.assertTrue(inspect_after and inspect_after.get("running"))

        with self.case("W16-02-c-stale-lock"):
            with W16Stand() as stand:
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(variant_id="W16-02-c-stale")
                stand.write_text(
                    ".cursor/workflow-test-lock.json",
                    json.dumps(
                        {"schema": 1, "runId": "stale-w16", "ownerLabel": "stale", "containerName": "f-logic-tests"},
                        sort_keys=True,
                    )
                    + "\n",
                )
                resp = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02c.jsonl",
                        results_rel=".cursor/tmp/w16-02c.json",
                        run_id="w16-02c-new",
                    ),
                    request_id="w16-02-c-1",
                    task=task_num,
                )
                guard_w16_cli(stand, resp, variant_id="W16-02-c-stale-lock-block", op="test")
                self.assertEqual(resp.get("status"), "BLOCKED")
                self.assertEqual(resp.get("reason"), "test_run_in_progress")

        with self.case("W16-02-c-timeout-recovery"):
            with W16Stand() as stand:
                slow_plan = self._slow_plan("SEL-W16-02-HUNG", follow=True)
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(
                    variant_id="W16-02-c-timeout",
                    selection_id="SEL-W16-02-HUNG",
                    plan=slow_plan,
                    plan_name="plan-w16-timeout.json",
                )
                marker_rel = stand.marker_dir_rel("02-c-timeout")
                stand.enable_marker_dir(marker_rel)
                stand.stand_env["F_LOGIC_PLAN_SLOW_MS"] = "20000"
                events_hung_rel = ".cursor/tmp/w16-02c-hung.jsonl"
                results_hung_rel = ".cursor/tmp/w16-02c-hung.json"
                hung = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-02-HUNG",
                        events_rel=events_hung_rel,
                        results_rel=results_hung_rel,
                        run_id="w16-02c-hung",
                        timeout=2,
                    ),
                    request_id="w16-02-c-hung",
                    task=task_num,
                )
                guard_w16_cli(stand, hung, variant_id="W16-02-c-hung", op="test", request_id="w16-02-c-hung")
                self.assertTrue(
                    stand.wait_marker(marker_rel, "W16-CTL-SLOW", timeout_s=5)
                    or any(e.get("kind") == "start" for e in stand.read_events(events_hung_rel)),
                    "RED: timeout-recovery без старта тела",
                )
                self.assertEqual(hung.get("status"), "FAILED")
                self.assertEqual(hung.get("reason"), "test_external_timeout")
                self.assertEqual(stand.proc_exit("w16-02-c-hung"), 1)
                events_hung = stand.read_events(events_hung_rel)
                outcomes = {
                    e.get("caseId"): e.get("outcome")
                    for e in events_hung
                    if e.get("kind") == "finish"
                }
                self.assertEqual(outcomes.get("W16-CTL-SLOW"), "CANCELLED")
                self.assertEqual(outcomes.get("W16-CTL-FOLLOW"), "MISSING")
                leftover = stand.docker_inspect_tests()
                if leftover and leftover.get("ownerRunId") == "w16-02c-hung":
                    self.fail(f"свой контейнер не очищен после внешнего таймаута: {leftover!r}")
                self.assertFalse((stand.root / ".cursor/workflow-test-lock.json").is_file())
                stand.materialize_w16_assignment_plan(_root)
                retry_marker = stand.marker_dir_rel("02-c-retry")
                stand.enable_marker_dir(retry_marker)
                retry = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02c2.jsonl",
                        results_rel=".cursor/tmp/w16-02c2.json",
                        run_id="w16-02c2",
                    ),
                    request_id="w16-02-c-2",
                    task=task_num,
                )
                guard_w16_cli(stand, retry, variant_id="W16-02-c-stale-lock-retry", op="test", request_id="w16-02-c-2")
                self.assertEqual(retry.get("status"), "OK")
                self.assertEqual(retry.get("reason"), "test_completed")
                leftover_after = stand.docker_inspect_tests()
                if leftover_after and leftover_after.get("ownerRunId") == "w16-02c2":
                    self.fail(f"остаточный свой контейнер после повтора: {leftover_after!r}")

        with self.case("W16-02-c-restart"):
            with W16Stand() as stand:
                slow_plan = self._slow_plan("SEL-W16-02-RESTART-HUNG")
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(
                    variant_id="W16-02-c-restart",
                    selection_id="SEL-W16-02-RESTART-HUNG",
                    plan=slow_plan,
                    plan_name="plan-w16-restart.json",
                )
                hung_run_id = "w16-02-restart-hung"
                marker_hung = stand.marker_dir_rel("02-restart-hung")
                release_rel = ".cursor/tmp/w16-restart-release"
                stand.enable_marker_dir(marker_hung)
                stand.enable_hold_release(release_rel, emergency_ms=60000)
                hung_proc = stand.start_test_op_background(
                    self._assigned_payload(
                        selection_id="SEL-W16-02-RESTART-HUNG",
                        events_rel=".cursor/tmp/w16-02-restart-hung.jsonl",
                        results_rel=".cursor/tmp/w16-02-restart-hung.json",
                        run_id=hung_run_id,
                        timeout=120,
                    ),
                    request_id="w16-02-c-restart-hung",
                    task=task_num,
                )
                try:
                    self.assertTrue(
                        stand.wait_marker(marker_hung, "W16-CTL-SLOW", timeout_s=30),
                        "RED: restart A без маркера старта",
                    )
                    deadline = time.time() + 30
                    container_a_id: str | None = None
                    while time.time() < deadline:
                        lock_payload: dict[str, Any] = {}
                        lock_path = stand.root / ".cursor/workflow-test-lock.json"
                        if lock_path.is_file():
                            try:
                                lock_payload = json.loads(lock_path.read_text(encoding="utf-8"))
                            except (OSError, json.JSONDecodeError):
                                lock_payload = {}
                        inspect = stand.docker_inspect_tests()
                        if (
                            lock_payload.get("runId") == hung_run_id
                            and (inspect or {}).get("ownerRunId") == hung_run_id
                            and inspect
                            and inspect.get("id")
                        ):
                            container_a_id = inspect.get("id")
                            break
                        if hung_proc.poll() is not None:
                            break
                        time.sleep(0.05)
                    self.assertTrue(
                        container_a_id,
                        "RED: обрыв не зафиксировал незавершённый свой запуск (lock/runId и контейнер)",
                    )
                    hung_proc.kill()
                    hung_proc.wait(timeout=60)
                    inspect_after_kill = stand.docker_inspect_tests()
                    self.assertTrue(
                        inspect_after_kill and inspect_after_kill.get("running"),
                        "RED: контейнер A должен остаться живым после обрыва управляющего CLI",
                    )
                    self.assertEqual(inspect_after_kill.get("id"), container_a_id)
                    marker_b = stand.marker_dir_rel("02-restart-b")
                    stand.enable_marker_dir(marker_b)
                    resp, exit_code = stand.run_test_op_restarted_manager(
                        self._assigned_payload(
                            selection_id="SEL-W16-02-RESTART-HUNG",
                            events_rel=".cursor/tmp/w16-02-restart.jsonl",
                            results_rel=".cursor/tmp/w16-02-restart.json",
                            run_id="w16-02-restart",
                        ),
                        request_id="w16-02-c-restart",
                        task=task_num,
                    )
                    guard_w16_cli(
                        stand,
                        resp,
                        variant_id="W16-02-c-restart",
                        op="test",
                        request_id="w16-02-c-restart",
                        exit_code=exit_code,
                    )
                    self.assertEqual(resp.get("status"), "BLOCKED")
                    self.assertEqual(resp.get("reason"), "test_run_in_progress")
                    self.assertEqual(exit_code, 4)
                    self.assertFalse(
                        (stand.root / marker_b).is_dir() and any((stand.root / marker_b).glob("*.marker")),
                        "RED: маркер старта B при BLOCKED второго CLI",
                    )
                    stand.release_hold(release_rel)
                    gone_deadline = time.time() + 30
                    while time.time() < gone_deadline and stand.docker_inspect_tests():
                        time.sleep(0.1)
                    if stand.docker_inspect_tests() and stand.docker_inspect_tests().get("id") == container_a_id:
                        subprocess.run(["docker", "stop", container_a_id], capture_output=True, text=True, timeout=60)
                        subprocess.run(["docker", "rm", container_a_id], capture_output=True, text=True, timeout=60)
                    self.assertIsNone(stand.docker_inspect_tests())
                    stand.materialize_w16_assignment_plan(_root)
                    marker_rel_c = stand.marker_dir_rel("02-restart-c")
                    stand.enable_marker_dir(marker_rel_c)
                    resp_c = stand.run_test_op(
                        self._assigned_payload(
                            selection_id="SEL-W16-01",
                            events_rel=".cursor/tmp/w16-02-restart-c.jsonl",
                            results_rel=".cursor/tmp/w16-02-restart-c.json",
                            run_id="w16-02-restart-c",
                        ),
                        request_id="w16-02-c-restart-c",
                        task=task_num,
                    )
                    guard_w16_cli(
                        stand,
                        resp_c,
                        variant_id="W16-02-c-restart-c",
                        op="test",
                        request_id="w16-02-c-restart-c",
                    )
                    if resp_c.get("status") == "OK":
                        stand.assert_markers(marker_rel_c, MARKER_IDS, absent=["W16-M1-C"])
                finally:
                    stand.release_hold(release_rel)
                    if hung_proc.poll() is None:
                        hung_proc.kill()
                    try:
                        hung_proc.wait(timeout=60)
                    except subprocess.TimeoutExpired:
                        hung_proc.kill()
                        hung_proc.wait(timeout=30)

        with self.case("W16-02-c-id-mismatch"):
            with W16Stand() as stand:
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(variant_id="W16-02-c-mismatch")
                inspect_before = stand.ensure_named_tests_container(
                    "w16-own-mismatch",
                    owner_label="w16-stand",
                )
                stand.write_text(
                    ".cursor/workflow-test-lock.json",
                    json.dumps(
                        {
                            "schema": 1,
                            "runId": "w16-02-mismatch",
                            "ownerLabel": "w16-stand",
                            "containerName": "f-logic-tests",
                            "containerId": "sha256:not-the-actual-id",
                        },
                        sort_keys=True,
                    )
                    + "\n",
                )
                resp = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02-mismatch.jsonl",
                        results_rel=".cursor/tmp/w16-02-mismatch.json",
                        run_id="w16-02-mismatch",
                    ),
                    request_id="w16-02-c-id-mismatch",
                    task=task_num,
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-02-c-id-mismatch",
                    op="test",
                    request_id="w16-02-c-id-mismatch",
                )
                self.assertEqual(resp.get("status"), "BLOCKED")
                self.assertNotEqual(
                    resp.get("reason"),
                    "test_run_in_progress",
                    "несовпадение ID не должно маскироваться stale-lock с другим runId",
                )
                inspect_after = stand.docker_inspect_tests()
                self.assertEqual(inspect_after and inspect_after.get("id"), inspect_before.get("id"))
                self.assertTrue(inspect_after and inspect_after.get("running"))

        with self.case("W16-02-c-docker-unavailable"):
            with W16Stand() as stand:
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(variant_id="W16-02-c-docker")
                inspect_before = stand.ensure_named_tests_container(
                    "w16-own-docker",
                    owner_label="w16-stand",
                )
                stand.write_text(
                    ".cursor/workflow-test-lock.json",
                    json.dumps(
                        {
                            "schema": 1,
                            "runId": "w16-02-docker",
                            "ownerLabel": "w16-stand",
                            "containerName": "f-logic-tests",
                            "containerId": inspect_before.get("id"),
                        },
                        sort_keys=True,
                    )
                    + "\n",
                )
                resp = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02-docker.jsonl",
                        results_rel=".cursor/tmp/w16-02-docker.json",
                        run_id="w16-02-docker",
                    ),
                    request_id="w16-02-c-docker-unavailable",
                    env=docker_unavailable_env(),
                    task=task_num,
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-02-c-docker-unavailable",
                    op="test",
                    request_id="w16-02-c-docker-unavailable",
                )
                self.assertEqual(resp.get("status"), "BLOCKED")
                self.assertNotEqual(
                    resp.get("reason"),
                    "test_run_in_progress",
                    "недоступный Docker не должен маскироваться stale-lock с другим runId",
                )
                self.assertTrue((stand.root / ".cursor/workflow-test-lock.json").is_file())
                inspect_after = stand.docker_inspect_tests()
                self.assertEqual(inspect_after and inspect_after.get("id"), inspect_before.get("id"))


    def _prepare_evidence_chain(self, stand: W16Stand, *, variant_id: str) -> dict:
        plan = load_fixture("plan-w16-two-in-file.json")
        task_root, task_num = stand.prepare_strict_two_step_task(variant_id=variant_id)
        assign_rel = stand.materialize_w16_assignment_plan(task_root)
        assign = stand.drive_assignment(task_root, task_num, variant_id=variant_id)
        step0100 = task_root.replace(task_root.split("/")[-1], "0100-tests.md")
        resp, marker_rel, events_rel, results_rel = self._marker_run(
            stand,
            variant_id=variant_id,
            run_id=f"{variant_id}-run",
            selection_id="SEL-W16-01",
            task=task_num,
            plan_rel=assign_rel,
            from_assignment=True,
        )
        if not (stand.root / results_rel).is_file() or not (stand.root / events_rel).is_file():
            raise AssertionError(
                f"{variant_id}: CLI не выдал results/events, digest не подставляется: {resp!r}"
            )
        report = json.loads(stand.read_text(results_rel))
        report_rel = results_rel
        digest = self._cli_digest(stand, results_rel)
        assignment_id = assign.get("assignmentId") or assign.get("assignment") or task_num
        evidence = {
            "runId": report.get("runId") or (resp.get("data") or {}).get("runId") or f"{variant_id}-run",
            "assignment": assignment_id,
            "launch": assign.get("launch") or "L1",
            "revision": report.get("revision"),
            "digest": digest,
            "resultsPath": report_rel,
            "eventsPath": events_rel,
            "log": stand.write_cli_log(f".cursor/tmp/{variant_id}-cli.log"),
            "variant": "default",
        }
        return {
            "plan": plan,
            "task_root": task_root,
            "task_num": task_num,
            "assign": assign,
            "step0100": step0100,
            "resp": resp,
            "marker_rel": marker_rel,
            "events_rel": events_rel,
            "results_rel": results_rel,
            "report": report,
            "report_rel": report_rel,
            "digest": digest,
            "evidence": evidence,
        }

    def _accept_w16_03_tests(
        self,
        stand: W16Stand,
        *,
        task_root: str,
        task_num: str,
        assign: dict,
        variant_id: str,
        plan: dict,
    ) -> dict:
        step0100 = task_root.replace(task_root.split("/")[-1], "0100-tests.md")
        test_resp, marker_rel, events_rel, results_rel = self._marker_run(
            stand,
            variant_id=f"{variant_id}-tests",
            run_id=f"{variant_id}-tests",
            selection_id="SEL-W16-01",
            task=task_num,
            from_assignment=True,
        )
        assert_test_completed_with_markers(
            stand,
            test_resp,
            variant_id=f"{variant_id}-tests-test",
            marker_rel=marker_rel,
            case_ids=MARKER_IDS,
            events_rel=events_rel,
            results_rel=results_rel,
            plan=plan,
        )
        tests_digest = self._cli_digest(stand, results_rel)
        assignment_id = assign.get("assignmentId") or assign.get("assignment") or task_num
        tests_evidence = {
            "runId": (test_resp.get("data") or {}).get("runId") or f"{variant_id}-tests",
            "assignment": assignment_id,
            "launch": (assign.get("launch") or "L1"),
            "revision": (test_resp.get("data") or {}).get("revision"),
            "digest": tests_digest,
            "resultsPath": results_rel,
            "eventsPath": events_rel,
            "log": stand.write_cli_log(f".cursor/tmp/{variant_id}-tests.log"),
            "selectionId": "SEL-W16-01",
        }
        complete_tests = stand.run_op(
            "step-complete",
            {"step": "0100", "path": step0100, "evidence": tests_evidence},
            actor="executor",
            task=task_num,
            step="0100",
            request_id=f"{variant_id}-complete-tests",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, complete_tests, variant_id=f"{variant_id}-complete-tests", op="step-complete")
        sub_tests = stand.run_op(
            "submit",
            {"resultPath": results_rel, "digest": tests_digest, "eventsPath": events_rel},
            actor="orchestrator",
            task=task_num,
            request_id=f"{variant_id}-submit-tests",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, sub_tests, variant_id=f"{variant_id}-submit-tests", op="submit")
        review_next = stand.next(
            request_id=f"{variant_id}-review-tests",
            extra_payload=w05_support.default_next_payload(),
        )
        assert_cli(stand, review_next, variant_id=f"{variant_id}-review-tests", op="next")
        review_data = review_next.get("data") or {}
        self.assertEqual(review_data.get("phase"), "REVIEW_TESTS", msg=review_next)
        stand.register(
            task=task_num,
            actor="orchestrator",
            payload={
                "agentId": "rev16",
                "chatId": review_data.get("chatId") or "G-w16",
                "modelId": review_data.get("modelId") or "grok",
                "role": "reviewer",
            },
            request_id=f"{variant_id}-review-reg",
        )
        summary = full_review_summary(task=task_num, data=review_data, verdict="PASS", phase="TESTS")
        review_rel = f".cursor/{variant_id}-review.json"
        review_digest = stand.write_review_summary(review_rel, summary)
        passed = stand.run_op(
            "review",
            {"reportPath": review_rel, "digest": review_digest},
            actor="orchestrator",
            request_id=f"{variant_id}-review-pass",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, passed, variant_id=f"{variant_id}-review-pass", op="review")
        self.assertEqual(passed.get("status"), "OK", msg=passed)
        before_save = stand.next(
            request_id=f"{variant_id}-before-save",
            extra_payload=w05_support.default_next_payload(),
        )
        if (before_save.get("data") or {}).get("phase") == "IMPLEMENTATION":
            self.fail("RED: IMPLEMENTATION выдан до save и check")
        task_dir = str(Path(task_root).parent)
        stand.save_and_check_tests_manifest(
            task_root,
            includes=[
                f"{task_dir}/0100-tests.md",
                f"{task_dir}/media/0000/tests/fixtures/plan-w16-two-in-file.json",
            ],
        )
        impl = stand.next(request_id=f"{variant_id}-impl", extra_payload=w05_support.default_next_payload())
        assert_cli(stand, impl, variant_id=f"{variant_id}-impl", op="next")
        self.assertEqual((impl.get("data") or {}).get("phase"), "IMPLEMENTATION", msg=impl)
        impl_data = impl.get("data") or {}
        stand.register(
            task=task_num,
            actor="orchestrator",
            payload={
                "agentId": "ex16-impl",
                "chatId": impl_data.get("chatId") or "C-w16-impl",
                "modelId": impl_data.get("modelId") or "composer-2.5",
                "role": "executor",
            },
            request_id=f"{variant_id}-impl-reg",
        )
        return impl_data

    def test_W16_03(self) -> None:
        plan = load_fixture("plan-w16-two-in-file.json")

        with self.case("W16-03-a"):
            with W16Stand() as stand:
                task_root, task_num = stand.prepare_strict_two_step_task(variant_id="W16-03-a")
                stand.materialize_w16_assignment_plan(task_root)
                assign = stand.drive_assignment(task_root, task_num, variant_id="W16-03-a")
                step0100 = task_root.replace(task_root.split("/")[-1], "0100-tests.md")
                step0200 = task_root.replace(task_root.split("/")[-1], "0200-core.md")
                step0300 = task_root.replace(task_root.split("/")[-1], "0300-boundary.md")
                test_resp, marker_rel, events_rel, results_rel = self._marker_run(
                    stand,
                    variant_id="03-a-tests",
                    run_id="w16-03a-tests",
                    selection_id="SEL-W16-01",
                    task=task_num,
                    from_assignment=True,
                )
                assert_test_completed_with_markers(
                    stand,
                    test_resp,
                    variant_id="W16-03-a-tests-test",
                    marker_rel=marker_rel,
                    case_ids=MARKER_IDS,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    plan=plan,
                )
                tests_digest = self._cli_digest(stand, results_rel)
                assignment_id = assign.get("assignmentId") or assign.get("assignment") or task_num
                tests_evidence = {
                    "runId": (test_resp.get("data") or {}).get("runId") or "w16-03a-tests",
                    "assignment": assignment_id,
                    "launch": (assign.get("launch") or "L1"),
                    "revision": (test_resp.get("data") or {}).get("revision"),
                    "digest": tests_digest,
                    "resultsPath": results_rel,
                    "eventsPath": events_rel,
                    "log": stand.write_cli_log(".cursor/tmp/w16-03a-tests.log"),
                    "selectionId": "SEL-W16-01",
                }
                complete_tests = stand.run_op(
                    "step-complete",
                    {"step": "0100", "path": step0100, "evidence": tests_evidence},
                    actor="executor",
                    task=task_num,
                    step="0100",
                    request_id="w16-03a-complete-tests",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, complete_tests, variant_id="W16-03-a-complete-tests", op="step-complete")
                sub_tests = stand.run_op(
                    "submit",
                    {"resultPath": results_rel, "digest": tests_digest, "eventsPath": events_rel},
                    actor="orchestrator",
                    task=task_num,
                    request_id="w16-03a-submit-tests",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, sub_tests, variant_id="W16-03-a-submit-tests", op="submit")
                review_next = stand.next(
                    request_id="w16-03a-review-tests",
                    extra_payload=w05_support.default_next_payload(),
                )
                assert_cli(stand, review_next, variant_id="W16-03-a-review-tests", op="next")
                review_data = review_next.get("data") or {}
                self.assertEqual(review_data.get("phase"), "REVIEW_TESTS", msg=review_next)
                stand.register(
                    task=task_num,
                    actor="orchestrator",
                    payload={
                        "agentId": "rev16",
                        "chatId": review_data.get("chatId") or "G-w16",
                        "modelId": review_data.get("modelId") or "grok",
                        "role": "reviewer",
                    },
                    request_id="w16-03a-review-reg",
                )
                summary = full_review_summary(task=task_num, data=review_data, verdict="PASS", phase="TESTS")
                review_rel = ".cursor/w16-03a-review.json"
                review_digest = stand.write_review_summary(review_rel, summary)
                passed = stand.run_op(
                    "review",
                    {"reportPath": review_rel, "digest": review_digest},
                    actor="orchestrator",
                    request_id="w16-03a-review-pass",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, passed, variant_id="W16-03-a-review-pass", op="review")
                self.assertEqual(passed.get("status"), "OK", msg=passed)
                before_save = stand.next(
                    request_id="w16-03a-before-save",
                    extra_payload=w05_support.default_next_payload(),
                )
                if (before_save.get("data") or {}).get("phase") == "IMPLEMENTATION":
                    self.fail("RED: IMPLEMENTATION выдан до save и check")
                task_dir = str(Path(task_root).parent)
                stand.save_and_check_tests_manifest(
                    task_root,
                    includes=[
                        f"{task_dir}/0100-tests.md",
                        f"{task_dir}/media/0000/tests/fixtures/plan-w16-two-in-file.json",
                    ],
                )
                impl = stand.next(request_id="w16-03a-impl", extra_payload=w05_support.default_next_payload())
                assert_cli(stand, impl, variant_id="W16-03-a-impl", op="next")
                self.assertEqual((impl.get("data") or {}).get("phase"), "IMPLEMENTATION", msg=impl)
                impl_data = impl.get("data") or {}
                stand.register(
                    task=task_num,
                    actor="orchestrator",
                    payload={
                        "agentId": "ex16-impl",
                        "chatId": impl_data.get("chatId") or "C-w16-impl",
                        "modelId": impl_data.get("modelId") or "composer-2.5",
                        "role": "executor",
                    },
                    request_id="w16-03a-impl-reg",
                )
                self.assertNotEqual(stand.step_status(step0100), "in-progress")
                plan_step1 = _one_case_plan(
                    run_id="w16-03a-step1",
                    selection_id="SEL-W16-02",
                    path="test/fixtures/workflow-plan-stand/w16/only-marker-a.test.mjs",
                    full_name="[W16-S1-A] single marker A",
                    case_id="W16-S1-A",
                )
                stand.materialize_w16_assignment_plan(
                    task_root,
                    selection_id="SEL-W16-02",
                    plan=plan_step1,
                    plan_name="plan-w16-step1.json",
                    step_file="0200-core.md",
                )
                start1 = stand.run_op(
                    "step-start",
                    {"step": "0200", "path": step0200},
                    actor="executor",
                    task=task_num,
                    step="0200",
                    request_id="w16-03a-start-1",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, start1, variant_id="W16-03-a-start-1", op="step-start")
                marker1 = stand.marker_dir_rel("03-a-step1")
                stand.enable_marker_dir(marker1)
                events1 = ".cursor/tmp/w16-03a-step1.jsonl"
                results1 = ".cursor/tmp/w16-03a-step1.json"
                test1 = stand.run_test_op(
                    {
                        **self._assigned_payload(
                            selection_id="SEL-W16-02",
                            events_rel=events1,
                            results_rel=results1,
                            run_id="w16-03a-step1",
                        ),
                        "phase": "IMPLEMENTATION",
                    },
                    request_id="w16-03a-test-1",
                    task=task_num,
                )
                assert_test_completed_with_markers(
                    stand,
                    test1,
                    variant_id="W16-03-a-test-1",
                    marker_rel=marker1,
                    case_ids=["W16-S1-A"],
                    events_rel=events1,
                    results_rel=results1,
                    plan=plan_step1,
                    orphan_id="W16-M1-C",
                )
                digest1 = self._cli_digest(stand, results1)
                log1 = stand.write_cli_log(".cursor/tmp/w16-03a-step1.log")
                evidence1 = {
                    "runId": (test1.get("data") or {}).get("runId") or "w16-03a-step1",
                    "assignment": impl_data.get("assignment") or assignment_id,
                    "launch": impl_data.get("launch") or assign.get("launch") or "L1",
                    "revision": (test1.get("data") or {}).get("revision"),
                    "digest": digest1,
                    "resultsPath": results1,
                    "eventsPath": events1,
                    "log": log1,
                    "selectionId": "SEL-W16-02",
                }
                complete1 = stand.run_op(
                    "step-complete",
                    {"step": "0200", "path": step0200, "evidence": evidence1},
                    actor="executor",
                    task=task_num,
                    step="0200",
                    request_id="w16-03a-complete-1",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, complete1, variant_id="W16-03-a-complete-1", op="step-complete")
                self.assertEqual(stand.step_status(step0200), "done")
                self.assertNotEqual(stand.step_status(step0300), "done")
                self.assertTrue(stand.task_map_step_checked(task_root, "0200"))
                self.assertFalse(stand.task_map_step_checked(task_root, "0300"))
                plan_step2 = _one_case_plan(
                    run_id="w16-03a-step2",
                    selection_id="SEL-W16-03",
                    path="test/fixtures/workflow-plan-stand/w16/only-marker-b.test.mjs",
                    full_name="[W16-S1-B] single marker B",
                    case_id="W16-S1-B",
                )
                stand.materialize_w16_assignment_plan(
                    task_root,
                    selection_id="SEL-W16-03",
                    plan=plan_step2,
                    plan_name="plan-w16-step2.json",
                    step_file="0300-boundary.md",
                )
                start2 = stand.run_op(
                    "step-start",
                    {"step": "0300", "path": step0300},
                    actor="executor",
                    task=task_num,
                    step="0300",
                    request_id="w16-03a-start-2",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, start2, variant_id="W16-03-a-start-2", op="step-start")
                marker2 = stand.marker_dir_rel("03-a-step2")
                stand.enable_marker_dir(marker2)
                events2 = ".cursor/tmp/w16-03a-step2.jsonl"
                results2 = ".cursor/tmp/w16-03a-step2.json"
                test2 = stand.run_test_op(
                    {
                        **self._assigned_payload(
                            selection_id="SEL-W16-03",
                            events_rel=events2,
                            results_rel=results2,
                            run_id="w16-03a-step2",
                        ),
                        "phase": "IMPLEMENTATION",
                    },
                    request_id="w16-03a-test-2",
                    task=task_num,
                )
                assert_test_completed_with_markers(
                    stand,
                    test2,
                    variant_id="W16-03-a-test-2",
                    marker_rel=marker2,
                    case_ids=["W16-S1-B"],
                    events_rel=events2,
                    results_rel=results2,
                    plan=plan_step2,
                    orphan_id="W16-M1-C",
                )
                digest2 = self._cli_digest(stand, results2)
                log2 = stand.write_cli_log(".cursor/tmp/w16-03a-step2.log")
                evidence2 = {
                    "runId": (test2.get("data") or {}).get("runId") or "w16-03a-step2",
                    "assignment": impl_data.get("assignment") or assignment_id,
                    "launch": impl_data.get("launch") or assign.get("launch") or "L1",
                    "revision": (test2.get("data") or {}).get("revision"),
                    "digest": digest2,
                    "resultsPath": results2,
                    "eventsPath": events2,
                    "log": log2,
                    "selectionId": "SEL-W16-03",
                }
                complete2 = stand.run_op(
                    "step-complete",
                    {"step": "0300", "path": step0300, "evidence": evidence2},
                    actor="executor",
                    task=task_num,
                    step="0300",
                    request_id="w16-03a-complete-2",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, complete2, variant_id="W16-03-a-complete-2", op="step-complete")
                stand.materialize_w16_assignment_plan(
                    task_root,
                    selection_id="SEL-W16-TASK",
                    plan=plan,
                    plan_name="plan-w16-task.json",
                    scope="task",
                )
                marker_task = stand.marker_dir_rel("03-a-task")
                stand.enable_marker_dir(marker_task)
                events_task = ".cursor/tmp/w16-03a-task.jsonl"
                results_task = ".cursor/tmp/w16-03a-task.json"
                test_task = stand.run_test_op(
                    {
                        **self._assigned_payload(
                            selection_id="SEL-W16-TASK",
                            events_rel=events_task,
                            results_rel=results_task,
                            run_id="w16-03a-task",
                        ),
                        "scope": "task",
                        "phase": "IMPLEMENTATION",
                    },
                    request_id="w16-03a-test-task",
                    task=task_num,
                )
                assert_test_completed_with_markers(
                    stand,
                    test_task,
                    variant_id="W16-03-a-test-task",
                    marker_rel=marker_task,
                    case_ids=MARKER_IDS,
                    events_rel=events_task,
                    results_rel=results_task,
                    plan=plan,
                )
                digest_task = self._cli_digest(stand, results_task)
                stand.write_cli_log(".cursor/tmp/w16-03a-task.log")
                events_before = count_epic_events(stand)
                sub = stand.run_op(
                    "submit",
                    {"resultPath": results_task, "digest": digest_task, "eventsPath": events_task},
                    actor="orchestrator",
                    task=task_num,
                    request_id="w16-03a-submit",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, sub, variant_id="W16-03-a-submit", op="submit")
                self.assertEqual(count_epic_events(stand), events_before + 1)
                sub2 = stand.run_op(
                    "submit",
                    {"resultPath": results_task, "digest": digest_task, "eventsPath": events_task},
                    actor="orchestrator",
                    task=task_num,
                    request_id="w16-03a-submit",
                    expected_seq=queue_seq(stand) - 1,
                )
                self.assertTrue((sub2.get("data") or {}).get("replay"))
                review_impl = stand.next(
                    request_id="w16-03a-review-next",
                    extra_payload=w05_support.default_next_payload(),
                )
                data = review_impl.get("data") or {}
                self.assertEqual(review_impl.get("status"), "OK")
                self.assertEqual((data.get("role") or data.get("assignmentRole")), "reviewer")


        mutation_fields = (
            ("runId", "other-run", "runId"),
            ("eventsPath", ".cursor/tmp/foreign-ev.jsonl", "eventsPath"),
            ("assignment", "A-foreign", "assignment"),
            ("revision", "rev-foreign", "revision"),
            ("log", ".cursor/tmp/foreign-log.json", "log"),
            ("variant", "mutated", "variant"),
        )

        with self.case("W16-03-b-digest"):
            with W16Stand() as stand:
                ctx = self._prepare_evidence_chain(stand, variant_id="W16-03-b-digest")
                start = stand.run_op(
                    "step-start",
                    {"step": "0100", "path": ctx["step0100"]},
                    actor="executor",
                    task=ctx["task_num"],
                    step="0100",
                    request_id="w16-03b-digest-start",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, start, variant_id="W16-03-b-digest-start", op="step-start")
                complete = stand.run_op(
                    "step-complete",
                    {
                        "step": "0100",
                        "path": ctx["step0100"],
                        "evidence": {**ctx["evidence"], "digest": "0" * 64},
                    },
                    actor="executor",
                    task=ctx["task_num"],
                    step="0100",
                    request_id="w16-03b-digest-complete",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, complete, variant_id="W16-03-b-digest-complete", op="step-complete")
                self._refuse_progress(
                    stand,
                    complete,
                    variant_id="W16-03-b-digest",
                    step_path=ctx["step0100"],
                    broken="digest",
                )

        with self.case("W16-03-b-missing-events"):
            with W16Stand() as stand:
                ctx = self._prepare_evidence_chain(stand, variant_id="W16-03-b-ev")
                start = stand.run_op(
                    "step-start",
                    {"step": "0100", "path": ctx["step0100"]},
                    actor="executor",
                    task=ctx["task_num"],
                    step="0100",
                    request_id="w16-03b-ev-start",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, start, variant_id="W16-03-b-ev-start", op="step-start")
                complete = stand.run_op(
                    "step-complete",
                    {
                        "step": "0100",
                        "path": ctx["step0100"],
                        "evidence": {**ctx["evidence"], "eventsPath": ".cursor/tmp/missing-events.jsonl"},
                    },
                    actor="executor",
                    task=ctx["task_num"],
                    step="0100",
                    request_id="w16-03b-no-ev",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, complete, variant_id="W16-03-b-missing-events", op="step-complete")
                self._refuse_progress(
                    stand,
                    complete,
                    variant_id="W16-03-b-missing-events",
                    step_path=ctx["step0100"],
                    broken="events",
                )

        with self.case("W16-03-b-fail"):
            with W16Stand() as stand:
                fail_plan = _one_case_plan(
                    run_id="w16-03-fail",
                    selection_id="SEL-W16-03-FAIL",
                    path="test/fixtures/workflow-plan-stand/w16/controlled-fail.test.mjs",
                    full_name="[W16-CTL-FAIL] fail",
                    case_id="W16-CTL-FAIL",
                )
                self._assert_assigned_fail_or_skip(
                    stand,
                    variant_id="W16-03-b-fail",
                    selection_id="SEL-W16-03-FAIL",
                    plan=fail_plan,
                    plan_name="plan-w16-03-fail.json",
                    case_id="W16-CTL-FAIL",
                    outcome="FAIL",
                    run_id="w16-03-fail",
                )

        with self.case("W16-03-b-skip"):
            with W16Stand() as stand:
                skip_plan = _one_case_plan(
                    run_id="w16-03-skip",
                    selection_id="SEL-W16-03-SKIP",
                    path="test/fixtures/workflow-plan-stand/w16/skip-case.test.mjs",
                    full_name="[W16-SKIP-1] skipped",
                    case_id="W16-SKIP-1",
                )
                self._assert_assigned_fail_or_skip(
                    stand,
                    variant_id="W16-03-b-skip",
                    selection_id="SEL-W16-03-SKIP",
                    plan=skip_plan,
                    plan_name="plan-w16-03-skip.json",
                    case_id="W16-SKIP-1",
                    outcome="SKIP",
                    run_id="w16-03-skip",
                )

        for field, value, broken in mutation_fields:
            vid = f"W16-03-b-{field}"
            with self.case(vid):
                with W16Stand() as stand:
                    ctx = self._prepare_evidence_chain(stand, variant_id=vid)
                    start = stand.run_op(
                        "step-start",
                        {"step": "0100", "path": ctx["step0100"]},
                        actor="executor",
                        task=ctx["task_num"],
                        step="0100",
                        request_id=f"{vid}-start",
                        expected_seq=queue_seq(stand),
                    )
                    assert_cli(stand, start, variant_id=f"{vid}-start", op="step-start")
                    bad_evidence = dict(ctx["evidence"])
                    bad_evidence[field] = value
                    complete = stand.run_op(
                        "step-complete",
                        {"step": "0100", "path": ctx["step0100"], "evidence": bad_evidence},
                        actor="executor",
                        task=ctx["task_num"],
                        step="0100",
                        request_id=f"{vid}-complete",
                        expected_seq=queue_seq(stand),
                    )
                    assert_cli(stand, complete, variant_id=f"{vid}-complete", op="step-complete")
                    self._refuse_progress(
                        stand,
                        complete,
                        variant_id=vid,
                        step_path=ctx["step0100"],
                        broken=broken,
                    )

        with self.case("W16-03-b-duplicate"):
            with W16Stand() as stand:
                ctx = self._prepare_evidence_chain(stand, variant_id="W16-03-b-dup")
                events = stand.read_events(ctx["events_rel"])
                finishes = [e for e in events if e.get("kind") == "finish"]
                if finishes:
                    dup_line = json.dumps(finishes[0], ensure_ascii=False)
                    path = stand.root / ctx["events_rel"]
                    path.write_text(path.read_text(encoding="utf-8") + dup_line + "\n", encoding="utf-8")
                start = stand.run_op(
                    "step-start",
                    {"step": "0100", "path": ctx["step0100"]},
                    actor="executor",
                    task=ctx["task_num"],
                    step="0100",
                    request_id="w16-03b-dup-start",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, start, variant_id="W16-03-b-dup-start", op="step-start")
                complete = stand.run_op(
                    "step-complete",
                    {"step": "0100", "path": ctx["step0100"], "evidence": ctx["evidence"]},
                    actor="executor",
                    task=ctx["task_num"],
                    step="0100",
                    request_id="w16-03b-dup-complete",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, complete, variant_id="W16-03-b-dup-complete", op="step-complete")
                self._refuse_progress(
                    stand,
                    complete,
                    variant_id="W16-03-b-duplicate",
                    step_path=ctx["step0100"],
                    broken="duplicate",
                )

        with self.case("W16-03-b-arbitrary-evidence"):
            with W16Stand() as stand:
                task_root, task_num = stand.prepare_strict_two_step_task(variant_id="W16-03-b-arb")
                stand.drive_assignment(task_root, task_num, variant_id="W16-03-b-arb")
                step0100 = task_root.replace(task_root.split("/")[-1], "0100-tests.md")
                start = stand.run_op(
                    "step-start",
                    {"step": "0100", "path": step0100},
                    actor="executor",
                    task=task_num,
                    step="0100",
                    request_id="w16-03b-arb-start",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, start, variant_id="W16-03-b-arb-start", op="step-start")
                complete = stand.run_op(
                    "step-complete",
                    {"step": "0100", "path": step0100, "evidence": {"note": "arbitrary-nonempty"}},
                    actor="executor",
                    task=task_num,
                    step="0100",
                    request_id="w16-03b-arbitrary",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, complete, variant_id="W16-03-b-arbitrary", op="step-complete")
                self._refuse_progress(
                    stand,
                    complete,
                    variant_id="W16-03-b-arbitrary-evidence",
                    step_path=step0100,
                    broken="arbitrary-evidence",
                )

        for mixed_field, mixed_id in (("runId", "W16-03-b-mixed-runId"), ("eventsPath", "W16-03-b-mixed-eventsPath")):
            with self.case(mixed_id):
                with W16Stand() as stand:
                    plan = load_fixture("plan-w16-two-in-file.json")
                    task_root, task_num = stand.prepare_strict_two_step_task(variant_id=mixed_id)
                    stand.materialize_w16_assignment_plan(task_root)
                    assign = stand.drive_assignment(task_root, task_num, variant_id=mixed_id)
                    impl_data = self._accept_w16_03_tests(
                        stand,
                        task_root=task_root,
                        task_num=task_num,
                        assign=assign,
                        variant_id=mixed_id,
                        plan=plan,
                    )
                    assignment_id = assign.get("assignmentId") or assign.get("assignment") or task_num
                    step0200 = task_root.replace(task_root.split("/")[-1], "0200-core.md")
                    step0300 = task_root.replace(task_root.split("/")[-1], "0300-boundary.md")
                    plan_step1 = _one_case_plan(
                        run_id=f"{mixed_id}-1",
                        selection_id="SEL-W16-02",
                        path="test/fixtures/workflow-plan-stand/w16/only-marker-a.test.mjs",
                        full_name="[W16-S1-A] single marker A",
                        case_id="W16-S1-A",
                    )
                    plan_step2 = _one_case_plan(
                        run_id=f"{mixed_id}-2",
                        selection_id="SEL-W16-03",
                        path="test/fixtures/workflow-plan-stand/w16/only-marker-b.test.mjs",
                        full_name="[W16-S1-B] single marker B",
                        case_id="W16-S1-B",
                    )
                    stand.materialize_w16_assignment_plan(
                        task_root,
                        selection_id="SEL-W16-02",
                        plan=plan_step1,
                        plan_name="plan-w16-mix-1.json",
                        step_file="0200-core.md",
                    )
                    start1 = stand.run_op(
                        "step-start",
                        {"step": "0200", "path": step0200},
                        actor="executor",
                        task=task_num,
                        step="0200",
                        request_id=f"{mixed_id}-start-1",
                        expected_seq=queue_seq(stand),
                    )
                    assert_cli(stand, start1, variant_id=f"{mixed_id}-start-1", op="step-start")
                    marker1 = stand.marker_dir_rel(f"{mixed_id}-1")
                    stand.enable_marker_dir(marker1)
                    events1 = f".cursor/tmp/{mixed_id}-1.jsonl"
                    results1 = f".cursor/tmp/{mixed_id}-1.json"
                    test1 = stand.run_test_op(
                        {
                            **self._assigned_payload(
                                selection_id="SEL-W16-02",
                                events_rel=events1,
                                results_rel=results1,
                                run_id=f"{mixed_id}-run1",
                            ),
                            "phase": "IMPLEMENTATION",
                        },
                        request_id=f"{mixed_id}-test1",
                        task=task_num,
                    )
                    assert_test_completed_with_markers(
                        stand,
                        test1,
                        variant_id=f"{mixed_id}-test1",
                        marker_rel=marker1,
                        case_ids=["W16-S1-A"],
                        events_rel=events1,
                        results_rel=results1,
                        plan=plan_step1,
                        orphan_id="W16-M1-C",
                    )
                    digest1 = self._cli_digest(stand, results1)
                    complete1 = stand.run_op(
                        "step-complete",
                        {
                            "step": "0200",
                            "path": step0200,
                            "evidence": {
                                "runId": (test1.get("data") or {}).get("runId") or f"{mixed_id}-run1",
                                "assignment": impl_data.get("assignment") or assignment_id,
                                "launch": impl_data.get("launch") or assign.get("launch") or "L1",
                                "revision": (test1.get("data") or {}).get("revision"),
                                "digest": digest1,
                                "resultsPath": results1,
                                "eventsPath": events1,
                                "log": stand.write_cli_log(f".cursor/tmp/{mixed_id}-1.log"),
                                "selectionId": "SEL-W16-02",
                            },
                        },
                        actor="executor",
                        task=task_num,
                        step="0200",
                        request_id=f"{mixed_id}-complete-1",
                        expected_seq=queue_seq(stand),
                    )
                    assert_cli(stand, complete1, variant_id=f"{mixed_id}-complete-1", op="step-complete")
                    stand.materialize_w16_assignment_plan(
                        task_root,
                        selection_id="SEL-W16-03",
                        plan=plan_step2,
                        plan_name="plan-w16-mix-2.json",
                        step_file="0300-boundary.md",
                    )
                    start2 = stand.run_op(
                        "step-start",
                        {"step": "0300", "path": step0300},
                        actor="executor",
                        task=task_num,
                        step="0300",
                        request_id=f"{mixed_id}-start-2",
                        expected_seq=queue_seq(stand),
                    )
                    assert_cli(stand, start2, variant_id=f"{mixed_id}-start-2", op="step-start")
                    marker2 = stand.marker_dir_rel(f"{mixed_id}-2")
                    stand.enable_marker_dir(marker2)
                    events2 = f".cursor/tmp/{mixed_id}-2.jsonl"
                    results2 = f".cursor/tmp/{mixed_id}-2.json"
                    test2 = stand.run_test_op(
                        {
                            **self._assigned_payload(
                                selection_id="SEL-W16-03",
                                events_rel=events2,
                                results_rel=results2,
                                run_id=f"{mixed_id}-run2",
                            ),
                            "phase": "IMPLEMENTATION",
                        },
                        request_id=f"{mixed_id}-test2",
                        task=task_num,
                    )
                    assert_test_completed_with_markers(
                        stand,
                        test2,
                        variant_id=f"{mixed_id}-test2",
                        marker_rel=marker2,
                        case_ids=["W16-S1-B"],
                        events_rel=events2,
                        results_rel=results2,
                        plan=plan_step2,
                        orphan_id="W16-M1-C",
                    )
                    digest2 = self._cli_digest(stand, results2)
                    mixed = {
                        "runId": (test2.get("data") or {}).get("runId") or f"{mixed_id}-run2",
                        "assignment": impl_data.get("assignment") or assignment_id,
                        "launch": impl_data.get("launch") or assign.get("launch") or "L1",
                        "revision": (test2.get("data") or {}).get("revision"),
                        "digest": digest2,
                        "resultsPath": results2,
                        "eventsPath": events2,
                        "log": stand.write_cli_log(f".cursor/tmp/{mixed_id}-2.log"),
                        "selectionId": "SEL-W16-03",
                    }
                    if mixed_field == "runId":
                        mixed["runId"] = (test1.get("data") or {}).get("runId") or f"{mixed_id}-run1"
                    else:
                        mixed["eventsPath"] = events1
                    complete = stand.run_op(
                        "step-complete",
                        {"step": "0300", "path": step0300, "evidence": mixed},
                        actor="executor",
                        task=task_num,
                        step="0300",
                        request_id=f"{mixed_id}-complete",
                        expected_seq=queue_seq(stand),
                    )
                    assert_cli(stand, complete, variant_id=mixed_id, op="step-complete")
                    self._refuse_progress(
                        stand,
                        complete,
                        variant_id=mixed_id,
                        step_path=step0300,
                        broken=mixed_field,
                    )

        with self.case("W16-03-c-positive"):
            port = import_evidence_port()
            if port is None:
                self.fail("RED: workflow_v2.evidence отсутствует до IMPLEMENTATION")
            with W16Stand() as stand:
                ctx = self._prepare_evidence_chain(stand, variant_id="W16-03-c")
                assert_test_completed_with_markers(
                    stand,
                    ctx["resp"],
                    variant_id="W16-03-c-test",
                    marker_rel=ctx["marker_rel"],
                    case_ids=MARKER_IDS,
                    events_rel=ctx["events_rel"],
                    results_rel=ctx["results_rel"],
                    plan=ctx["plan"],
                )
                issues = reconcile_like_product(stand, ctx["report"], ctx["events_rel"])
                self.assertEqual([], issues)
                verify = port.verify_results_report(ctx["report"]) if hasattr(port, "verify_results_report") else []
                self.assertEqual([], verify)
                snapshot = new_process_read_stand(
                    stand,
                    [ctx["events_rel"], ctx["results_rel"], ctx["report_rel"], f"{ctx['marker_rel']}/W16-M1-A.marker"],
                )
                self.assertTrue(snapshot.get(ctx["events_rel"]))
                self.assertTrue(snapshot.get(ctx["report_rel"]))
                self.assertTrue(snapshot.get(f"{ctx['marker_rel']}/W16-M1-A.marker"))
                kinds = journal_event_kinds(stand)
                self.assertNotIn("review", kinds)

        with self.case("W16-03-c-light"):
            with W16Stand() as stand:
                task_root = stand.materialize_draft_task("LIGHT", task_num="0016")
                appr = stand.senior_approve(task_root, request_id="w16-03-c-light-appr")
                assert_cli(stand, appr, variant_id="W16-03-c-light-appr", op="approve")
                nxt = stand.next(request_id="w16-03-c-light-next", extra_payload=w05_support.default_next_payload())
                assert_cli(stand, nxt, variant_id="W16-03-c-light-next", op="next")
                stand.register(
                    task="0016",
                    actor="orchestrator",
                    payload={
                        "agentId": "ex16-light",
                        "chatId": "C-w16-light",
                        "modelId": (nxt.get("data") or {}).get("modelId") or "composer-2.5",
                        "role": "executor",
                    },
                    request_id="w16-03-c-light-reg",
                )
                step_path = task_root.replace(task_root.split("/")[-1], "0100-tests.md")
                start = stand.run_op(
                    "step-start",
                    {"step": "0100", "path": step_path},
                    actor="executor",
                    task="0016",
                    step="0100",
                    request_id="w16-03-c-light-start",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, start, variant_id="W16-03-c-light-start", op="step-start")
                rel = ".cursor/w16-03-c-light.json"
                evidence = light_manual_evidence(variant_id="W16-03-c-light", rel=rel)
                digest = stand.write_submit_result(rel, evidence)
                self.assertEqual(evidence.get("kind"), "manual")
                self.assertTrue(evidence.get("role"))
                complete = stand.run_op(
                    "step-complete",
                    {
                        "step": "0100",
                        "path": step_path,
                        "evidence": {
                            "status": "FROM_AGREED_RESULT",
                            "resultsPath": rel,
                            "digest": digest,
                            "kind": "manual",
                            "role": evidence["role"],
                        },
                    },
                    actor="executor",
                    task="0016",
                    step="0100",
                    request_id="w16-03-c-light-complete",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, complete, variant_id="W16-03-c-light-complete", op="step-complete")
                self.assertEqual(complete.get("status"), "OK")
                kinds = journal_event_kinds(stand)
                self.assertNotIn("review", kinds)
                auto = stand.run_test_op(
                    {
                        "selectionId": "SEL-W16-03-LIGHT-AUTO",
                        "planPath": PLAN_REL,
                        "eventsPath": ".cursor/tmp/w16-03c-light-auto.jsonl",
                        "resultsPath": ".cursor/tmp/w16-03c-light-auto.json",
                        "runId": "w16-03c-light-auto",
                        "planEnv": dict(PLAN_ENV_REAL),
                    },
                    request_id="w16-03c-light-auto",
                )
                guard_w16_cli(stand, auto, variant_id="W16-03-c-light-auto", op="test", request_id="w16-03c-light-auto")
                self.assertNotEqual(
                    (complete.get("data") or {}).get("automaticTest"),
                    True,
                    "LIGHT не выдаётся за выполненный автоматический тест",
                )

        with self.case("W16-03-c-light-no-confirm"):
            with W16Stand() as stand:
                task_root = stand.materialize_draft_task("LIGHT", task_num="0016")
                appr = stand.senior_approve(task_root, request_id="w16-03-c-light-nc-appr")
                assert_cli(stand, appr, variant_id="W16-03-c-light-nc-appr", op="approve")
                nxt = stand.next(request_id="w16-03-c-light-nc-next", extra_payload=w05_support.default_next_payload())
                assert_cli(stand, nxt, variant_id="W16-03-c-light-nc-next", op="next")
                stand.register(
                    task="0016",
                    actor="orchestrator",
                    payload={
                        "agentId": "ex16-light-nc",
                        "chatId": "C-w16-light-nc",
                        "modelId": (nxt.get("data") or {}).get("modelId") or "composer-2.5",
                        "role": "executor",
                    },
                    request_id="w16-03-c-light-nc-reg",
                )
                step_path = task_root.replace(task_root.split("/")[-1], "0100-tests.md")
                start = stand.run_op(
                    "step-start",
                    {"step": "0100", "path": step_path},
                    actor="executor",
                    task="0016",
                    step="0100",
                    request_id="w16-03-c-light-nc-start",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, start, variant_id="W16-03-c-light-nc-start", op="step-start")
                complete = stand.run_op(
                    "step-complete",
                    {
                        "step": "0100",
                        "path": step_path,
                        "evidence": {"kind": "manual", "note": "no-confirm"},
                    },
                    actor="executor",
                    task="0016",
                    step="0100",
                    request_id="w16-03-c-light-nc-complete",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, complete, variant_id="W16-03-c-light-nc-complete", op="step-complete")
                self.assertNotEqual(complete.get("status"), "OK")
                self.assertNotEqual(stand.step_status(step_path), "done")

    def test_W16_02_repeat_clean_stand(self) -> None:
        """Второй проход W16-02 на чистом стенде со свежими ID (отдельно от P(16))."""
        self.test_W16_02()


if __name__ == "__main__":
    unittest.main()
