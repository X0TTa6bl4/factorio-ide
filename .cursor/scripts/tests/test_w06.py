"""TESTS WF-06: единый прогон и владение контейнером."""

from __future__ import annotations

import json
import unittest

import w01_support  # noqa: F401
import w03_support  # noqa: F401
import w05_support  # noqa: F401

from w01_support import assert_response_envelope
from w06_support import (
    STAND_EPIC_DIR,
    W06Stand,
    assert_test_cli,
    build_cases_150,
    case_key,
    compare_discovery_to_plan,
    guard_test_cli,
    load_fixture,
    mutate_plan_field,
    run_field_paired_control,
    write_controlled_fixtures,
)


class WorkflowW06Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W06_01_sensitivity(self) -> None:
        run_field_paired_control("W06-01-sensitivity")

    def test_W06_02_sensitivity(self) -> None:
        run_field_paired_control("W06-02-sensitivity")

    def test_W06_03_sensitivity(self) -> None:
        run_field_paired_control("W06-03-sensitivity")

    def test_W06_01(self) -> None:
        plan_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-150.json"
        events_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w06-events.json"
        results_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w06-results.json"

        with self.case("W06-01-a"):
            with W06Stand() as stand:
                plan = json.loads(stand.read_text(plan_rel))
                discovered = stand.discover()
                self.assertEqual([], compare_discovery_to_plan(plan, discovered))
                self.assertEqual(150, len(plan["cases"]))
                proc = stand.run_plan_node(
                    plan_rel,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    fast=False,
                    env={"F_LOGIC_PLAN_FAST": ""},
                )
                self.assertEqual(0, proc.returncode, msg=proc.stderr or proc.stdout)
                events = stand.read_events(events_rel)
                plan_events = [e for e in events if e.get("kind") == "plan"]
                self.assertEqual(1, len(plan_events))
                self.assertEqual(150, plan_events[0].get("total"))
                end = [e for e in events if e.get("kind") == "end"][-1]
                self.assertEqual(150, end.get("finished"))
                summary = json.loads(stand.read_text(results_rel))
                body_calls = summary.get("bodyCalls") or {}
                self.assertEqual(150, len(body_calls), msg="RED: единый прогон без FAST должен вызывать каждое тело")

        with self.case("W06-01-b"):
            with W06Stand() as stand:
                stand.run_plan_node(
                    plan_rel,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    fast=False,
                    env={"F_LOGIC_PLAN_FAST": ""},
                )
                progress = stand.progress_at_finish(stand.read_events(events_rel), "W06-I-005")
                self.assertIsNotNone(progress)
                self.assertEqual((125, 150), progress)

        with self.case("W06-01-c"):
            with W06Stand() as stand:
                plan = json.loads(stand.read_text(plan_rel))
                dup = plan["cases"][0]
                plan["cases"] = [dup, dup, *plan["cases"][1:]]
                dup_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-dup.json"
                stand.write_plan(dup_rel, plan)
                proc = stand.run_plan_node(
                    dup_rel,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    fast=False,
                    env={"F_LOGIC_PLAN_FAST": ""},
                )
                self.assertNotEqual(0, proc.returncode)
                summary = json.loads(stand.read_text(results_rel))
                self.assertTrue(summary.get("duplicates"))

        with self.case("W06-01-x-path"):
            with W06Stand() as stand:
                plan = json.loads(stand.read_text(plan_rel))
                discovered = stand.discover()
                bad = mutate_plan_field(plan, "path", "test/fixtures/missing.test.mjs")
                bad_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-bad-path.json"
                stand.write_plan(bad_rel, bad)
                proc = stand.run_plan_node(
                    bad_rel,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    fast=False,
                    env={"F_LOGIC_PLAN_FAST": ""},
                )
                self.assertNotEqual(0, proc.returncode)

        with self.case("W06-01-x-fullName"):
            with W06Stand() as stand:
                plan = json.loads(stand.read_text(plan_rel))
                bad = mutate_plan_field(plan, "fullName", "[WRONG] name")
                bad_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-bad-name.json"
                stand.write_plan(bad_rel, bad)
                proc = stand.run_plan_node(
                    bad_rel,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    fast=False,
                    env={"F_LOGIC_PLAN_FAST": ""},
                )
                self.assertNotEqual(0, proc.returncode)

        with self.case("W06-01-x-timeout"):
            with W06Stand() as stand:
                plan = json.loads(stand.read_text(plan_rel))
                bad = mutate_plan_field(plan, "timeout", 999)
                bad_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-bad-timeout.json"
                stand.write_plan(bad_rel, bad)
                proc = stand.run_plan_node(
                    bad_rel,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    fast=False,
                    env={"F_LOGIC_PLAN_FAST": ""},
                )
                self.assertNotEqual(0, proc.returncode)

    def test_W06_02(self) -> None:
        events_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w06-02-events.json"
        results_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w06-02-results.json"

        with self.case("W06-02-a"):
            with W06Stand() as stand:
                ctl = write_controlled_fixtures(stand)
                env = {"F_LOGIC_BEHAVIOR_W06-CTL-FAIL": "fail", "F_LOGIC_PLAN_FAST": ""}
                proc = stand.run_plan_node(
                    ctl["planRel"],
                    events_rel=events_rel,
                    results_rel=results_rel,
                    env=env,
                    fast=False,
                )
                self.assertNotEqual(0, proc.returncode)
                summary = json.loads(stand.read_text(results_rel))
                self.assertGreaterEqual(summary.get("finished", 0), 2)

        with self.case("W06-02-b"):
            with W06Stand() as stand:
                ctl = write_controlled_fixtures(stand)
                env = {"F_LOGIC_BEHAVIOR_W06-CTL-SLOW": "timeout", "F_LOGIC_PLAN_FAST": ""}
                proc = stand.run_plan_node(
                    ctl["planRel"],
                    events_rel=events_rel,
                    results_rel=results_rel,
                    env=env,
                    fast=False,
                )
                self.assertNotEqual(0, proc.returncode)
                summary = json.loads(stand.read_text(results_rel))
                self.assertEqual(1, summary.get("timeout", 0))

        with self.case("W06-02-c"):
            with W06Stand() as stand:
                ctl = write_controlled_fixtures(stand)
                env = {
                    "F_LOGIC_PLAN_CLOCK_BASE_MS": "0",
                    "F_LOGIC_PLAN_CLOCK_MS": "0",
                    "F_LOGIC_PLAN_SLOW_MS": "12000",
                    "F_LOGIC_BEHAVIOR_W06-CTL-SLOW": "slow",
                    "F_LOGIC_PLAN_FAST": "",
                }
                stand.run_plan_node(
                    ctl["planRel"],
                    events_rel=events_rel,
                    results_rel=results_rel,
                    env=env,
                    fast=False,
                )
                events = stand.read_events(events_rel)
                beats = [e.get("elapsedSec") for e in events if e.get("kind") == "heartbeat"]
                self.assertIn(5, beats)
                self.assertIn(10, beats)

        with self.case("W06-02-d"):
            with W06Stand() as stand:
                ctl = write_controlled_fixtures(stand)
                plan = json.loads(stand.read_text(ctl["planRel"]))
                plan["cases"] = [plan["cases"][0]]
                quick_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-quick-pass.json"
                stand.write_plan(quick_rel, plan)
                stand.run_plan_node(
                    quick_rel,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    env={"F_LOGIC_PLAN_FAST": ""},
                    fast=False,
                )
                beats = [
                    e.get("elapsedSec")
                    for e in stand.read_events(events_rel)
                    if e.get("kind") == "heartbeat"
                ]
                self.assertEqual([], beats)

        with self.case("W06-02-e"):
            with W06Stand() as stand:
                ctl = write_controlled_fixtures(stand)
                plan = json.loads(stand.read_text(ctl["planRel"]))
                plan["cases"] = [plan["cases"][2]]
                plan["cases"][0]["timeout"] = 10
                slow_rel = plan["cases"][0]["path"]
                slow_text = stand.read_text(slow_rel).split("\n", 1)
                stand.write_text(slow_rel, f"// plan-timeout: 10\n{slow_text[1] if len(slow_text) > 1 else ''}")
                short_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-timeout-case.json"
                stand.write_plan(short_rel, plan)
                env = {"F_LOGIC_BEHAVIOR_W06-CTL-SLOW": "timeout", "F_LOGIC_PLAN_FAST": ""}
                proc = stand.run_plan_node(short_rel, events_rel=events_rel, results_rel=results_rel, env=env, fast=False)
                self.assertNotEqual(0, proc.returncode)
                summary = json.loads(stand.read_text(results_rel))
                self.assertEqual(1, summary.get("timeout", 0))

        with self.case("W06-02-f"):
            with W06Stand() as stand:
                ctl = write_controlled_fixtures(stand)
                plan = json.loads(stand.read_text(ctl["planRel"]))
                plan["timeout"] = 2
                plan["cases"] = plan["cases"][:3]
                short_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-external-limit.json"
                stand.write_plan(short_rel, plan)
                env = {
                    "F_LOGIC_PLAN_SLOW_MS": "5000",
                    "F_LOGIC_BEHAVIOR_W06-CTL-SLOW": "slow",
                    "F_LOGIC_PLAN_FAST": "",
                }
                proc = stand.run_plan_node(short_rel, events_rel=events_rel, results_rel=results_rel, env=env, fast=False)
                self.assertNotEqual(0, proc.returncode)
                outcomes = json.loads(stand.read_text(results_rel)).get("outcomes", {})
                values = list(outcomes.values())
                self.assertIn("PASS", values)

    def test_W06_03(self) -> None:
        plan_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-150.json"
        events_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w06-03-events.json"
        results_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w06-03-results.json"

        with self.case("W06-03-a"):
            with W06Stand() as stand:
                stand.write_text(
                    ".cursor/workflow-test-lock.json",
                    json.dumps({"schema": 1, "runId": "foreign-run", "ownerLabel": "other"}, sort_keys=True) + "\n",
                )
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-150",
                        "planPath": plan_rel,
                        "eventsPath": events_rel,
                        "resultsPath": results_rel,
                        "runId": "w06-new",
                    },
                    request_id="w06-03-a",
                )
                guard_test_cli(resp, variant_id="W06-03-a")
                self.assertEqual("BLOCKED", resp.get("status"))
                self.assertEqual("test_run_in_progress", resp.get("reason"))

        with self.case("W06-03-b"):
            with W06Stand() as stand:
                foreign_owner = "foreign-owner-w06"
                inspect_before = stand.ensure_foreign_tests_container(foreign_owner)
                foreign_id = inspect_before.get("id")
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-150",
                        "planPath": plan_rel,
                        "eventsPath": events_rel,
                        "resultsPath": results_rel,
                        "runId": "w06-owner-check",
                        "planEnv": {"F_LOGIC_PLAN_FAST": ""},
                    },
                    request_id="w06-03-b",
                )
                assert_test_cli(stand, resp, variant_id="W06-03-b", request_id="w06-03-b")
                self.assertEqual("BLOCKED", resp.get("status"))
                self.assertEqual("container_owner_mismatch", resp.get("reason"))
                inspect_after = stand.docker_inspect_tests()
                self.assertEqual(inspect_after and inspect_after.get("id"), foreign_id)

        with self.case("W06-03-c"):
            with W06Stand() as stand:
                resp = stand.run_test_op(
                    {
                        "selectionId": "SEL-150",
                        "planPath": plan_rel,
                        "eventsPath": events_rel,
                        "resultsPath": results_rel,
                        "runId": "w06-iso",
                        "containerId": "abc",
                        "ownerLabel": "owner-a",
                        "isolationCheck": {"containerId": "def", "ownerLabel": "owner-a", "runId": "w06-iso"},
                    },
                    request_id="w06-03-c",
                )
                guard_test_cli(resp, variant_id="W06-03-c")
                self.assertEqual("BLOCKED", resp.get("status"))
                self.assertEqual("isolation_mismatch", resp.get("reason"))

        with self.case("W06-03-x-runId"):
            with W06Stand() as stand:
                stand.write_text(
                    ".cursor/workflow-test-lock.json",
                    json.dumps({"schema": 1, "runId": "locked", "ownerLabel": "x"}, sort_keys=True) + "\n",
                )
                resp = stand.run_test_op(
                    {"planPath": plan_rel, "eventsPath": events_rel, "resultsPath": results_rel, "runId": "other"},
                    request_id="w06-03-x",
                )
                self.assertEqual("BLOCKED", resp.get("status"))

    def test_W06_flogic_smoke(self) -> None:
        with self.case("W06-f-logic-plan"):
            with W06Stand() as stand:
                plan_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-150.json"
                events_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w06-flogic-events.json"
                results_rel = f"{STAND_EPIC_DIR}/media/0000/tests/runs/w06-flogic-results.json"
                proc = stand.run_f_logic_plan(
                    plan_rel,
                    events_rel=events_rel,
                    results_rel=results_rel,
                    timeout=180,
                    env={"F_LOGIC_PLAN_FAST": ""},
                )
                self.assertEqual(0, proc.returncode, msg=proc.stderr or proc.stdout)
                summary = json.loads(stand.read_text(results_rel))
                self.assertGreaterEqual(summary.get("finished", 0), 150)


    if __name__ == "__main__":
        unittest.main()
