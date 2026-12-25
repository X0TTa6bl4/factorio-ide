"""TESTS WF-17: close, architecture gate, stats from epic journal."""

from __future__ import annotations

import json
import unittest

import w01_support  # noqa: F401
import w03_support  # noqa: F401
import w04_support  # noqa: F401
import w11_support  # noqa: F401
import w15_support  # noqa: F401
import w16_support  # noqa: F401

from w01_support import assert_response_envelope
from w03_support import product_content_revision_digest, queue_seq
from w04_support import W04Stand, guard_transition_cli
from w05_support import default_next_payload
from w11_support import journal_w11_01_a
from w15_support import assert_cli, load_epic_state
from w16_support import W16Stand

from w17_support import (
    ARCH_STATE_REL,
    add_foreign_git_noise,
    assert_architecture_gate_after_module_m,
    assert_architecture_op_contract,
    assert_package_signal,
    assert_close_contract_effect,
    assert_close_refusal_preserves_head,
    assert_interrupt_before_receipt,
    assert_next_blocked_until_resume,
    assert_next_never_opens_dependent_before_gate,
    assert_runtime_does_not_open_dependent,
    assert_stats_journal_read_required,
    assert_stats_matches_independent,
    assert_stats_rejects_untrusted_source,
    close_key_from_response_or_journal,
    close_payload_for_task,
    drive_strict_two_pass_real_impl,
    drive_strict_two_pass_then_revoke_tests_review,
    drive_strict_two_pass_with_open_step,
    drive_strict_upto_tests_review_pass,
    git_head,
    git_rev_list_count,
    inject_ambiguous_git_history,
    interrupt_close_after_commit,
    append_overlap_intervals_to_stand_journal,
    architecture_payload_for_module_m,
    assert_journal_chain_valid,
    journal_architecture_decision,
    journal_bytes_snapshot,
    journal_max_seq,
    last_journal_event_of_kind,
    materialize_architecture_task_files,
    module_m_task_root,
    prepare_architecture_module_stand,
    prepare_closed_module_and_package,
    require_package_after_closed_m,
    restart_architecture_stand,
    run_architecture_cli,
    run_architecture_runtime_fake_ok_control,
    run_close,
    run_close_envelope_paired_control,
    run_close_fake_ok_on_stand,
    run_stats_contract_cli,
    run_stats_fake_ok_on_stand,
    stats_reference_from_stand_journal,
    worktree_bytes_snapshot,
    write_fake_architecture_runtime,
)


class WorkflowW17Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W17_01_sensitivity(self) -> None:
        run_close_envelope_paired_control("W17-01-sensitivity-envelope")
        run_close_fake_ok_on_stand("W17-01-sensitivity-close-observer")

    def test_W17_02_sensitivity(self) -> None:
        # Только проверка сравнения. Состояние очереди, CLI и Git не подменяем.
        package = {"packageDigest": "a" * 64}
        signal = {"schema": 1, "seq": 1, "status": "WAIT",
                  "action": "ARCHITECTURE_REQUIRED", "reason": "module_acceptance_pending",
                  "data": dict(package), "next": ["architecture"]}
        assert_package_signal(signal, package)
        for suffix, result, observed in (
            ("no-package", signal, None),
            ("wrong-version", signal, {"packageDigest": "b" * 64}),
            ("no-action", {**signal, "action": "WAIT"}, package),
            ("assigned", {**signal, "data": {**package, "task": "0002"}}, package),
            ("fake-ok", {**signal, "status": "OK"}, package),
        ):
            with self.case(f"W17-02-sensitivity-{suffix}"):
                with self.assertRaises(AssertionError):
                    assert_package_signal(result, observed)
        with self.case("W17-02-sensitivity-runtime"):
            run_architecture_runtime_fake_ok_control("W17-02-sensitivity-runtime")

    def test_W17_03_sensitivity(self) -> None:
        with self.case("W17-03-a-paired-duration"):
            base = {"eventCount": 1, "totalMs": 0, "testRunRepeats": 0, "seq": 1,
                    "unknownIntervals": [], "metrics": {"tokensIn": None, "tokensOut": None},
                    "durationsMs": dict(execution=0, review=0, test_run=0, user_wait=0, idle=0)}
            def observe(actual, *, overlap):
                assert_stats_matches_independent(actual, None, base,
                                                 variant_id="duration-control", require_overlap=overlap)
            observe(base, overlap=False)
            with self.assertRaisesRegex(AssertionError, "перекрытия"):
                observe(base, overlap=True)
            with self.assertRaisesRegex(AssertionError, "длительность"):
                observe({**base, "durationsMs": {**base["durationsMs"], "execution": 1}}, overlap=False)
        run_stats_fake_ok_on_stand("W17-03-sensitivity-stats-observer")

    def test_W17_fake_ok_without_effect(self) -> None:
        with self.case("W17-x-fake-close-ready"):
            run_close_fake_ok_on_stand("W17-x-fake-close-ready")

        with self.case("W17-x-fake-architecture-runtime"):
            run_architecture_runtime_fake_ok_control("W17-x-fake-architecture-runtime")

        with self.case("W17-x-fake-stats-external"):
            run_stats_fake_ok_on_stand("W17-x-fake-stats-external")

    def test_W17_01(self) -> None:
        with self.case("W17-01-a"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, evidence = drive_strict_two_pass_real_impl(stand, variant_id="W17-01-a")
            snapshot = add_foreign_git_noise(stand, variant_id="W17-01-a")
            base_head = snapshot["head"]
            resp = run_close(
                stand,
                close_payload_for_task(stand, task, evidence),
                task=task,
                request_id="W17-01-a-close",
            )
            assert_cli(stand, resp, variant_id="W17-01-a-close", op="close")
            assert_close_contract_effect(
                stand,
                resp,
                variant_id="W17-01-a",
                task_root=path,
                base_head=base_head,
                foreign_snapshot=snapshot,
                close_key=close_key_from_response_or_journal(stand, resp),
            )

        with self.case("W17-01-b-missing-impl-review-pass"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, evidence = drive_strict_upto_tests_review_pass(stand, variant_id="W17-01-b-impl")
            head = git_head(stand)
            resp = run_close(
                stand,
                close_payload_for_task(stand, task, evidence),
                task=task,
                request_id="W17-01-b-missing-impl",
            )
            assert_close_refusal_preserves_head(
                stand,
                resp,
                variant_id="W17-01-b-missing-impl-review-pass",
                task_root=path,
                head_before=head,
                expect_reason="review_not_complete",
            )

        with self.case("W17-01-b-missing-tests-review-pass"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, evidence, ret = drive_strict_two_pass_then_revoke_tests_review(
                stand, variant_id="W17-01-b-tests"
            )
            self.assertEqual(ret.get("status"), "OK", msg=ret)
            self.assertEqual(ret.get("reason"), "returned", msg=ret)
            adm = (load_epic_state(stand).get("admissions") or {}).get(task) or {}
            self.assertFalse(adm.get("testsReviewPass"), msg=adm)
            head = git_head(stand)
            resp = run_close(
                stand,
                close_payload_for_task(stand, task, evidence),
                task=task,
                request_id="W17-01-b-missing-tests",
            )
            assert_close_refusal_preserves_head(
                stand,
                resp,
                variant_id="W17-01-b-missing-tests-review-pass",
                task_root=path,
                head_before=head,
                expect_reason="review_not_complete",
            )

        with self.case("W17-01-b-open-step"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, evidence = drive_strict_two_pass_with_open_step(
                stand, variant_id="W17-01-b-open"
            )
            head = git_head(stand)
            resp = run_close(
                stand,
                close_payload_for_task(stand, task, evidence),
                task=task,
                request_id="W17-01-b-open-step",
            )
            assert_close_refusal_preserves_head(
                stand,
                resp,
                variant_id="W17-01-b-open-step",
                task_root=path,
                head_before=head,
                expect_reason="step_not_complete",
            )

        with self.case("W17-01-b-bad-revision"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, evidence = drive_strict_two_pass_real_impl(stand, variant_id="W17-01-b-rev")
            head = git_head(stand)
            good_rev = evidence.get("revision") or product_content_revision_digest(stand, path) or ""
            self.assertTrue(good_rev)
            resp = run_close(
                stand,
                close_payload_for_task(stand, task, evidence, revision="0" * 64),
                task=task,
                request_id="W17-01-b-bad-revision",
            )
            assert_close_refusal_preserves_head(
                stand,
                resp,
                variant_id="W17-01-b-bad-revision",
                task_root=path,
                head_before=head,
                expect_reason="revision_mismatch",
            )

        with self.case("W17-01-b-fake-evidence"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, _evidence = drive_strict_two_pass_real_impl(stand, variant_id="W17-01-b-ev")
            head = git_head(stand)
            fake_ev = {"digest": "b" * 64, "resultsPath": ".cursor/nonexistent-results.json"}
            resp = run_close(
                stand,
                close_payload_for_task(stand, task, fake_ev),
                task=task,
                request_id="W17-01-b-fake-evidence",
            )
            assert_close_refusal_preserves_head(
                stand,
                resp,
                variant_id="W17-01-b-fake-evidence",
                task_root=path,
                head_before=head,
                expect_reason="evidence_invalid",
            )

        with self.case("W17-01-c-interrupt-replay-resume"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, evidence = drive_strict_two_pass_real_impl(stand, variant_id="W17-01-c")
            head = git_head(stand)
            payload = close_payload_for_task(stand, task, evidence)
            crash = interrupt_close_after_commit(
                stand,
                payload,
                task=task,
                request_id="W17-01-c-close",
                base_head=head,
                task_root=path,
            )
            assert_interrupt_before_receipt(
                stand, crash, variant_id="W17-01-c-interrupt", task_root=path, base_head=head
            )
            commits_after_interrupt = git_rev_list_count(stand, head)
            self.assertEqual(commits_after_interrupt, 1)
            assert_next_blocked_until_resume(
                stand, variant_id="W17-01-c-next-before-resume", request_id="W17-01-c-next-early"
            )
            resume = stand.resume_queue(request_id="W17-01-c-resume")
            guard_transition_cli(resume, variant_id="W17-01-c-resume", op="resume")
            self.assertEqual(git_rev_list_count(stand, head), 1)
            replay = run_close(
                stand,
                payload,
                task=task,
                request_id="W17-01-c-close",
            )
            assert_response_envelope(replay)
            self.assertEqual(resume["status"], "OK", msg=resume)
            self.assertTrue(replay["data"].get("replay"), msg=replay)
            self.assertEqual(git_rev_list_count(stand, head), 1)
            recovered = crash.get("response") or replay
            if resume.get("status") == "OK":
                recovered = resume if (resume.get("data") or {}).get("closeKey") else recovered
            assert_close_contract_effect(
                stand,
                recovered if recovered.get("schema") else replay,
                variant_id="W17-01-c-after-resume",
                task_root=path,
                base_head=head,
                foreign_snapshot=None,
                close_key=close_key_from_response_or_journal(stand, replay),
            )

        with self.case("W17-01-c-ambiguous-after-interrupt"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, evidence = drive_strict_two_pass_real_impl(stand, variant_id="W17-01-c-amb")
            head = git_head(stand)
            payload = close_payload_for_task(stand, task, evidence)
            crash = interrupt_close_after_commit(
                stand,
                payload,
                task=task,
                request_id="W17-01-c-amb-close",
                base_head=head,
                task_root=path,
            )
            assert_interrupt_before_receipt(
                stand, crash, variant_id="W17-01-c-amb-interrupt", task_root=path, base_head=head
            )
            inject_ambiguous_git_history(stand, variant_id="W17-01-c-amb-git")
            head_after_orphan = git_head(stand)
            recovery = stand.resume_queue(request_id="W17-01-c-amb-resume")
            if recovery.get("status") == "OK" and recovery.get("reason") in {"close_ready", "recovered"}:
                raise AssertionError(
                    "W17-01-c-ambiguous-after-interrupt: восстановление при неоднозначной истории"
                )
            self.assertNotEqual(recovery.get("status"), "OK", msg=recovery)
            self.assertEqual(git_head(stand), head_after_orphan)
            close_again = run_close(
                stand,
                payload,
                task=task,
                request_id="W17-01-c-amb-close-2",
            )
            if close_again.get("status") == "OK" and close_again.get("reason") == "close_ready":
                raise AssertionError(
                    "W17-01-c-ambiguous-after-interrupt: close_ready при неоднозначной истории"
                )
            self.assertNotEqual(close_again.get("status"), "OK", msg=close_again)
            self.assertEqual(git_head(stand), head_after_orphan)

        with self.case("W17-01-d-w04-close-after-cli-chain"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            path, task, evidence = drive_strict_two_pass_real_impl(stand, variant_id="W17-01-d")
            snapshot = add_foreign_git_noise(stand, variant_id="W17-01-d")
            base_head = snapshot["head"]
            close = run_close(
                stand,
                close_payload_for_task(stand, task, evidence),
                task=task,
                request_id="W17-01-d-close",
            )
            assert_cli(stand, close, variant_id="W17-01-d", op="close")
            assert_close_contract_effect(
                stand,
                close,
                variant_id="W17-01-d-w04-close-after-cli-chain",
                task_root=path,
                base_head=base_head,
                foreign_snapshot=snapshot,
                close_key=close_key_from_response_or_journal(stand, close),
            )

    def test_W17_02(self) -> None:
        # Независимый отказ до close. Это проверка доступности команды и
        # запрета преждевременного допуска, а не положительный сценарий.
        with self.case("W17-02-a-command-before-close"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids = materialize_architecture_task_files(stand)
            _, _, payload = architecture_payload_for_module_m(
                stand, ids, verdict="APPROVED", rel=".cursor/w17-arch-premature.json"
            )
            before = journal_bytes_snapshot(stand)
            resp = run_architecture_cli(stand, payload, request_id="W17-02-before-close")
            self.assertEqual(before, journal_bytes_snapshot(stand))
            self.assertIsNone(journal_architecture_decision(stand))
            assert_architecture_op_contract(resp, variant_id="W17-02-a-command-before-close")
            assert_cli(stand, resp, variant_id="W17-02-a-command-before-close", op="architecture")
            self.assertEqual((resp["status"], resp["reason"]), ("BLOCKED", "module_not_complete"))

        with self.case("W17-02-a-arch-required"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed = prepare_architecture_module_stand(stand, variant_id="W17-02-a-close-m")
            nxt = require_package_after_closed_m(
                stand,
                variant_id="W17-02-a-arch-required",
                request_id="W17-02-a-next",
                dependent_task=ids["dependent"],
            )
            assert_architecture_gate_after_module_m(
                stand,
                nxt,
                variant_id="W17-02-a-arch-required",
                dependent_task=ids["dependent"],
                independent_task=ids["independent"],
            )

        with self.case("W17-02-a-blocked"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-a-blocked-m")
            _parts, _decision, payload = architecture_payload_for_module_m(
                stand, ids, verdict="BLOCKED", rel=".cursor/w17-arch-blocked.json"
            )
            resp = run_architecture_cli(stand, payload, request_id="W17-02-a-blocked-arch")
            assert_architecture_op_contract(resp, variant_id="W17-02-a-blocked-arch")
            self.assertEqual(resp["status"], "OK", msg=resp)
            nxt = stand.next(request_id="W17-02-a-blocked-next", extra_payload=default_next_payload())
            assert_next_never_opens_dependent_before_gate(
                nxt, variant_id="W17-02-a-blocked", dependent_task=ids["dependent"]
            )
            self.assertNotEqual((nxt.get("data") or {}).get("task"), ids["dependent"], msg=nxt)

        with self.case("W17-02-a-changes-required"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-a-cr-m")
            _parts, _decision, payload = architecture_payload_for_module_m(
                stand, ids, verdict="CHANGES_REQUIRED", rel=".cursor/w17-arch-cr.json"
            )
            resp = run_architecture_cli(stand, payload, request_id="W17-02-a-cr-arch")
            assert_architecture_op_contract(resp, variant_id="W17-02-a-cr-arch")
            self.assertEqual(resp["status"], "OK", msg=resp)
            nxt = stand.next(request_id="W17-02-a-cr-next", extra_payload=default_next_payload())
            assert_next_never_opens_dependent_before_gate(
                nxt, variant_id="W17-02-a-changes-required", dependent_task=ids["dependent"]
            )

        with self.case("W17-02-a-reserve-isolation"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed = prepare_architecture_module_stand(stand, variant_id="W17-02-a-res-m")
            first = require_package_after_closed_m(
                stand,
                variant_id="W17-02-a-reserve-first",
                request_id="W17-02-a-res-next-1",
                dependent_task=ids["dependent"],
            )
            assert_architecture_gate_after_module_m(
                stand,
                first,
                variant_id="W17-02-a-reserve-first",
                dependent_task=ids["dependent"],
                independent_task=ids["independent"],
            )
            second = stand.next(request_id="W17-02-a-res-next-2", extra_payload=default_next_payload())
            self.assertEqual((second["status"], second["data"].get("task")), ("OK", ids["independent"]))
            third = stand.next(request_id="W17-02-a-res-next-3", extra_payload=default_next_payload())
            self.assertEqual(third["status"], "WAIT", msg=third)
            assert_next_never_opens_dependent_before_gate(
                second, variant_id="W17-02-a-reserve-isolation", dependent_task=ids["dependent"]
            )

        with self.case("W17-02-b-senior-approved"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-b-m")
            parts, _decision, payload = architecture_payload_for_module_m(
                stand, ids, verdict="APPROVED", rel=".cursor/w17-arch-decision.json"
            )
            self.assertTrue(parts.get("contractDigest"))
            self.assertTrue(parts.get("implementationRevision"))
            resp = run_architecture_cli(stand, payload, request_id="W17-02-b-arch")
            assert_architecture_op_contract(resp, variant_id="W17-02-b-senior-approved")
            self.assertEqual(resp.get("status"), "OK", msg=resp)
            approved_journal = journal_bytes_snapshot(stand)
            replay = run_architecture_cli(stand, payload, request_id="W17-02-b-arch")
            self.assertEqual(approved_journal, journal_bytes_snapshot(stand))
            assert_architecture_op_contract(replay, variant_id="W17-02-b-replay")
            self.assertTrue(replay.get("data", {}).get("replay") or replay.get("reason") == "replay")
            opened = stand.next(request_id="W17-02-b-next-a", extra_payload=default_next_payload())
            self.assertEqual(opened.get("status"), "OK", msg=opened)
            self.assertEqual((opened.get("data") or {}).get("task"), ids["dependent"], msg=opened)
            repeated = stand.next(request_id="W17-02-b-next-repeat", extra_payload=default_next_payload())
            self.assertEqual(repeated["status"], "WAIT", msg=repeated)
            recorded = journal_architecture_decision(stand)
            self.assertIsNotNone(recorded, msg="решение architecture отсутствует в журнале")
            restarted = restart_architecture_stand(stand, request_id="W17-02-b-resume")
            self.assertEqual(restarted["resume"]["status"], "OK", msg=restarted)
            self.assertIsNotNone(
                restarted.get("decision"),
                msg="после рестарта стенда решение architecture отсутствует в журнале",
            )
            self.assertEqual(
                json.dumps(restarted.get("decision"), sort_keys=True, ensure_ascii=False),
                json.dumps(recorded, sort_keys=True, ensure_ascii=False),
            )

        with self.case("W17-02-b-deny-role"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-b-deny-m")
            _, _, payload = architecture_payload_for_module_m(
                stand, ids, verdict="APPROVED", rel=".cursor/w17-arch-valid.json"
            )
            before = journal_bytes_snapshot(stand)
            resp = run_architecture_cli(stand, payload, actor="orchestrator", request_id="W17-02-b-deny-role")
            self.assertEqual(before, journal_bytes_snapshot(stand))
            assert_architecture_op_contract(resp, variant_id="W17-02-b-deny-role-cli")
            self.assertEqual(resp.get("status"), "DENIED", msg=resp)
            self.assertEqual(resp.get("reason"), "actor_not_senior")
            nxt = stand.next(request_id="W17-02-b-deny-next", extra_payload=default_next_payload())
            assert_next_never_opens_dependent_before_gate(
                nxt, variant_id="W17-02-b-deny-next", dependent_task=ids["dependent"]
            )

        with self.case("W17-02-b-changed-decision"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-b-chg-m")
            _parts, decision, payload = architecture_payload_for_module_m(
                stand, ids, verdict="APPROVED", rel=".cursor/w17-arch-changed.json"
            )
            document = json.loads(stand.read_text(decision))
            document["packageDigest"] = "0" * 64
            stand.write_text(decision, json.dumps(document))
            before = journal_bytes_snapshot(stand)
            resp = run_architecture_cli(stand, payload, request_id="W17-02-b-changed")
            assert_architecture_op_contract(resp, variant_id="W17-02-b-changed-decision")
            self.assertEqual((resp["status"], resp["reason"]), ("DENIED", "package_digest_mismatch"))
            self.assertEqual(before, journal_bytes_snapshot(stand))

        with self.case("W17-02-b-stale-revision"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-b-stale-m")
            parts, _decision, payload = architecture_payload_for_module_m(
                stand,
                ids,
                verdict="APPROVED",
                rel=".cursor/w17-arch-stale.json",
                revision="0" * 64,
            )
            before = journal_bytes_snapshot(stand)
            resp = run_architecture_cli(stand, payload, request_id="W17-02-b-stale")
            assert_architecture_op_contract(resp, variant_id="W17-02-b-stale-revision")
            self.assertEqual((resp["status"], resp["reason"]), ("DENIED", "revision_mismatch"))
            self.assertEqual(before, journal_bytes_snapshot(stand))
            self.assertNotEqual(parts["revision"], "0" * 64)

        with self.case("W17-02-c-revoke-contract"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-c-contract-m")
            _parts, _decision, payload = architecture_payload_for_module_m(
                stand, ids, verdict="APPROVED", rel=".cursor/w17-arch-c-contract.json"
            )
            approved = run_architecture_cli(stand, payload, request_id="W17-02-c-contract-arch")
            assert_architecture_op_contract(approved, variant_id="W17-02-c-contract-arch")
            self.assertEqual(approved.get("status"), "OK", msg=approved)
            m_root = module_m_task_root(ids)
            stand.write_text(m_root, stand.read_text(m_root) + "\n# contract changed\n")
            nxt = stand.next(request_id="W17-02-c-contract-next", extra_payload=default_next_payload())
            self.assertEqual(nxt["action"], "ARCHITECTURE_REQUIRED", msg=nxt)
            assert_next_never_opens_dependent_before_gate(
                nxt, variant_id="W17-02-c-revoke-contract", dependent_task=ids["dependent"]
            )

        with self.case("W17-02-c-revoke-input"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-c-input-m")
            _parts, _decision, payload = architecture_payload_for_module_m(
                stand, ids, verdict="APPROVED", rel=".cursor/w17-arch-c-input.json"
            )
            approved = run_architecture_cli(stand, payload, request_id="W17-02-c-input-arch")
            assert_architecture_op_contract(approved, variant_id="W17-02-c-input-arch")
            self.assertEqual(approved.get("status"), "OK", msg=approved)
            inp = module_m_task_root(ids).replace(module_m_task_root(ids).split("/")[-1], "0100-tests.md")
            stand.write_text(inp, stand.read_text(inp) + "\n# public input changed\n")
            nxt = stand.next(request_id="W17-02-c-input-next", extra_payload=default_next_payload())
            self.assertEqual(nxt["action"], "ARCHITECTURE_REQUIRED", msg=nxt)
            assert_next_never_opens_dependent_before_gate(
                nxt, variant_id="W17-02-c-revoke-input", dependent_task=ids["dependent"]
            )

        with self.case("W17-02-c-revoke-impl"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-c-impl-m")
            _parts, _decision, payload = architecture_payload_for_module_m(
                stand, ids, verdict="APPROVED", rel=".cursor/w17-arch-c-impl.json"
            )
            approved = run_architecture_cli(stand, payload, request_id="W17-02-c-impl-arch")
            assert_architecture_op_contract(approved, variant_id="W17-02-c-impl-arch")
            self.assertEqual(approved.get("status"), "OK", msg=approved)
            impl = module_m_task_root(ids).replace(module_m_task_root(ids).split("/")[-1], "0200-core.md")
            stand.write_text(impl, stand.read_text(impl) + "\n# implementation changed\n")
            nxt = stand.next(request_id="W17-02-c-impl-next", extra_payload=default_next_payload())
            self.assertEqual(nxt["action"], "ARCHITECTURE_REQUIRED", msg=nxt)
            assert_next_never_opens_dependent_before_gate(
                nxt, variant_id="W17-02-c-revoke-impl", dependent_task=ids["dependent"]
            )

        with self.case("W17-02-c-edit-b-keeps-admission"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed, _pkg = prepare_closed_module_and_package(stand, variant_id="W17-02-c-b-m")
            _parts, _decision, payload = architecture_payload_for_module_m(
                stand, ids, verdict="APPROVED", rel=".cursor/w17-arch-c-b.json"
            )
            approved = run_architecture_cli(stand, payload, request_id="W17-02-c-b-arch")
            assert_architecture_op_contract(approved, variant_id="W17-02-c-b-arch")
            self.assertEqual(approved.get("status"), "OK", msg=approved)
            b_root = ids["bRoot"]
            stand.write_text(b_root, stand.read_text(b_root) + "\n# independent edit\n")
            nxt = stand.next(request_id="W17-02-c-b-next", extra_payload=default_next_payload())
            self.assertEqual(nxt.get("status"), "OK", msg=nxt)
            self.assertEqual((nxt.get("data") or {}).get("task"), ids["dependent"], msg=nxt)

        with self.case("W17-02-x-runtime-only"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            ids, _closed = prepare_architecture_module_stand(stand, variant_id="W17-02-x-m")
            write_fake_architecture_runtime(stand, approved=True)
            self.assertTrue((stand.root / ARCH_STATE_REL).is_file())
            resp = stand.next(request_id="W17-02-x-next", extra_payload=default_next_payload())
            assert_runtime_does_not_open_dependent(
                stand,
                resp,
                variant_id="W17-02-x-runtime-only",
                dependent_task=ids["dependent"],
                independent_task=ids["independent"],
            )
            self.assertIsNone(journal_architecture_decision(stand))

    def test_W17_03(self) -> None:
        with self.case("W17-03-a-json-markdown-seq"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_strict_two_pass_real_impl(stand, variant_id="W17-03-a-prep")
            stand.run_op(
                "next",
                default_next_payload(),
                request_id="W17-03-a-prep-rn-i",
                expected_seq=queue_seq(stand),
            )
            stand.run_op(
                "block",
                {"reason": "owner-wait", "affected": ["9001"], "evidence": {"code": "wait"}},
                request_id="W17-03-a-wait",
                expected_seq=queue_seq(stand),
            )
            append_overlap_intervals_to_stand_journal(stand)
            assert_journal_chain_valid(stand, variant_id="W17-03-a-chain")
            scope = {"level": "epic", "epic": "9001"}
            seq = journal_max_seq(stand)
            expected = stats_reference_from_stand_journal(
                stand, scope=scope, seq=seq, variant_id="W17-03-a-ref"
            )
            self.assertGreater(expected.get("eventCount") or 0, 6)
            self.assertEqual((expected.get("durationsMs") or {}).get("execution"), 300000)
            self.assertEqual((expected.get("durationsMs") or {}).get("test_run"), 180000)
            self.assertEqual((expected.get("durationsMs") or {}).get("user_wait"), 240000)
            self.assertTrue(expected.get("unknownIntervals"))
            self.assertIsNone((expected.get("metrics") or {}).get("tokensIn"))
            self.assertIsNone((expected.get("metrics") or {}).get("tokensOut"))
            j_before = journal_bytes_snapshot(stand)
            wt_before = worktree_bytes_snapshot(stand, [".cursor/workflow.json"])
            resp_json = run_stats_contract_cli(
                stand,
                {"scope": scope, "format": "json", "seq": seq},
                request_id="W17-03-a-json",
            )
            resp_md = run_stats_contract_cli(
                stand,
                {"scope": scope, "format": "markdown", "seq": seq},
                request_id="W17-03-a-md",
            )
            j_after = journal_bytes_snapshot(stand)
            wt_after = worktree_bytes_snapshot(stand, [".cursor/workflow.json"])
            self.assertEqual(j_before, j_after)
            self.assertEqual(wt_before, wt_after)
            assert_stats_journal_read_required(resp_json, variant_id="W17-03-a-json")
            if resp_json.get("status") != "OK":
                raise AssertionError(
                    f"W17-03-a: RED — stats не читает журнал эпика (ожидался OK): {resp_json!r}"
                )
            summary = resp_json.get("data", {}).get("summary") or {}
            md = resp_md.get("data", {}).get("markdown")
            assert_stats_journal_read_required(resp_md, variant_id="W17-03-a-md")
            self.assertEqual(resp_md.get("status"), "OK", msg=resp_md)
            self.assertEqual(resp_json.get("seq"), resp_md.get("seq"))
            assert_stats_matches_independent(summary, md, expected, variant_id="W17-03-a-json",
                                             require_overlap=True)

        with self.case("W17-03-a-dedupe-requestId"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_strict_two_pass_real_impl(stand, variant_id="W17-03-a-dedupe")
            scope = {"level": "epic", "epic": "9001"}
            replay_event = last_journal_event_of_kind(stand, "next")
            replay_id = str(replay_event.get("requestId"))
            self.assertTrue(replay_id)
            self.assertEqual(replay_id, last_journal_event_of_kind(stand, "next").get("requestId"))
            seq = journal_max_seq(stand)
            before = stats_reference_from_stand_journal(
                stand, scope=scope, seq=seq, variant_id="W17-03-a-dedupe-before"
            )
            replay = stand.run_op(
                "next",
                default_next_payload(),
                request_id=replay_id,
                expected_seq=queue_seq(stand),
            )
            self.assertTrue(
                replay.get("data", {}).get("replay") or replay.get("reason") == "replay",
                msg=replay,
            )
            self.assertEqual(replay_id, str(replay_event.get("requestId")))
            after = stats_reference_from_stand_journal(
                stand, scope=scope, seq=journal_max_seq(stand), variant_id="W17-03-a-dedupe-ref"
            )
            self.assertEqual(after.get("eventCount"), before.get("eventCount"))
            self.assertEqual(after.get("durationsMs"), before.get("durationsMs"))
            self.assertEqual(after.get("totalMs"), before.get("totalMs"))
            self.assertLessEqual(after.get("totalMs") or 0, before.get("totalMs") or 0)
            resp = run_stats_contract_cli(
                stand,
                {"scope": scope, "format": "json", "seq": journal_max_seq(stand)},
                request_id="W17-03-a-dedupe-cli",
            )
            assert_stats_journal_read_required(resp, variant_id="W17-03-a-dedupe")
            if resp.get("status") != "OK":
                raise AssertionError(f"W17-03-a-dedupe: RED — stats не читает журнал: {resp!r}")
            summary = resp.get("data", {}).get("summary") or {}
            assert_stats_matches_independent(summary, None, after, variant_id="W17-03-a-dedupe",
                                             require_overlap=False)
            self.assertEqual(summary.get("eventCount"), after.get("eventCount"))
            self.assertLessEqual(summary.get("eventCount"), (before.get("eventCount") or 0) + 1)

        with self.case("W17-03-b-external-eventsPath"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            external = stand.root / ".cursor/tmp/w17-external-events.json"
            external.parent.mkdir(parents=True, exist_ok=True)
            external.write_text(json.dumps({"events": journal_w11_01_a()}) + "\n", encoding="utf-8")
            rel = external.relative_to(stand.root).as_posix()
            j_before = journal_bytes_snapshot(stand)
            resp = run_stats_contract_cli(
                stand,
                {"scope": {"level": "epic"}, "format": "json", "eventsPath": rel},
                request_id="W17-03-b-external",
            )
            j_after = journal_bytes_snapshot(stand)
            assert_stats_rejects_untrusted_source(
                resp,
                variant_id="W17-03-b-external-eventsPath",
                journal_bytes_before=j_before,
                journal_bytes_after=j_after,
            )

        with self.case("W17-03-b-bad-seq"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_strict_two_pass_real_impl(stand, variant_id="W17-03-b-seq")
            resp = run_stats_contract_cli(
                stand,
                {"scope": {"level": "epic", "epic": "9001"}, "format": "json", "seq": -1},
                request_id="W17-03-b-bad-seq",
            )
            assert_stats_journal_read_required(resp, variant_id="W17-03-b-bad-seq")
            self.assertNotEqual(resp.get("status"), "OK")
            self.assertEqual(resp.get("reason"), "stats_seq", msg=resp)

        with self.case("W17-03-b-wrong-epic"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_strict_two_pass_real_impl(stand, variant_id="W17-03-b-epic")
            before = journal_bytes_snapshot(stand)
            resp = run_stats_contract_cli(
                stand,
                {"scope": {"level": "epic", "epic": "9999"}, "format": "json"},
                request_id="W17-03-b-wrong-epic",
            )
            assert_stats_journal_read_required(resp, variant_id="W17-03-b-wrong-epic")
            assert_stats_rejects_untrusted_source(
                resp,
                variant_id="W17-03-b-wrong-epic",
                journal_bytes_before=before,
                journal_bytes_after=journal_bytes_snapshot(stand),
            )
            self.assertIn(resp.get("reason"), {"stats_scope", "stats_epic", "epic_not_found"}, msg=resp)

        with self.case("W17-03-a-idempotent-read"):
            stand = W16Stand()
            self.addCleanup(stand.close)
            drive_strict_two_pass_real_impl(stand, variant_id="W17-03-a-idem")
            scope = {"level": "epic", "epic": "9001"}
            seq = queue_seq(stand)
            payload = {"scope": scope, "format": "json", "seq": seq}
            first = run_stats_contract_cli(stand, payload, request_id="W17-03-a-idem-1")
            second = run_stats_contract_cli(stand, payload, request_id="W17-03-a-idem-2")
            assert_stats_journal_read_required(first, variant_id="W17-03-a-idem-1")
            self.assertEqual(first["status"], "OK", msg=first)
            self.assertTrue(first["data"].get("summaryDigest"))
            self.assertEqual(first.get("status"), second.get("status"))
            self.assertEqual(first.get("reason"), second.get("reason"))
            if first.get("status") == "OK":
                self.assertEqual(
                    first.get("data", {}).get("summaryDigest"),
                    second.get("data", {}).get("summaryDigest"),
                )


if __name__ == "__main__":
    unittest.main()
