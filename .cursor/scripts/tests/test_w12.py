"""TESTS WF-12: сквозная приёмка автоматизации (WF-10), переутверждение 0018."""

from __future__ import annotations

import unittest

import w01_support  # noqa: F401
import w03_support  # noqa: F401
import w04_support  # noqa: F401
import w05_support  # noqa: F401
import w09_support  # noqa: F401
import w10_support  # noqa: F401
import w11_support  # noqa: F401
import w15_support  # noqa: F401
import w16_support  # noqa: F401
import w17_support  # noqa: F401

import w18_support as _w18_support

w15_support.assert_cli = _w18_support.assert_cli
w17_support.assert_cli = _w18_support.assert_cli

from w01_support import REPO_ROOT, assert_response_envelope
from w04_support import W04Stand, assert_gate_blocked
from w09_support import GitRepoStand
from w12_support import (
    import_acceptance_port,
    is_contract_red_reason,
    materialize_historical_0023,
    probe_config_no_write,
    run_bounded_unittest,
    run_e2e_paired_control,
    run_package_paired_control,
    run_resume_paired_control,
)
from w16_support import W16Stand
from w18_support import (
    assert_no_new_0012_media,
    drive_standard_or_light_close_via_cli,
    drive_strict_close_via_cli,
    light_negative_then_retry_close,
    run_live_queue_observer_cycle,
    run_w12_03_architecture_cli,
    scenario_w12_02_cli_for_w18,
    snapshot_live_0012_media,
    standard_negative_then_retry_close,
    strict_negative_then_retry_close,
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
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_strict_close_via_cli(stand, variant_id="W12-01-a")

        with self.case("W12-01-b"):
            stand_neg = W16Stand()
            self.addCleanup(stand_neg.close)
            standard_negative_then_retry_close(stand_neg, variant_id="W12-01-b")
            stand_ok = W16Stand()
            self.addCleanup(stand_ok.close)
            drive_standard_or_light_close_via_cli(
                stand_ok, "STANDARD", variant_id="W12-01-b-ok", task_num="0088"
            )

        with self.case("W12-01-c"):
            stand_neg = W16Stand()
            self.addCleanup(stand_neg.close)
            light_negative_then_retry_close(stand_neg, variant_id="W12-01-c")
            stand_ok = W16Stand()
            self.addCleanup(stand_ok.close)
            drive_standard_or_light_close_via_cli(
                stand_ok, "LIGHT", variant_id="W12-01-c-ok", task_num="0091"
            )

        with self.case("W12-01-x"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            resp = probe_config_no_write(stand, variant_id="W12-01-x")
            assert_response_envelope(resp)
            self.assertEqual(resp.get("status"), "INVALID")
            stand_strict = W16Stand()
            self.addCleanup(stand_strict.close)
            strict_negative_then_retry_close(stand_strict, variant_id="W12-01-x-strict")

    def test_W12_02(self) -> None:
        with self.case("W12-02-a"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            out = scenario_w12_02_cli_for_w18(stand, variant_id="W12-02-a", stop="before-submit")
            self.assertIn(out["blocked"].get("status"), {"BLOCKED", "WAIT"})
            self.assertEqual(out["resume"].get("status"), "OK", msg=out["resume"])
            self.assertEqual(out["return"].get("status"), "OK", msg=out["return"])
            self.assertTrue(out["snap_before_stop"].get("assignment"))
            self.assertEqual(out["snap_before_stop"].get("launch"), "L1")

        with self.case("W12-02-b"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            out = scenario_w12_02_cli_for_w18(stand, variant_id="W12-02-b", stop="replay-only")
            self.assertEqual(out["resume"].get("status"), "OK", msg=out["resume"])
            again = out["again"]
            replay = out["replay"]
            self.assertEqual(again.get("status"), replay.get("status"), msg=(again, replay))
            if again.get("status") == "OK":
                self.assertEqual(
                    (again.get("data") or {}).get("assignment"),
                    (replay.get("data") or {}).get("assignment"),
                )
            else:
                self.assertIn(replay.get("status"), {"WAIT", "BLOCKED"})
                self.assertNotEqual((replay.get("data") or {}).get("assignment"), "A-second")

        with self.case("W12-02-c"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            out = scenario_w12_02_cli_for_w18(stand, variant_id="W12-02-c", stop="fixup")
            self.assertEqual(out["resume"].get("status"), "OK", msg=out["resume"])
            self.assertEqual(out["fixup"].get("status"), "OK", msg=out["fixup"])
            self.assertTrue(out.get("fixPath"))
            self.assertNotEqual(out.get("fixTask"), "0022")

        with self.case("W12-02-d"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path = stand.materialize_draft_task("STANDARD", task_num="0022")
            stand.validate_task(path, request_id="W12-02-d-val")
            stand.senior_approve(path, request_id="W12-02-d-appr")
            from w05_support import default_next_payload
            from w18_support import install_cli_op_recorder
            from w03_support import queue_seq

            install_cli_op_recorder(stand)
            nxt = stand.next(request_id="W12-02-d-n1", extra_payload=default_next_payload())
            pkg = nxt.get("data") or {}
            from w18_support import register_external_a1_c1

            register_external_a1_c1(stand, "0022", pkg, request_id="W12-02-d-reg")
            blocked = stand.run_op(
                "block",
                {
                    "reason": "external_call_unknown",
                    "affected": ["0022"],
                    "evidence": {"code": "A1-unknown", "chatId": "C1"},
                },
                actor="orchestrator",
                request_id="W12-02-d-block",
                expected_seq=queue_seq(stand),
            )
            self.assertEqual(blocked.get("status"), "OK", msg=blocked)
            unk = stand.next(request_id="W12-02-d-unk", extra_payload=default_next_payload())
            self.assertIn(unk.get("status"), {"BLOCKED", "WAIT"}, msg=unk)
            self.assertNotEqual((unk.get("data") or {}).get("assignment"), "A-second")

        with self.case("W12-02-x"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            out = scenario_w12_02_cli_for_w18(stand, variant_id="W12-02-x", stop="stale-summary")
            self.assertEqual(out["resume"].get("status"), "OK", msg=out["resume"])
            self.assertNotEqual(out["stale"].get("status"), "OK", msg=out["stale"])
            self.assertNotEqual(out["close"].get("status"), "OK", msg=out["close"])
            self.assertGreaterEqual(
                out["budget_after"]["reviewsConducted"],
                out["budget_before"]["reviewsConducted"],
            )

    def test_W12_03(self) -> None:
        port = import_acceptance_port()
        if port is None:
            self.fail("workflow_v2.acceptance отсутствует")

        with self.case("W12-03-a"):
            out = run_w12_03_architecture_cli(variant_id="W12-03-a", stale=False)
            self.assertEqual((out["opened"].get("data") or {}).get("task"), out["ids"]["dependent"])

        with self.case("W12-03-b"):
            out = run_w12_03_architecture_cli(variant_id="W12-03-b", stale=True)
            self.assertNotEqual(out["stale"].get("status"), "OK", msg=out["stale"])

        with self.case("W12-03-c"):
            run_live_queue_observer_cycle(variant_id="W12-03-c")
            self.assertFalse(port.epic_0023_present(REPO_ROOT))

        with self.case("W12-03-d"):
            repo = GitRepoStand("w12-0023")
            self.addCleanup(repo.close)
            rel = materialize_historical_0023(repo)
            self.assertEqual(repo.read(rel), "abc\n")
            media_before = snapshot_live_0012_media(REPO_ROOT)
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_strict_close_via_cli(stand, variant_id="W12-03-d-cli")
            media_after = snapshot_live_0012_media(REPO_ROOT)
            assert_no_new_0012_media(
                before=media_before, after=media_after, variant_id="W12-03-d-live"
            )
            historical = (
                REPO_ROOT
                / ".cursor/tasks/0024-epic-_-development-workflow/0012-task-_-acceptance"
                / "media/0012/implementation/architecture-review/3e0a52705df8490d"
            )
            self.assertTrue(historical.is_dir())

        with self.case("W12-03-x"):
            from w17_support import journal_max_seq, run_stats_contract_cli, stats_reference_from_stand_journal

            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_strict_close_via_cli(stand, variant_id="W12-03-x-prep")
            scope = {"level": "epic", "epic": "9001"}
            resp = run_stats_contract_cli(
                stand,
                {"scope": scope, "format": "json", "seq": journal_max_seq(stand)},
                request_id="W12-03-x-stats",
            )
            self.assertEqual(resp.get("status"), "OK", msg=resp)
            ref = stats_reference_from_stand_journal(
                stand, scope=scope, seq=journal_max_seq(stand), variant_id="W12-03-x-ref"
            )
            summary = resp.get("data", {}).get("summary") or {}
            self.assertEqual(summary.get("eventCount"), ref.get("eventCount"))

    def test_W12_regression_a1_a6(self) -> None:
        with self.case("A1-A3-A4-P01-P13"):
            r01 = run_bounded_unittest("test_w01.py", timeout=600)
            r13 = run_bounded_unittest("test_w13.py", timeout=600)
            self.assertEqual(r01["exitCode"], 0, msg=r01.get("stdoutFull") or r01.get("stdoutTail"))
            self.assertEqual(r13["exitCode"], 0, msg=r13.get("stdoutFull") or r13.get("stdoutTail"))

        with self.case("A2-A5-A6-P14-sample"):
            r14 = run_bounded_unittest("test_w14.py", extra_k=["test_W14_01"], timeout=600)
            self.assertEqual(r14["exitCode"], 0, msg=r14.get("stdoutFull") or r14.get("stdoutTail"))

    def test_W12_prove_red(self) -> None:
        port = import_acceptance_port() or self.fail("acceptance port required")
        repo = GitRepoStand("prove-w12")
        self.addCleanup(repo.close)
        outcome = port.prove_acceptance_red(fixture_root=str(repo.root))
        self.assertEqual(outcome.get("status"), "RED")
        self.assertTrue(is_contract_red_reason(outcome.get("reason", "")))


if __name__ == "__main__":
    unittest.main()
