"""TESTS WF-04: режимы STRICT/STANDARD/LIGHT (этап RED)."""

from __future__ import annotations

import hashlib
import json
import unittest

import w01_support  # noqa: F401 — вход preview/manifest
import w03_support  # noqa: F401 — общие помощники журнала
import w13_support  # noqa: F401 — вход preview/manifest

from w01_support import DEFAULT_CAPABILITIES, assert_response_envelope
from w02_support import parse_yaml_front_matter
from w03_support import count_journal_events, queue_seq, require_product_content_digest
from w04_support import (
    assert_w04_content_revision_changed,
    assert_w04_content_revision_stable,
    ADMISSION_REL,
    STAND_EPIC_DIR,
    STAND_LIGHT_ROOT,
    STAND_STEP_CORE,
    STAND_STEP_TESTS,
    STAND_TASK_ROOT,
    W04Stand,
    assert_budget_preserved,
    assert_close_blocked,
    assert_gate_blocked,
    assert_transition_assignment,
    full_cli_review_summary,
    guard_transition_cli,
    load_fixture,
    run_assignment_shape_paired_control,
    run_close_intent_paired_control,
    run_transition_gate_paired_control,
)


def _std_task_root(stand: W04Stand) -> str:
    return f"{STAND_EPIC_DIR}/0003-task-_-standard-stand/0000-standard-stand.md"


def cli_review_pass(stand: W04Stand, *, task: str, phase: str, variant_id: str) -> None:
    pkg = stand.load_state().get("activePackage") or {}
    if pkg.get("role") != "reviewer":
        reserved = stand.next(request_id=f"{variant_id}-rn")
        pkg = reserved.get("data") or stand.load_state().get("activePackage") or {}
    if pkg.get("role") != "reviewer":
        raise AssertionError(f"{variant_id}: нет назначения reviewer для CLI PASS: {pkg!r}")
    registered = stand.run_op(
        "register",
        {
            "agentId": f"rev-{variant_id}",
            "chatId": pkg.get("chatId") or "G-rev",
            "modelId": pkg.get("modelId") or "grok",
            "role": "reviewer",
        },
        actor="orchestrator",
        task=task,
        request_id=f"{variant_id}-reg",
        expected_seq=queue_seq(stand),
    )
    if registered.get("status") != "OK":
        raise AssertionError(f"{variant_id}: register ревьюера не подтвердил вызов: {registered!r}")
    summary_rel = f"{STAND_EPIC_DIR}/media/0000/tests/reviews/{variant_id}-pass.json"
    raw = json.dumps(full_cli_review_summary(task=task, phase=phase, package=pkg), sort_keys=True) + "\n"
    stand.write_text(summary_rel, raw)
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    reviewed = stand.run_op(
        "review",
        {"reportPath": summary_rel, "digest": digest},
        actor="orchestrator",
        task=task,
        request_id=f"{variant_id}-review",
        expected_seq=queue_seq(stand),
    )
    if reviewed.get("reason") == "unknown_command":
        raise AssertionError(f"{variant_id}: review CLI недоступен: {reviewed!r}")
    if reviewed.get("status") != "OK":
        raise AssertionError(f"{variant_id}: review не записал PASS: {reviewed!r}")
    adm = (stand.load_state().get("admissions") or {}).get(task) or {}
    key = "testsReviewPass" if phase == "TESTS" else "combinedReviewPass" if phase == "COMBINED" else "implementationReviewPass"
    if not adm.get(key):
        raise AssertionError(f"{variant_id}: PASS не записан в admissions: {adm!r}")


class WorkflowW04Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W04_01_sensitivity(self) -> None:
        run_transition_gate_paired_control("W04-01-sensitivity-gate")
        run_assignment_shape_paired_control("W04-01-sensitivity-assignment")
        run_close_intent_paired_control("W04-01-sensitivity-close")

    def test_W04_02_sensitivity(self) -> None:
        run_transition_gate_paired_control("W04-02-sensitivity-gate")
        run_assignment_shape_paired_control("W04-02-sensitivity-assignment")

    def test_W04_03_sensitivity(self) -> None:
        run_close_intent_paired_control("W04-03-sensitivity-close")
        run_transition_gate_paired_control("W04-03-sensitivity-gate")

    def test_W04_01(self) -> None:
        with self.case("W04-01-a"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            events_before = count_journal_events(stand)
            resp = stand.next(request_id="w04-01-a")
            assert_gate_blocked(
                resp,
                variant_id="W04-01-a",
                stand=stand,
                expect_reason="tests_not_ready",
                expect_action="EXECUTE_TESTS",
                events_before=events_before,
            )

        with self.case("W04-01-b"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            stand.seed_tests_pass("0001", review=True)
            # Переутверждение TESTS 0017: флаг как после реального lifecycle (lifecycle.py).
            stand.seed_admissions("0001", {"requireManifestBeforeImpl": True})
            events_before = count_journal_events(stand)
            resp = stand.next(request_id="w04-01-b")
            assert_gate_blocked(
                resp,
                variant_id="W04-01-b",
                stand=stand,
                expect_reason="manifest_not_checked",
                expect_action="SAVE_MANIFEST",
                events_before=events_before,
            )

        with self.case("W04-01-c"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            stand.seed_tests_pass("0001", review=False)
            stand.seed_manifest_checked("0001")
            before = stand.next(request_id="w04-01-c-before-review")
            if before.get("status") == "OK" and (before.get("data") or {}).get("phase") == "IMPLEMENTATION":
                raise AssertionError(
                    "W04-01-c: IMPLEMENTATION выдан без публичного review PASS"
                )
            cli_review_pass(stand, task="0001", phase="TESTS", variant_id="W04-01-c")
            resp = stand.next(request_id="w04-01-c")
            assert_transition_assignment(
                resp,
                variant_id="W04-01-c",
                stand=stand,
                expect_action="EXECUTE",
                expect_phase="IMPLEMENTATION",
                expect_step="0200",
                expect_role="executor",
            )
        with self.case("W04-01-d"):
            spec = load_fixture("transition-forbidden-edges.json")
            for entry in spec["forbidden"]:
                variant = entry["id"]
                with self.subTest(variant_id=variant):
                    stand = W04Stand()
                    self.addCleanup(stand.close)
                    stand.materialize_three_mode_tasks()
                    stand.seed_journal_task_start("0001")
                    stand.seed_tests_pass("0001")
                    stand.seed_manifest_checked("0001")
                    stand.seed_review_pass("0001", phase="TESTS")
                    events_before = count_journal_events(stand)
                    op = entry["op"]
                    actor = entry["actor"]
                    if op == "next":
                        payload = {
                            "launch": "L1",
                            "configPath": ".cursor/workflow.json",
                            "capabilities": DEFAULT_CAPABILITIES,
                        }
                        resp = stand.run_op(
                            op,
                            payload,
                            actor=actor,
                            request_id=f"{variant}-req",
                            expected_seq=queue_seq(stand),
                        )
                    elif op == "approve":
                        resp = stand.run_op(
                            op,
                            {
                                "path": STAND_TASK_ROOT,
                                "revision": entry.get("revision", "stand-admission-v1"),
                                "decisionPath": ADMISSION_REL,
                            },
                            actor=actor,
                            task="0001",
                            request_id=f"{variant}-req",
                            expected_seq=queue_seq(stand),
                        )
                    else:
                        payload = {"step": "0200", "path": STAND_STEP_CORE}
                        if "revision" in entry:
                            payload["revision"] = entry["revision"]
                        resp = stand.run_op(
                            op,
                            payload,
                            actor=actor,
                            task="0001",
                            step="0200",
                            request_id=f"{variant}-req",
                            expected_seq=queue_seq(stand),
                        )
                    if resp.get("reason") == "unknown_command":
                        guard_transition_cli(resp, variant_id=variant, op=op)
                    else:
                        self.assertEqual(resp.get("status"), entry["expectStatus"], msg=f"{variant}: {resp!r}")
                        self.assertEqual(count_journal_events(stand), events_before)

        with self.case("W04-01-e"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            stand.seed_tests_pass("0001", review=False)
            stand.seed_manifest_checked("0001")
            cli_review_pass(stand, task="0001", phase="TESTS", variant_id="W04-01-e")
            before = stand.load_state()
            first = stand.next(request_id="w04-01-e-first")
            assert_transition_assignment(
                first,
                variant_id="W04-01-e-first",
                stand=stand,
                expect_action="EXECUTE",
                expect_phase="IMPLEMENTATION",
                expect_step="0200",
            )
            fixture_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/workflow-base.json"
            cfg = json.loads(stand.read_text(fixture_rel))
            cfg["timeouts"]["list"] = 61
            stand.write_text(fixture_rel, json.dumps(cfg, indent=2, sort_keys=True) + "\n")
            blocked = stand.next(request_id="w04-01-e-return", expected_seq=queue_seq(stand))
            assert_gate_blocked(
                blocked,
                variant_id="W04-01-e",
                stand=stand,
                expect_reason="tests_inputs_changed",
                expect_action="EXECUTE_TESTS",
            )
            assert_budget_preserved(stand, variant_id="W04-01-e", before=before)

        with self.case("W04-01-x-step-pass"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            before_text = stand.read_text(STAND_TASK_ROOT)
            before_digest = require_product_content_digest(
                stand, STAND_TASK_ROOT, variant_id="W04-01-x-before"
            )
            stand.write_text(
                STAND_TASK_ROOT,
                stand.read_text(STAND_TASK_ROOT)
                .replace(
                    "- [ ] [0100. TESTS](./0100-tests.md)",
                    "- [x] [0100. TESTS](./0100-tests.md)",
                )
                .replace("updated: 2026-12-24", "updated: 2026-12-25"),
            )
            stand.seed_tests_pass("0001", review=False)
            stand.seed_manifest_checked("0001")
            cli_review_pass(stand, task="0001", phase="TESTS", variant_id="W04-01-x-step")
            resp = stand.next(request_id="w04-01-x-next")
            assert_transition_assignment(
                resp,
                variant_id="W04-01-x",
                stand=stand,
                expect_action="EXECUTE",
                expect_phase="IMPLEMENTATION",
                expect_step="0200",
            )
            assert_w04_content_revision_stable(
                stand,
                variant_id="W04-01-x",
                before_text=before_text,
                before_digest=before_digest,
            )

        with self.case("W04-01-x-verification-changed"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            stand.seed_tests_pass("0001", review=False)
            stand.seed_manifest_checked("0001")
            cli_review_pass(stand, task="0001", phase="TESTS", variant_id="W04-01-x-ver")
            before_digest = require_product_content_digest(
                stand, STAND_TASK_ROOT, variant_id="W04-01-x-v-before"
            )
            stand.write_text(
                STAND_STEP_TESTS,
                stand.read_text(STAND_STEP_TESTS).replace("# Step 0100", "# Step 0100 CHECK"),
            )
            resp = stand.next(request_id="w04-01-x-retest")
            assert_gate_blocked(
                resp,
                variant_id="W04-01-x-verification-changed",
                stand=stand,
                expect_reason="tests_inputs_changed",
                expect_action="EXECUTE_TESTS",
            )
            assert_w04_content_revision_changed(
                stand, variant_id="W04-01-x-v", before_digest=before_digest
            )

    def test_W04_02(self) -> None:
        with self.case("W04-02-a"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_standard_planned()
            resp = stand.next(request_id="w04-02-a")
            assert_gate_blocked(
                resp,
                variant_id="W04-02-a",
                stand=stand,
                expect_reason="tests_snapshot_missing",
                expect_action="EXECUTE_TESTS",
            )

        with self.case("W04-02-b"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_standard_planned()
            stand.seed_admissions(
                "0003",
                {"testsSnapshot": True, "testsSnapshotPath": "media/0000/tests/snap-a.json"},
            )
            stand.seed_local_green("0003", "0200")
            close_resp = stand.close_intent(task="0003", request_id="w04-02-b-close")
            if close_resp.get("reason") == "unknown_command":
                guard_transition_cli(close_resp, variant_id="W04-02-b", op="close")
            else:
                assert_close_blocked(
                    close_resp,
                    variant_id="W04-02-b",
                    stand=stand,
                    expect_reason="final_green_missing",
                )
            nxt = stand.next(request_id="w04-02-b")
            assert_gate_blocked(
                nxt,
                variant_id="W04-02-b",
                stand=stand,
                expect_reason="final_green_missing",
                expect_action="REVIEW_COMBINED",
            )

        with self.case("W04-02-c"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_standard_planned()
            stand.seed_admissions("0003", {"testsSnapshot": True})
            stand.seed_final_green("0003")
            stand.seed_review_pending("0003")
            status_before = parse_yaml_front_matter(stand.read_text(_std_task_root(stand))).get("status")
            resp = stand.next(request_id="w04-02-c")
            assert_gate_blocked(
                resp,
                variant_id="W04-02-c",
                stand=stand,
                expect_reason="review_pending",
                expect_action="REVIEW_COMBINED",
            )
            self.assertEqual(status_before, "planned")

        with self.case("W04-02-x"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_standard_planned()
            snap_dir = f"{STAND_EPIC_DIR}/0003-task-_-standard-stand/media/0000/tests"
            stand.write_text(f"{snap_dir}/snap-0200.json", "snapshot-step-0200-red\n")
            stand.write_text(f"{snap_dir}/snap-0300.json", "snapshot-step-0300-red\n")
            stand.seed_admissions(
                "0003",
                {
                    "testsSnapshot_0200": "media/0000/tests/snap-0200.json",
                    "testsSnapshot_0300": "media/0000/tests/snap-0300.json",
                    "testsSnapshot": True,
                },
            )
            stand.seed_local_green("0003", "0200")
            stand.seed_final_green("0003")
            cli_review_pass(stand, task="0003", phase="COMBINED", variant_id="W04-02-x")
            stand.seed_admissions("0003", {"finalGreen": False, "returnedStep": "0300"})
            resp = stand.next(request_id="w04-02-x")
            assert_gate_blocked(
                resp,
                variant_id="W04-02-x",
                stand=stand,
                expect_reason="step_evidence_stale",
                expect_action="EXECUTE_TESTS",
            )
            wrong = stand.next(
                request_id="w04-02-x-wrong-snap",
                extra_payload={"testsSnapshotPath": "media/0000/tests/snap-0200.json"},
            )
            assert_gate_blocked(
                wrong,
                variant_id="W04-02-x-wrong-snap",
                stand=stand,
                expect_reason="review_snapshot_mismatch",
                expect_action="REVIEW_COMBINED",
            )

    def test_W04_03(self) -> None:
        with self.case("W04-03-a"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            stand.write_text(STAND_LIGHT_ROOT, stand.read_text(STAND_LIGHT_ROOT).replace("planned", "in-progress"))
            stand.seed_journal_task_start("0002", request_id="w04-light-start")
            resp = stand.close_intent(task="0002", request_id="w04-03-a")
            if resp.get("reason") == "unknown_command":
                guard_transition_cli(resp, variant_id="W04-03-a", op="close")
            else:
                assert_close_blocked(resp, variant_id="W04-03-a", stand=stand, expect_reason="missing_evidence")

        with self.case("W04-03-b"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            stand.write_text(STAND_LIGHT_ROOT, stand.read_text(STAND_LIGHT_ROOT).replace("planned", "in-progress"))
            stand.seed_journal_task_start("0002", request_id="w04-light-start")
            from w03_support import journal_event_names

            names_before = journal_event_names(stand)
            stand.seed_blocked("0002", reason="external", resumeWhen="external_done")
            blocked = stand.next(request_id="w04-03-b-wait")
            assert_gate_blocked(
                blocked,
                variant_id="W04-03-b-blocked",
                stand=stand,
                expect_reason="blocked",
                expect_action="WAIT",
            )
            stand.seed_admissions("0002", {"externalDone": True})
            resumed = stand.resume(request_id="w04-03-b-resume")
            guard_transition_cli(resumed, variant_id="W04-03-b-resume", op="resume")
            assert_response_envelope(resumed)
            if resumed.get("status") != "OK":
                raise AssertionError(f"W04-03-b: resume ожидал OK: {resumed!r}")
            self.assertEqual(journal_event_names(stand), names_before)

        with self.case("W04-03-c"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            stand.write_text(STAND_LIGHT_ROOT, stand.read_text(STAND_LIGHT_ROOT).replace("planned", "in-progress"))
            stand.seed_journal_task_start("0002", request_id="w04-light-start")
            first = stand.new_launch(request_id="w04-03-c-launch")
            guard_transition_cli(first, variant_id="W04-03-c", op="new-launch")
            if first.get("status") == "OK":
                data = first.get("data") or {}
                self.assertNotEqual(data.get("launch"), "L1")
                self.assertTrue(data.get("ownerDecisionPropagated"))

        with self.case("W04-03-x-manual-ok"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            stand.write_text(STAND_LIGHT_ROOT, stand.read_text(STAND_LIGHT_ROOT).replace("planned", "in-progress"))
            stand.seed_journal_task_start("0002", request_id="w04-light-start")
            stand.seed_light_evidence("0002", assigned=True)
            stand.write_text(
                STAND_LIGHT_ROOT,
                stand.read_text(STAND_LIGHT_ROOT).replace(
                    "module: workflow-stand", "module: workflow-stand\nbehavior: manual"
                ),
            )
            resp = stand.next(request_id="w04-03-x-review")
            assert_gate_blocked(
                resp,
                variant_id="W04-03-x-manual",
                stand=stand,
                expect_reason="programmatic_behavior_requires_tdd",
                expect_action="EXECUTE_TESTS",
            )

        with self.case("W04-03-x-programmatic"):
            stand = W04Stand()
            self.addCleanup(stand.close)
            stand.materialize_three_mode_tasks()
            stand.seed_journal_task_start("0001")
            stand.write_text(
                STAND_LIGHT_ROOT,
                stand.read_text(STAND_LIGHT_ROOT)
                .replace("planned", "in-progress")
                .replace("module: workflow-stand", "module: workflow-stand\nbehavior: programmatic"),
            )
            stand.seed_journal_task_start("0002", request_id="w04-light-start")
            stand.seed_light_evidence("0002", assigned=True)
            resp = stand.next(request_id="w04-03-x-prog")
            assert_gate_blocked(
                resp,
                variant_id="W04-03-x-programmatic",
                stand=stand,
                expect_reason="programmatic_behavior_requires_tdd",
                expect_action="EXECUTE_TESTS",
            )