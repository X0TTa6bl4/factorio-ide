"""TESTS WF-18: сквозная приёмка 0018, пакет FINAL и сохранность очереди."""

from __future__ import annotations

import unittest

import w01_support  # noqa: F401
import w03_support  # noqa: F401
import w04_support  # noqa: F401
import w05_support  # noqa: F401
import w12_support  # noqa: F401
import w15_support  # noqa: F401
import w16_support  # noqa: F401
import w17_support  # noqa: F401

import w18_support as _w18_support
from w18_authority_controls import WorkflowAuthorityControls
from w18_effect_controls import WorkflowEffectControls
from w18_lifecycle_controls import WorkflowLifecycleControls
from w18_run_controls import WorkflowRunControls

w15_support.assert_cli = _w18_support.assert_cli
w17_support.assert_cli = _w18_support.assert_cli

from w12_support import (
    materialize_historical_0023,
    run_e2e_paired_control,
    run_package_paired_control,
    run_resume_paired_control,
)
from w16_support import W16Stand
from w17_support import (
    assert_close_contract_effect,
    close_key_from_response_or_journal,
    close_payload_for_task,
    drive_strict_two_pass_real_impl,
    git_head,
    run_close,
    run_architecture_runtime_fake_ok_control,
)

from w18_support import (
    CONTRACT_10_3_OPS,
    FINAL_BUNDLE_COPY,
    assert_fake_ok_rejects_journal,
    assert_final_bundle_copy_accepts,
    assert_final_bundle_rejects,
    compute_preview_inputs,
    drive_standard_or_light_close_via_cli,
    drive_strict_close_via_cli,
    light_negative_then_retry_close,
    live_queue_tamper_copy_control,
    run_docker_w16_02_safety,
    run_fake_close_observer_control,
    run_historical_check_commit,
    run_live_queue_observer_cycle,
    run_reassert_and_base_profiles,
    run_w18_02_a_review_confirm_close,
    run_w18_02_a_review_history_budget,
    run_w18_02_a_review_mask_empty_pass,
    run_w18_02_a_review_unresolved,
    run_w18_02_b_architecture_gate,
    run_w18_02_b_busy_reserve,
    run_w18_02_b_foreign_approved_gate,
    run_w18_02_b_free_reserve,
    run_w18_02_d_return_new_launch_close,
    run_w18_02_e_full_set,
    run_w18_02_e_mid_tests_return,
    sample_final_bundle,
    scenario_w12_02_cli_for_w18,
    standard_negative_then_retry_close,
    strict_negative_then_retry_close,
    verify_all_discovery_patterns,
    verify_contract_ops_table,
    verify_docker_cleanup_source,
)


class WorkflowW18Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W18_00_docker_and_meta(self) -> None:
        with self.case("W18-meta-docker-w16-02"):
            res = run_docker_w16_02_safety(variant_id="W18-meta-docker-w16-02")
            self.assertEqual(res.get("exitCode"), 0, msg=res.get("stdoutFull") or res.get("stdoutTail"))

        with self.case("W18-meta-historical"):
            rows = run_historical_check_commit()
            for row in rows:
                self.assertEqual(row.get("status"), "historical_ok", msg=row)

        with self.case("W18-meta-all-composition"):
            info = verify_all_discovery_patterns(variant_id="W18-meta-all")
            self.assertEqual(info["count_all"], 18)
            self.assertEqual(info["count_base"], 3)
            self.assertIn("test_w18.py", info["all"])

        with self.case("W18-meta-ops-18"):
            ops = verify_contract_ops_table(variant_id="W18-meta-ops")
            self.assertEqual(len(set(ops["known"]) & CONTRACT_10_3_OPS), 18)

        with self.case("W18-meta-docker-cleanup-source"):
            verify_docker_cleanup_source(variant_id="W18-meta-docker")

    def test_W18_reassert_smoke(self) -> None:
        with self.case("W18-reassert-bundles"):
            results = run_reassert_and_base_profiles()
            for key, res in results.items():
                self.assertIn("exitCode", res, msg=key)
                self.assertEqual(
                    res.get("exitCode"),
                    0,
                    msg=f"{key}: {(res.get('stdoutFull') or '')}\n{(res.get('stderrFull') or '')}",
                )

    def test_W18_01_sensitivity(self) -> None:
        with self.case("W18-01-sensitivity-e2e"):
            run_e2e_paired_control("W18-01-sensitivity-e2e")
        with self.case("W18-01-sensitivity-resume"):
            run_resume_paired_control("W18-01-sensitivity-resume")
        with self.case("W18-01-sensitivity-package"):
            run_package_paired_control("W18-01-sensitivity-package")

    def test_W18_fake_ok_without_effect(self) -> None:
        with self.case("W18-x-fake-close"):
            run_fake_close_observer_control("W18-x-fake-close")
        with self.case("W18-x-fake-architecture"):
            run_architecture_runtime_fake_ok_control("W18-x-fake-architecture")
        with self.case("W18-x-fake-journal-envelope"):
            before = b'{"seq":1}'
            resp = {
                "schema": 1,
                "seq": 2,
                "status": "OK",
                "action": "NONE",
                "reason": "close_ready",
                "data": {},
                "next": [],
            }
            with self.assertRaises(AssertionError):
                assert_fake_ok_rejects_journal(
                    variant_id="W18-x-fake-journal",
                    journal_before=before,
                    journal_after=before,
                    git_before="deadbeef",
                    git_after="deadbeef",
                    ok_response=resp,
                )

    def test_W18_01(self) -> None:
        with self.case("W18-01-a-strict"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_strict_close_via_cli(stand, variant_id="W18-01-a-strict")

        with self.case("W18-01-a-standard"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_standard_or_light_close_via_cli(
                stand, "STANDARD", variant_id="W18-01-a-standard", task_num="0093"
            )

        with self.case("W18-01-a-light"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_standard_or_light_close_via_cli(
                stand, "LIGHT", variant_id="W18-01-a-light", task_num="0092"
            )

        with self.case("W18-01-b-strict-missing-tests-pass"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            strict_negative_then_retry_close(stand, variant_id="W18-01-b-strict")

        with self.case("W18-01-b-standard-missing-final-green"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            standard_negative_then_retry_close(stand, variant_id="W18-01-b-standard")

        with self.case("W18-01-b-light-missing-evidence"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            light_negative_then_retry_close(stand, variant_id="W18-01-b-light")

        with self.case("W18-01-c-observer-close"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, evidence = drive_strict_two_pass_real_impl(stand, variant_id="W18-01-c")
            head = git_head(stand)
            resp = run_close(
                stand,
                close_payload_for_task(stand, task, evidence),
                task=task,
                request_id="W18-01-c-close",
            )
            assert_close_contract_effect(
                stand,
                resp,
                variant_id="W18-01-c",
                task_root=path,
                base_head=head,
                foreign_snapshot=None,
                close_key=close_key_from_response_or_journal(stand, resp),
            )

    def test_W18_02(self) -> None:
        with self.case("W18-02-a-resume-fixup"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            out = scenario_w12_02_cli_for_w18(stand, variant_id="W18-02-a", stop="before-submit")
            self.assertIn(out["blocked"].get("status"), {"BLOCKED", "WAIT"})
            self.assertEqual(out["resume"].get("status"), "OK", msg=out["resume"])
            self.assertEqual(out["return"].get("status"), "OK", msg=out["return"])
            self.assertEqual(out["fixup"].get("status"), "OK", msg=out["fixup"])
            self.assertFalse(out.get("snap_before_stop") is None)

        with self.case("W18-02-b-free"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            run_w18_02_b_free_reserve(stand, variant_id="W18-02-b-free")

        with self.case("W18-02-b-busy"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            run_w18_02_b_busy_reserve(stand, variant_id="W18-02-b-busy")

        with self.case("W18-02-b-foreign-approved"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            run_w18_02_b_foreign_approved_gate(stand, variant_id="W18-02-b-foreign")

        with self.case("W18-02-c-live-queue"):
            run_live_queue_observer_cycle(variant_id="W18-02-c")

        with self.case("W18-02-c-historical-0023"):
            from w09_support import GitRepoStand

            repo = GitRepoStand("w18-0023")
            self.addCleanup(repo.close)
            rel = materialize_historical_0023(repo)
            self.assertEqual(repo.read(rel), "abc\n")

        with self.case("W18-02-c-tamper-copy"):
            live_queue_tamper_copy_control(variant_id="W18-02-c-control")

        with self.case("W18-02-e-no-owner"):
            run_w18_02_e_full_set(variant_id="W18-02-e")
        with self.case("W18-02-e-mid-tests-return"):
            run_w18_02_e_mid_tests_return(variant_id="W18-02-e-mid")

    def test_W18_02_review(self) -> None:
        with self.case("W18-02-a-review-unresolved"):
            run_w18_02_a_review_unresolved(variant_id="W18-02-a-review-unresolved")
        with self.case("W18-02-a-review-mask"):
            run_w18_02_a_review_mask_empty_pass(variant_id="W18-02-a-review-mask")
        with self.case("W18-02-a-review-confirm"):
            run_w18_02_a_review_confirm_close(variant_id="W18-02-a-review-confirm")
        with self.case("W18-02-a-review-history"):
            run_w18_02_a_review_history_budget(variant_id="W18-02-a-review-history")
        with self.case("W18-02-d-review-close"):
            run_w18_02_d_return_new_launch_close(variant_id="W18-02-d-review-close")

    def test_W18_03(self) -> None:
        base = sample_final_bundle()
        with self.case("W18-03-a-complete"):
            assert_final_bundle_copy_accepts(FINAL_BUNDLE_COPY, variant_id="W18-03-a-complete")

        with self.case("W18-03-a-missing-verify-log"):
            assert_final_bundle_rejects(
                base,
                variant_id="W18-03-a-missing-verify-log",
                mutator=lambda b: b,
                expect_substring="verify",
            )

        with self.case("W18-03-a-missing-w14"):
            assert_final_bundle_rejects(
                base,
                variant_id="W18-03-a-missing-w14",
                mutator=lambda b: b,
                expect_substring="w14",
            )

        with self.case("W18-03-a-lost-variant"):
            assert_final_bundle_rejects(
                base,
                variant_id="W18-03-a-lost-variant",
                mutator=lambda b: b,
                expect_substring="вариант",
            )

        with self.case("W18-03-a-bad-revision"):
            assert_final_bundle_rejects(
                base,
                variant_id="W18-03-a-bad-revision",
                mutator=lambda b: b,
                expect_substring="revision",
            )

        with self.case("W18-03-a-wrong-summary"):
            assert_final_bundle_rejects(
                base,
                variant_id="W18-03-a-wrong-summary",
                mutator=lambda b: b,
                expect_substring="назначения",
            )

        with self.case("W18-03-a-p12-only-final"):
            assert_final_bundle_rejects(
                base,
                variant_id="W18-03-a-p12-only",
                mutator=lambda b: b,
                expect_substring="final",
            )

        with self.case("W18-03-a-bad-receipt"):
            assert_final_bundle_rejects(
                base,
                variant_id="W18-03-a-bad-receipt",
                mutator=lambda b: b,
                expect_substring="квитанция",
            )

        with self.case("W18-03-a-foreign-green"):
            assert_final_bundle_rejects(
                base,
                variant_id="W18-03-a-foreign-green",
                mutator=lambda b: b,
                expect_substring="green",
            )

    def test_W18_preview_inputs(self) -> None:
        with self.case("W18-preview-manifest-note"):
            doc = compute_preview_inputs(
                ".cursor/tasks/0024-epic-_-development-workflow/0018-task-_-workflow-final/0000-workflow-final.md"
            )
            self.assertGreaterEqual(doc.get("count", 0), 30)
            self.assertIn("не манифест", str(doc.get("note") or ""))
            paths = doc.get("inputs") or []
            self.assertIn(".cursor/scripts/tests/test_w18.py", paths)
            self.assertIn(".cursor/scripts/tests/w18_support.py", paths)
            for group in ("authority", "effect", "lifecycle", "run"):
                self.assertIn(f".cursor/scripts/tests/w18_{group}_controls.py", paths)
            self.assertIn(".cursor/scripts/tests/test_w12.py", paths)
            self.assertIn(
                ".cursor/tasks/0024-epic-_-development-workflow/0018-task-_-workflow-final/0100-tests.md",
                paths,
            )
            for forbidden in (
                "0000-workflow-final.md",
                "workflow_v2/workflow.py",
                "operations.py",
            ):
                for p in paths:
                    self.assertNotIn(forbidden, p)

    def test_W18_z_ops_aggregate(self) -> None:
        from w18_support import record_cli_op_for_missing_ops, verify_ops_seen_aggregate

        with self.case("W18-meta-ops-aggregate"):
            record_cli_op_for_missing_ops(variant_id="W18-meta-ops-fill")
            verify_ops_seen_aggregate(variant_id="W18-meta-ops-aggregate")


if __name__ == "__main__":
    unittest.main()
