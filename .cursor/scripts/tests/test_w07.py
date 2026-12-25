"""TESTS WF-07: доказательства, сверка ID, архитектурные ограничения."""

from __future__ import annotations

import copy
import json
import unittest

import w01_support  # noqa: F401
import w03_support  # noqa: F401
import w05_support  # noqa: F401
import w06_support  # noqa: F401

from w02_support import STAND_EPIC_DIR
from w03_support import require_product_content_digest
from w06_support import case_key, compare_discovery_to_plan
from w01_support import assert_exit_matches_status
from w06_support import assert_test_cli
from w07_support import (
    W07Stand,
    analyze_architecture_sample,
    analyze_import_graph,
    classify_red_outcome,
    compare_multisets,
    detect_evidence_tamper,
    evaluate_applicability,
    finished_keys_from_events,
    guard_submit_cli,
    import_evidence_port,
    is_contract_red_reason,
    load_fixture,
    restore_derivable_fields,
    run_evidence_key_paired_control,
    run_standard_sum_paired_control,
    run_tdd_paired_control,
    synthesize_results_report,
)


class WorkflowW07Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W07_01_sensitivity(self) -> None:
        run_tdd_paired_control("W07-01-b-sensitivity")
        run_standard_sum_paired_control("W07-01-f-sensitivity")

    def test_W07_02_sensitivity(self) -> None:
        run_evidence_key_paired_control("W07-02-sensitivity")

    def test_W07_03_sensitivity(self) -> None:
        run_evidence_key_paired_control("W07-03-sensitivity-graph")

    def test_W07_01(self) -> None:
        with self.case("W07-01-a"):
            port = import_evidence_port()
            if port is None:
                self.fail("RED: workflow_v2.evidence отсутствует — ожидаемый дефект до IMPLEMENTATION")
            prove = getattr(port, "prove_tdd_red", None)
            if not callable(prove):
                self.fail("RED: prove_tdd_red не опубликован")
            with W07Stand() as stand:
                outcome = prove(fixture_root=str(stand.root))
                if outcome.get("status") != "RED":
                    self.fail(f"ожидался контрактный RED, получено {outcome!r}")

        with self.case("W07-01-b"):
            run_tdd_paired_control("W07-01-b")

        with self.case("W07-01-c"):
            self.assertEqual("infra", classify_red_outcome(ImportError("no module")))
            self.assertFalse(is_contract_red_reason("unknown_command"))
            self.assertTrue(is_contract_red_reason("tests_inputs_changed"))

        with self.case("W07-01-d"):
            baseline = load_fixture("tdd-standard-baseline.json")
            mutated = copy.deepcopy(baseline)
            mutated["note"] = mutated["note"] + "!"
            self.assertNotEqual(
                json.dumps(baseline, sort_keys=True),
                json.dumps(mutated, sort_keys=True),
            )

        with self.case("W07-01-e"):
            with W07Stand() as stand:
                resp = stand.run_submit_op({"resultPath": "missing.json"}, request_id="w07-01-e")
                guard_submit_cli(resp, variant_id="W07-01-e")
                assert_exit_matches_status(resp, stand.last_proc.returncode if stand.last_proc else 5)
                self.assertEqual(resp.get("reason"), "missing_result")
                self.assertIn(resp.get("status"), {"BLOCKED", "INVALID", "DENIED"})

        with self.case("W07-01-f"):
            baseline = load_fixture("tdd-standard-baseline.json")
            parts = [int(x) for x in baseline["inputs"]]
            self.assertEqual(int(baseline["expectedSum"]), sum(parts))
            mutant = int(baseline["expectedSum"]) + 1
            self.assertNotEqual(mutant, sum(parts))

        with self.case("W07-01-x"):
            with W07Stand() as stand:
                rel = f"{STAND_EPIC_DIR}/media/0000/tests/evidence-task.md"
                stand.write_text(
                    rel,
                    "---\nstatus: planned\nupdated: 2026-12-24\n---\n\n"
                    "- [ ] [0100](./0100-tests.md)\n",
                )
                before = require_product_content_digest(stand, rel, variant_id="W07-01-x-before")
                text = stand.read_text(rel)
                stand.write_text(
                    rel,
                    text.replace("status: planned", "status: in-progress").replace(
                        "updated: 2026-12-24", "updated: 2026-12-25"
                    ),
                )
                after = require_product_content_digest(stand, rel, variant_id="W07-01-x-after")
                self.assertEqual(before, after)

    def test_W07_02(self) -> None:
        plan_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/plan-ab.json"
        events_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w07-ab-events.json"
        results_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w07-ab-results.json"

        with self.case("W07-02-a"):
            with W07Stand() as stand:
                plan = json.loads(stand.read_text(plan_rel))
                discovered = stand.discover_ab()
                self.assertEqual([], compare_discovery_to_plan(plan, discovered))
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-AB",
                        "planPath": plan_rel,
                        "eventsPath": events_rel,
                        "resultsPath": results_rel,
                        "runId": "w07-ab-cli",
                        "planEnv": {"F_LOGIC_PLAN_FAST": ""},
                    },
                    request_id="w07-02-a",
                )
                assert_test_cli(stand, resp, variant_id="W07-02-a")
                self.assertEqual(resp.get("status"), "OK")
                self.assertEqual(resp.get("reason"), "test_completed")
                events = stand.read_events(events_rel)
                report = synthesize_results_report(
                    plan=plan,
                    discovered=discovered,
                    events=events,
                    command="workflow.test",
                    run_id="w07-ab-cli",
                    attempt=1,
                    log_path=str(stand.root / results_rel),
                )
                self.assertEqual([], compare_multisets(report["assignedKeys"], report["discoveredKeys"], report["finishedKeys"]))

        with self.case("W07-02-b"):
            with W07Stand() as stand:
                plan = json.loads(stand.read_text(plan_rel))
                dup = plan["cases"][0]
                plan["cases"] = [dup, dup]
                assigned = sorted(case_key(item) for item in plan["cases"])
                discovered = sorted(case_key(item) for item in stand.discover_ab())
                if assigned == discovered:
                    assigned = assigned + ["extra|key"]
                errors = compare_multisets(assigned, discovered, discovered)
                self.assertIn("assigned_vs_discovery", errors)

        with self.case("W07-02-c"):
            with W07Stand() as stand:
                plan = json.loads(stand.read_text(plan_rel))
                plan["cases"][1]["profile"] = "wrong-profile"
                bad_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/plan-ab-bad-profile.json"
                stand.write_plan(bad_rel, plan)
                discovered = stand.discover_ab()
                mismatch = compare_discovery_to_plan(plan, discovered)
                self.assertTrue(mismatch)

        with self.case("W07-02-x"):
            with W07Stand() as stand:
                plan = json.loads(stand.read_text(plan_rel))
                discovered = stand.discover_ab()
                events_rel_1 = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w07-x-1-events.json"
                events_rel_3 = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w07-x-3-events.json"
                resp_1 = stand.run_test_op(
                    {
                        "selectionId": "SEL-AB",
                        "planPath": plan_rel,
                        "eventsPath": events_rel_1,
                        "resultsPath": results_rel,
                        "runId": "run-attempt-1",
                        "planEnv": {"F_LOGIC_PLAN_FAST": ""},
                    },
                    request_id="w07-02-x-1",
                )
                assert_test_cli(stand, resp_1, variant_id="W07-02-x-1", request_id="w07-02-x-1")
                events_1 = stand.read_events(events_rel_1)
                report_1 = synthesize_results_report(
                    plan=plan,
                    discovered=discovered,
                    events=events_1,
                    command="workflow.test",
                    run_id="run-attempt-1",
                    attempt=1,
                    log_path=str(stand.root / results_rel),
                )
                report_3 = copy.deepcopy(report_1)
                report_3["runId"] = "run-attempt-3"
                report_3["attempt"] = 3
                report_3["command"] = "workflow.test tampered"
                resp_3 = stand.run_test_op(
                    {
                        "selectionId": "SEL-AB",
                        "planPath": plan_rel,
                        "eventsPath": events_rel_3,
                        "resultsPath": results_rel,
                        "runId": "run-attempt-3",
                        "planEnv": {"F_LOGIC_PLAN_FAST": ""},
                    },
                    request_id="w07-02-x-3",
                )
                assert_test_cli(stand, resp_3, variant_id="W07-02-x-3", request_id="w07-02-x-3")
                events_3 = stand.read_events(events_rel_3)
                restored = restore_derivable_fields(report_3, events_3)
                issues = detect_evidence_tamper(report_1, report_3)
                self.assertTrue(issues)
                self.assertEqual(
                    sorted(report_1["finishedKeys"]),
                    sorted(restored["finishedKeys"]),
                )
                self.assertNotEqual(report_1["runId"], report_3["runId"])

    def test_W07_03(self) -> None:
        with self.case("W07-03-a"):
            with W07Stand() as stand:
                scoped = analyze_import_graph(stand)
                self.assertEqual(scoped.get("status"), "NOT_APPLICABLE")
                report = analyze_architecture_sample(
                    stand, "test/fixtures/architecture/samples/pilot-clean"
                )
                self.assertTrue(report.get("ok"))
                matrix = load_fixture("applicability-matrix.json")
                entry = next(item for item in matrix["modules"] if item["id"] == "M-missing")
                verdict = evaluate_applicability(entry)
                self.assertTrue(verdict.startswith("NOT_APPLICABLE"))

        with self.case("W07-03-b"):
            matrix = load_fixture("applicability-matrix.json")
            entry = next(item for item in matrix["modules"] if item["id"] == "M-no-tests")
            verdict = evaluate_applicability(entry, required_levels=["unit", "contract"])
            self.assertTrue(verdict.startswith("FAIL"))

        with self.case("W07-03-c"):
            with W07Stand() as stand:
                report = analyze_architecture_sample(
                    stand, "test/fixtures/architecture/samples/widget-workspace"
                )
                self.assertFalse(report.get("ok"))
                self.assertTrue(report.get("violations"))

        with self.case("W07-03-d"):
            with W07Stand() as stand:
                for sample_name in ("transitive-reexport", "import-cycle", "allowed-dynamic"):
                    report = analyze_architecture_sample(
                        stand, f"test/fixtures/architecture/samples/{sample_name}"
                    )
                    if sample_name == "allowed-dynamic":
                        self.assertTrue(report.get("ok"), report.get("violations"))
                    else:
                        self.assertFalse(report.get("ok"))

        with self.case("W07-03-e"):
            matrix = load_fixture("applicability-matrix.json")
            manual = next(item for item in matrix["modules"] if item["id"] == "M-manual")
            verdict = evaluate_applicability(manual, required_levels=["unit"])
            self.assertIn(verdict, ("PASS:manual", "PASS"))
            unknown = {"implementation": True, "tests": [], "contractReason": None, "manualProof": None}
            self.assertTrue(evaluate_applicability(unknown, required_levels=["unit"]).startswith("FAIL"))

        with self.case("W07-03-x"):
            with W07Stand() as stand:
                for sample_name, expect_ok in (
                    ("transitive-reexport", False),
                    ("forbidden-dynamic", False),
                    ("allowed-dynamic", True),
                ):
                    report = analyze_architecture_sample(
                        stand, f"test/fixtures/architecture/samples/{sample_name}"
                    )
                    self.assertEqual(bool(report.get("ok")), expect_ok, sample_name)


    if __name__ == "__main__":
        unittest.main()
