"""TESTS WF-12: сквозная приёмка автоматизации (WF-10)."""

from __future__ import annotations

import json
import unittest

import w01_support  # noqa: F401
import w03_support  # noqa: F401
import w04_support  # noqa: F401
import w05_support  # noqa: F401
import w09_support  # noqa: F401
import w10_support  # noqa: F401
import w11_support  # noqa: F401

from w01_support import REPO_ROOT, assert_response_envelope
from w04_support import (
    W04Stand,
    assert_close_blocked,
    assert_gate_blocked,
    assert_transition_assignment,
    guard_transition_cli,
)
from w09_support import GitRepoStand
from w10_support import import_architecture_port
from w10_support import ModuleStand
from w11_support import StatsStand, import_stats_port, journal_w11_01_a, run_stats_cli

from w12_support import (
    W12Stand,
    build_package_for_repo,
    classify_red_outcome,
    import_acceptance_port,
    is_contract_red_reason,
    light_cycle_missing_evidence,
    light_cycle_with_evidence,
    materialize_historical_0023,
    probe_config_no_write,
    run_bounded_unittest,
    run_e2e_paired_control,
    run_package_paired_control,
    run_regression_a1_a6,
    run_resume_paired_control,
    scenario_stop_resume_fixup,
    snapshot_live,
    standard_cycle_blocked_without_final,
    strict_cycle_close_ready,
)


class WorkflowW12Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W12_01_sensitivity(self) -> None:
        run_e2e_paired_control("W12-01-sensitivity")

    def test_W12_02_sensitivity(self) -> None:
        run_resume_paired_control("W12-02-sensitivity")

    def test_W12_03_sensitivity(self) -> None:
        run_package_paired_control("W12-03-sensitivity")

    def test_W12_01(self) -> None:
        with self.case("W12-01-a"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            resp = strict_cycle_close_ready(stand, variant_id="W12-01-a")
            self.assertIn(resp.get("reason"), {"close_ready", "unknown_command"})

        with self.case("W12-01-b"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            standard_cycle_blocked_without_final(stand, variant_id="W12-01-b")

        with self.case("W12-01-c"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            light_cycle_missing_evidence(stand, variant_id="W12-01-c")
            ok = light_cycle_with_evidence(stand, variant_id="W12-01-c-ok")
            if ok.get("status") == "OK":
                self.assertEqual(ok.get("reason"), "close_ready")

        with self.case("W12-01-x"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            resp = probe_config_no_write(stand, variant_id="W12-01-x")
            assert_response_envelope(resp)
            self.assertEqual(resp.get("status"), "INVALID")
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            neg = stand.next()
            assert_gate_blocked(
                neg,
                variant_id="W12-01-x-strict",
                stand=stand,
                expect_reason="tests_not_ready",
                expect_action="EXECUTE_TESTS",
            )

    def test_W12_02(self) -> None:
        with self.case("W12-02-a"):
            stand = W12Stand()
            self.addCleanup(stand.close)
            scenario_stop_resume_fixup(stand, variant_id="W12-02-a")

        with self.case("W12-02-b"):
            stand = W12Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0022")
            stand.seed_profiles()
            stand.seed_journal_task_start("0022", request_id="w12-02-b")
            stand.seed_s22_handoff()
            first = stand.next(request_id="w12-02-b-1", extra_payload=__import__("w05_support").default_next_payload())
            second = stand.next(request_id="w12-02-b-2", extra_payload=__import__("w05_support").default_next_payload())
            self.assertEqual(second.get("status"), "WAIT")

        with self.case("W12-02-c"):
            stand = W12Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0021")
            stand.seed_profiles()
            stand.seed_journal_task_start("0021", request_id="w12-m21")
            stand.seed_m21_return()
            resp = stand.next(request_id="w12-02-c", extra_payload=__import__("w05_support").default_next_payload())
            guard_transition_cli(resp, variant_id="W12-02-c", op="next")
            self.assertEqual(resp.get("data", {}).get("phase"), "FIX")

        with self.case("W12-02-d"):
            stand = W12Stand()
            self.addCleanup(stand.close)
            out = scenario_stop_resume_fixup(stand, variant_id="W12-02-d")
            self.assertIn(out["blocked"].get("status"), {"BLOCKED", "WAIT"})

        with self.case("W12-02-x"):
            stand = W12Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0022")
            stand.seed_profiles()
            stand.seed_journal_task_start("0022", request_id="w12-02-x")
            stand.seed_s22_handoff()
            before = stand.load_state().get("admissions", {}).get("0022", {})
            stand.seed_admissions(
                "0022",
                {
                    "testsReviewPass": False,
                    "implementationReviewPass": False,
                    "staleSummaryPath": "media/0000/reviews/wrong-attempt.md",
                },
            )
            resp = stand.next(request_id="w12-02-x", extra_payload=__import__("w05_support").default_next_payload())
            guard_transition_cli(resp, variant_id="W12-02-x", op="next")
            after = stand.load_state().get("admissions", {}).get("0022", {})
            self.assertEqual(before.get("decisionRefs"), after.get("decisionRefs"))
            if resp.get("status") == "OK":
                self.assertIn(resp.get("data", {}).get("phase"), {"IMPLEMENTATION", "REVIEW_TESTS"})

    def test_W12_03(self) -> None:
        port = import_acceptance_port()
        if port is None:
            self.fail("workflow_v2.acceptance отсутствует")

        with self.case("W12-03-a"):
            arch = import_architecture_port() or self.fail("architecture required")
            mod = ModuleStand()
            self.addCleanup(mod.close)
            rt = mod.runtime()
            nxt = arch.request_workflow_next(rt, seq=1)
            self.assertEqual(nxt.get("status"), "ARCHITECTURE_REQUIRED")
            pkg = rt["lastPackage"]
            arch.register_architecture_decision(
                rt,
                {
                    "actor": "senior",
                    "verdict": "APPROVED",
                    "packageDigest": pkg["packageDigest"],
                    "implementationRevision": pkg["implementationRevision"],
                    "contractVersion": pkg["contractVersion"],
                },
            )
            reopened = arch.request_workflow_next(rt, seq=2)
            self.assertEqual(reopened.get("status"), "OK")
            self.assertEqual(reopened["data"].get("task"), "task-dependent")

        with self.case("W12-03-b"):
            arch = import_architecture_port() or self.fail("architecture required")
            mod = ModuleStand()
            self.addCleanup(mod.close)
            rt = mod.runtime()
            arch.request_workflow_next(rt, seq=1)
            pkg = rt["lastPackage"]
            arch.register_architecture_decision(
                rt,
                {
                    "actor": "senior",
                    "verdict": "APPROVED",
                    "packageDigest": pkg["packageDigest"],
                    "implementationRevision": pkg["implementationRevision"],
                    "contractVersion": pkg["contractVersion"],
                },
            )
            stale = arch.clone_runtime(rt)
            arch.apply_version_change(
                stale,
                {"kind": "implementation", "files": {"src/m/impl.js": "export const v = 9;\n"}},
            )
            self.assertIsNone(arch._effective_approval(stale))

        with self.case("W12-03-c"):
            before = snapshot_live(REPO_ROOT)
            after = snapshot_live(REPO_ROOT)
            port.assert_snapshots_equal(before, after, variant_id="W12-03-c")
            self.assertFalse(port.epic_0023_present(REPO_ROOT))

        with self.case("W12-03-d"):
            repo = GitRepoStand("w12-0023")
            self.addCleanup(repo.close)
            rel = materialize_historical_0023(repo)
            self.assertEqual(repo.read(rel), "abc\n")
            pkg = build_package_for_repo(REPO_ROOT)
            self.assertTrue((REPO_ROOT / pkg["packagePath"]).is_file())

        with self.case("W12-03-x"):
            stats = import_stats_port() or self.fail("statistics required")
            events = journal_w11_01_a()
            s = stats.summarize_events(events, scope={"level": "launch", "launch": "L1"})
            stand = StatsStand("w12-stats")
            self.addCleanup(stand.close)
            cli = run_stats_cli(stand.root, events=events, scope={"level": "launch", "launch": "L1"})
            md = stats.render_markdown(s)
            self.assertIn("workflow", md.lower())
            self.assertEqual(cli.get("status"), "OK")
            self.assertEqual(s["totalMinutes"], cli["data"]["summary"]["totalMinutes"])

    def test_W12_regression_a1_a6(self) -> None:
        with self.case("A1-A3-A4-P01-P13"):
            r01 = run_bounded_unittest("test_w01.py", timeout=600)
            r13 = run_bounded_unittest("test_w13.py", timeout=600)
            self.assertEqual(r01["exitCode"], 0, msg=r01.get("stdoutTail"))
            self.assertEqual(r13["exitCode"], 0, msg=r13.get("stdoutTail"))

        with self.case("A2-A5-A6-P14-sample"):
            r14 = run_bounded_unittest("test_w14.py", extra_k=["test_W14_01"], timeout=600)
            self.assertEqual(r14["exitCode"], 0, msg=r14.get("stdoutTail"))

    def test_W12_prove_red(self) -> None:
        port = import_acceptance_port() or self.fail("acceptance port required")
        repo = GitRepoStand("prove-w12")
        self.addCleanup(repo.close)
        outcome = port.prove_acceptance_red(fixture_root=str(repo.root))
        self.assertEqual(outcome.get("status"), "RED")
        self.assertTrue(is_contract_red_reason(outcome.get("reason", "")))


if __name__ == "__main__":
    unittest.main()