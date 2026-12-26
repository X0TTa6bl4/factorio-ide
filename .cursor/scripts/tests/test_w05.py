"""TESTS WF-05: назначения, register, new-launch (этап RED → GREEN)."""

from __future__ import annotations

import json
import unittest

import w01_support  # noqa: F401
import w03_support  # noqa: F401
import w04_support  # noqa: F401
import w13_support  # noqa: F401

from w01_support import DEFAULT_CAPABILITIES, assert_response_envelope, digest_for_config
from w03_support import count_journal_events, queue_seq
from w04_support import (
    assert_transition_assignment,
    full_cli_review_summary,
    guard_transition_cli,
)
from w13_support import capabilities_without_model
from w05_support import (
    M21_ROOT,
    Q31_DIR,
    Q31_ROOT,
    S17_ROOT,
    S22_CORE,
    S22_DIR,
    S22_ROOT,
    W05Stand,
    assert_assignment_package,
    assert_wait_same_assignment,
    default_next_payload,
    load_fixture,
    run_assignment_field_paired_control,
    run_register_mismatch_paired_control,
)
from w15_support import (
    W15Stand,
    assert_cli,
    materialize_w90_assignment_plans,
    materialize_w90_execution_tree,
    plan_for_task_dir,
    run_assigned_selection_evidence,
)


class WorkflowW05Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W05_01_sensitivity(self) -> None:
        run_assignment_field_paired_control("W05-01-sensitivity")
        run_register_mismatch_paired_control("W05-02-sensitivity-register")

    def test_W05_02_sensitivity(self) -> None:
        run_register_mismatch_paired_control("W05-02-sensitivity")

    def test_W05_03_sensitivity(self) -> None:
        run_assignment_field_paired_control("W05-03-sensitivity")

    def test_W05_01(self) -> None:
        with self.case("W05-01-a"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0017")
            stand.seed_profiles()
            stand.seed_journal_task_start("0017", request_id="w05-s17-start")
            stand.seed_s17_tests_ready()
            resp = stand.next(request_id="w05-01-a", extra_payload=default_next_payload())
            pkg = assert_assignment_package(
                resp,
                variant_id="W05-01-a",
                stand=stand,
                expect_phase="REVIEW_TESTS",
                expect_role="reviewer",
                expect_chat="G-R-17",
            )
            self.assertEqual(pkg.get("task"), "0017")

        with self.case("W05-01-b"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0017")
            stand.seed_profiles()
            stand.seed_journal_task_start("0017", request_id="w05-s17-start")
            stand.seed_s17_tests_ready()
            first = stand.next(request_id="w05-01-b-first", extra_payload=default_next_payload())
            pkg = assert_assignment_package(
                first,
                variant_id="W05-01-b-first",
                stand=stand,
                expect_phase="REVIEW_TESTS",
                expect_role="reviewer",
            )
            repeat = stand.next(request_id="w05-01-b-repeat", extra_payload=default_next_payload())
            assert_wait_same_assignment(repeat, variant_id="W05-01-b", previous=pkg)

        with self.case("W05-01-c"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0017")
            stand.seed_profiles()
            stand.seed_journal_task_start("0017", request_id="w05-s17-start")
            stand.seed_s17_tests_ready()
            resp = stand.next(
                request_id="w05-01-c",
                extra_payload={**default_next_payload(), "role": "executor"},
            )
            self.assertEqual(resp.get("status"), "DENIED")
            self.assertEqual(resp.get("reason"), "role_mismatch")

        with self.case("W05-01-x-config-blocked"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0017")
            stand.seed_profiles()
            stand.seed_journal_task_start("0017", request_id="w05-s17-start")
            stand.seed_s17_tests_ready()
            caps = capabilities_without_model("grok")
            resp = stand.next(
                request_id="w05-01-x-block",
                extra_payload={
                    "launch": "L1",
                    "configPath": ".cursor/workflow.json",
                    "capabilities": caps,
                },
            )
            self.assertEqual(resp.get("status"), "BLOCKED")

        with self.case("W05-01-x-digest-stable"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            cfg_a = load_fixture("workflow-config-a.json")
            stand.write_config_file(".cursor/workflow.json", cfg_a)
            stand.materialize_task("0017")
            stand.seed_profiles()
            stand.seed_journal_task_start("0017", request_id="w05-s17-start")
            stand.seed_s17_tests_ready()
            digest_a = digest_for_config(cfg_a)
            first = stand.next(request_id="w05-01-x-a", extra_payload=default_next_payload())
            pkg_a = assert_assignment_package(
                first,
                variant_id="W05-01-x-a",
                stand=stand,
                expect_phase="REVIEW_TESTS",
                expect_role="reviewer",
            )
            self.assertEqual(pkg_a.get("configDigest"), digest_a)
            cfg_b = load_fixture("workflow-config-b.json")
            stand.write_config_file(".cursor/workflow.json", cfg_b)
            registered = stand.register(
                task="0017",
                actor="reviewer",
                payload={"reviewPass": True},
                request_id="w05-01-x-reg",
            )
            if stand.load_state().get("admissions", {}).get("0017", {}).get("testsReviewPass"):
                raise AssertionError("W05-01-x: reviewPass в register не должен давать PASS")
            reserved = stand.load_state().get("activePackage") or stand.load_state().get("assignment")
            self.assertTrue(reserved, msg="W05-01-x: register снял резерв")
            pkg = stand.load_state().get("activePackage") or pkg_a
            registered_ok = stand.register(
                task="0017",
                actor="orchestrator",
                payload={
                    "agentId": "rev-w05-01-x",
                    "chatId": pkg.get("chatId") or "G-R-17",
                    "modelId": pkg.get("modelId") or "grok",
                    "role": "reviewer",
                },
                request_id="w05-01-x-reg-ok",
            )
            self.assertEqual(registered_ok.get("status"), "OK", msg=registered_ok)
            summary_rel = ".cursor/w05-review-pass.json"
            raw = json.dumps(
                full_cli_review_summary(task="0017", phase="TESTS", package=pkg),
                sort_keys=True,
            ) + "\n"
            stand.write_text(summary_rel, raw)
            digest = __import__("hashlib").sha256(raw.encode("utf-8")).hexdigest()
            reviewed = stand.run_op(
                "review",
                {"reportPath": summary_rel, "digest": digest},
                actor="orchestrator",
                task="0017",
                request_id="w05-01-x-review",
                expected_seq=queue_seq(stand),
            )
            if reviewed.get("reason") == "unknown_command":
                raise AssertionError(f"W05-01-x: review CLI недоступен: {reviewed!r}")
            self.assertEqual(reviewed.get("status"), "OK", msg=reviewed)
            self.assertTrue(stand.load_state().get("admissions", {}).get("0017", {}).get("testsReviewPass"))
            repeat = stand.next(
                request_id="w05-01-x-resume",
                extra_payload={**default_next_payload(), "resumeConfig": True},
            )
            pkg_resume = assert_assignment_package(
                repeat,
                variant_id="W05-01-x-resume",
                stand=stand,
                expect_phase="IMPLEMENTATION",
                expect_role="executor",
            )
            self.assertEqual(pkg_resume.get("configDigest"), digest_a)

        with self.case("W05-01-m21-fix"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0021")
            stand.seed_profiles()
            stand.seed_journal_task_start("0021", request_id="w05-m21-start")
            stand.seed_m21_return()
            resp = stand.next(request_id="w05-01-m21", extra_payload=default_next_payload())
            pkg = assert_assignment_package(
                resp,
                variant_id="W05-01-m21",
                stand=stand,
                expect_phase="FIX",
                expect_role="executor",
                expect_chat="C-21",
            )
            self.assertEqual(pkg.get("task"), "0021")

    def test_W05_02(self) -> None:
        with self.case("W05-02-a"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0022")
            stand.seed_profiles()
            stand.seed_journal_task_start("0022", request_id="w05-s22-start")
            stand.seed_s22_handoff()
            resp = stand.next(request_id="w05-02-a", extra_payload=default_next_payload())
            pkg = assert_assignment_package(
                resp,
                variant_id="W05-02-a",
                stand=stand,
                expect_phase="IMPLEMENTATION",
                expect_role="executor",
                expect_chat="C-new-22",
            )
            refs = stand.load_state().get("admissions", {}).get("0022", {}).get("decisionRefs")
            self.assertTrue(refs)

        with self.case("W05-02-b"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0022")
            plan = plan_for_task_dir(S22_DIR, task_id="0022")
            stand.write_text(f"{S22_DIR}/plan.json", json.dumps(plan))
            materialize_w90_execution_tree(stand)
            materialize_w90_assignment_plans(stand, S22_ROOT)
            stand.seed_profiles()
            stand.seed_journal_task_start("0022", request_id="w05-s22-start")
            stand.seed_s22_handoff()
            impl = stand.next(request_id="w05-02-b-impl", extra_payload=default_next_payload())
            impl_pkg = assert_assignment_package(
                impl,
                variant_id="W05-02-b-impl",
                stand=stand,
                expect_phase="IMPLEMENTATION",
                expect_role="executor",
                expect_chat="C-new-22",
            )
            registered = stand.register(
                task="0022",
                actor="orchestrator",
                payload={"agentId": "w05-02-b-executor", "chatId": impl_pkg["chatId"]},
                request_id="w05-02-b-reg",
            )
            assert_cli(stand, registered, variant_id="W05-02-b-reg", op="register")
            self.assertEqual(registered.get("status"), "OK", msg=registered)
            self.assertEqual(registered["data"]["assignment"], impl_pkg["assignment"])
            reserved = stand.load_state().get("activePackage") or stand.load_state().get("assignment")
            self.assertTrue(reserved, msg="W05-02-b: register снял резерв")
            wait = stand.next(request_id="w05-02-b-wait", extra_payload=default_next_payload())
            self.assertEqual(wait.get("status"), "WAIT", msg=wait)
            started = stand.run_op(
                "step-start",
                {"step": "0200", "path": S22_CORE},
                actor="executor",
                task="0022",
                step="0200",
                request_id="w05-02-b-start",
                expected_seq=queue_seq(stand),
            )
            assert_cli(stand, started, variant_id="W05-02-b-start", op="step-start")
            self.assertEqual(started["status"], "OK", msg=started)
            evidence_rel, digest, proof = run_assigned_selection_evidence(
                stand, task_root=S22_ROOT, task_num="0022", selection_id="SEL-W90-02",
                phase=impl_pkg["phase"], variant_id="W05-02-b",
            )
            completed = stand.run_op(
                "step-complete",
                {"step": "0200", "path": S22_CORE, "evidence": proof},
                actor="executor",
                task="0022",
                step="0200",
                request_id="w05-02-b-complete",
                expected_seq=queue_seq(stand),
            )
            assert_cli(stand, completed, variant_id="W05-02-b-complete", op="step-complete")
            self.assertEqual(completed["status"], "OK", msg=completed)
            submitted = stand.run_op(
                "submit",
                {"resultPath": evidence_rel, "digest": digest, "eventsPath": proof["eventsPath"]},
                actor="orchestrator",
                task="0022",
                request_id="w05-02-b-submit",
                expected_seq=queue_seq(stand),
            )
            assert_cli(stand, submitted, variant_id="W05-02-b-submit", op="submit")
            self.assertEqual(submitted.get("status"), "OK", msg=submitted)
            reserved_after = stand.load_state().get("activePackage") or stand.load_state().get("assignment")
            self.assertFalse(reserved_after, msg="W05-02-b: после submit резерв должен быть снят штатно")
            review = stand.next(request_id="w05-02-b-review", extra_payload=default_next_payload())
            review_pkg = assert_assignment_package(
                review,
                variant_id="W05-02-b-review",
                stand=stand,
                expect_phase="REVIEW_IMPLEMENTATION",
                expect_role="reviewer",
                expect_chat="R-22",
            )
            self.assertNotEqual(review_pkg.get("chatId"), impl_pkg.get("chatId"))

        with self.case("W05-02-c"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0022")
            stand.seed_profiles()
            stand.seed_journal_task_start("0022", request_id="w05-s22-start")
            stand.seed_s22_handoff()
            stand.next(request_id="w05-02-c-first", extra_payload=default_next_payload())
            again = stand.next(request_id="w05-02-c-wait", extra_payload=default_next_payload())
            self.assertEqual(again.get("status"), "WAIT")

        with self.case("W05-02-x-register"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0022")
            stand.seed_profiles()
            stand.seed_journal_task_start("0022", request_id="w05-s22-start")
            stand.seed_s22_handoff()
            stand.next(request_id="w05-02-x-next", extra_payload=default_next_payload())
            pkg = stand.load_state().get("activePackage") or {}
            base_payload = {
                "assignment": pkg.get("assignment"),
                "launch": pkg.get("launch"),
                "role": pkg.get("role"),
                "modelId": pkg.get("modelId"),
                "chatId": pkg.get("chatId"),
                "revision": pkg.get("revision"),
            }
            wrongs = {
                "modelId": "not-the-assigned-model",
                "role": "reviewer",
                "assignment": "A-wrong",
                "launch": "L-wrong",
                "revision": "0" * 64,
                "chatId": "C-wrong",
            }
            for field, wrong in wrongs.items():
                with self.subTest(field=field):
                    payload = dict(base_payload)
                    payload[field] = wrong
                    resp = stand.register(
                        task="0022",
                        actor="executor",
                        payload=payload,
                        request_id=f"w05-02-x-{field}",
                    )
                    self.assertEqual(resp.get("status"), "DENIED", msg=f"{field}: {resp!r}")

    def test_W05_03(self) -> None:
        with self.case("W05-03-a"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0031")
            stand.seed_profiles()
            stand.seed_journal_task_start("0031", request_id="w05-q31-start")
            stand.seed_q31_completed_launch()
            review_next = stand.next(request_id="w05-03-a-rn", extra_payload=default_next_payload())
            pkg_review = review_next.get("data") or stand.load_state().get("activePackage") or {}
            registered = stand.register(
                task="0031",
                actor="orchestrator",
                payload={
                    "agentId": "rev-w05-03-a",
                    "chatId": pkg_review.get("chatId") or "G1",
                    "modelId": pkg_review.get("modelId") or "grok",
                    "role": "reviewer",
                },
                request_id="w05-03-a-reg",
            )
            finding = {
                "id": "F-L1",
                "severity": "BLOCKER",
                "origin": "INITIAL",
                "requirement": "new-launch-transfer",
                "location": "w05-03-a:finding",
                "state": "OPEN",
            }
            summary_rel = ".cursor/w05-03-a-cr.json"
            raw = json.dumps(
                full_cli_review_summary(
                    task="0031",
                    phase="TESTS",
                    package=pkg_review,
                    verdict="CHANGES_REQUIRED",
                    findings=[finding],
                ),
                sort_keys=True,
            ) + "\n"
            stand.write_text(summary_rel, raw)
            digest = __import__("hashlib").sha256(raw.encode("utf-8")).hexdigest()
            reviewed = stand.run_op(
                "review",
                {"reportPath": summary_rel, "digest": digest},
                actor="orchestrator",
                task="0031",
                request_id="w05-03-a-review",
                expected_seq=queue_seq(stand),
            )
            if reviewed.get("reason") == "unknown_command":
                raise AssertionError(f"W05-03-a: review CLI недоступен: {reviewed!r}")
            recorded = stand.load_state().get("openFindings") or stand.load_state().get("findings") or []
            self.assertIn("F-L1", json.dumps(recorded), msg=stand.load_state())
            stand.run_op(
                "block",
                {"reason": "owner-stop", "affected": ["0031"], "evidence": {"code": "manual"}},
                actor="orchestrator",
                task="0031",
                request_id="w05-03-a-block",
                expected_seq=queue_seq(stand),
            )
            launch = stand.run_op(
                "new-launch",
                {
                    "previousLaunch": "L1",
                    "reason": "w05-03-a explicit L2",
                    "ownerDecision": True,
                },
                request_id="w05-03-a-l2",
                expected_seq=queue_seq(stand),
            )
            guard_transition_cli(launch, variant_id="W05-03-a", op="new-launch")
            self.assertEqual(launch.get("status"), "OK")
            self.assertEqual(launch.get("data", {}).get("launch"), "L2")
            findings = (
                (launch.get("data") or {}).get("openFindings")
                or (launch.get("data") or {}).get("findings")
                or stand.load_state().get("openFindings")
                or stand.load_state().get("findings")
            )
            self.assertTrue(findings, msg=launch)
            self.assertIn("F-L1", json.dumps(findings))
            nxt = stand.next(request_id="w05-03-a-next", extra_payload={**default_next_payload(), "launch": "L2"})
            pkg = assert_assignment_package(
                nxt,
                variant_id="W05-03-a",
                stand=stand,
                expect_phase="FIX",
                expect_role="executor",
            )
            participants = stand.load_state().get("participants", {}).get("L2", {})
            self.assertNotIn("C1", json.dumps(participants))
            self.assertNotIn("G1", json.dumps(participants))

        with self.case("W05-03-b"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0031")
            stand.seed_profiles()
            st = stand.load_state()
            st["launch"] = "L1"
            stand.save_state(st)
            blocked = stand.run_op(
                "new-launch",
                {"previousLaunch": "L1"},
                request_id="w05-03-b",
                expected_seq=queue_seq(stand),
            )
            self.assertEqual(blocked.get("status"), "BLOCKED")
            self.assertEqual(blocked.get("reason"), "new_launch_reason_required")

        with self.case("W05-03-c"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0031")
            stand.seed_profiles()
            stand.seed_journal_task_start("0031", request_id="w05-q31-start")
            stand.seed_q31_completed_launch()
            stand.run_op(
                "new-launch",
                {
                    "previousLaunch": "L1",
                    "reason": "explicit L2",
                    "ownerDecision": True,
                },
                request_id="w05-03-c-l2",
                expected_seq=queue_seq(stand),
            )
            denied = stand.next(
                request_id="w05-03-c-reuse",
                extra_payload={
                    **default_next_payload(),
                    "launch": "L2",
                    "chatId": "C1",
                    "previousLaunch": "L1",
                },
            )
            self.assertEqual(denied.get("status"), "DENIED")
            self.assertEqual(denied.get("reason"), "chat_reuse_forbidden")

        with self.case("W05-03-d-recover"):
            stand = W05Stand()
            self.addCleanup(stand.close)
            stand.materialize_task("0031")
            stand.seed_profiles()
            stand.seed_journal_task_start("0031", request_id="w05-q31-start")
            stand.seed_admissions(
                "0031",
                {
                    "testsPass": True,
                    "manifestChecked": True,
                    "testsReviewPass": False,
                    "chatLossConfirmed": False,
                    "externalCallOutcome": "unknown",
                },
            )
            blocked = stand.next(
                request_id="w05-03-d-blocked",
                extra_payload={
                    **default_next_payload(),
                    "recoverChat": {"confirmed": True, "role": "executor", "newChatId": "C-rec"},
                },
            )
            self.assertEqual(blocked.get("status"), "BLOCKED")
            stand.seed_admissions(
                "0031",
                {
                    "chatLossConfirmed": True,
                    "externalCallOutcome": "completed",
                    "recoveryContext": {
                        "summaryPath": f"{Q31_DIR}/media/0000/reviews/last.json",
                        "openIds": ["F-1"],
                        "decisions": ["D-1"],
                        "revision": "rev-recovery",
                    },
                },
            )
            stand.write_text(
                f"{Q31_DIR}/media/0000/reviews/last.json",
                json.dumps({"schema": 1, "summary": "ok"}, sort_keys=True) + "\n",
            )
            ok = stand.next(
                request_id="w05-03-d-ok",
                extra_payload={
                    **default_next_payload(),
                    "recoverChat": {"confirmed": True, "role": "executor", "newChatId": "C-rec-2"},
                },
            )
            self.assertEqual(ok.get("status"), "OK")
