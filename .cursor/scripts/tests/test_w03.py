"""TESTS WF-03: журнал через контрактные CLI (этап RED)."""

from __future__ import annotations

import json
import unittest

import w01_support  # noqa: F401 — вход preview/manifest
import w13_support  # noqa: F401 — вход preview/manifest

from w03_support import (
    SNAPSHOT_A_REL,
    STAND_EPIC_DIR,
    STATE_REL,
    STAND_TASK_ROOT,
    STAND_TASK_DIR,
    W03Stand,
    adapter_corrupt_journal,
    adapter_overwrite_global_config_b,
    adapter_publish_config_snapshot_event,
    adapter_publish_confirmed_projection,
    adapter_publish_event_then_partial_yaml,
    adapter_seed_journal_chain,
    adapter_stage_pending_summary,
    adapter_write_snapshot_a,
    adapter_write_unpublished_event_temp,
    assert_content_revision_changed,
    assert_content_revision_stable_confirmed,
    assert_create_publication_blocked,
    assert_executor_step_start_ok,
    assert_history_not_renumbered,
    assert_next_blocked_ambiguous,
    assert_next_reservation_ok,
    assert_next_started_task,
    assert_next_wait_active,
    assert_publish_aborted,
    assert_race_next_exact,
    assert_recovery_coherent,
    assert_request_id_mismatch,
    assert_request_replay,
    assert_resume_blocked,
    assert_resume_ok,
    assert_step_complete_evidence_reject,
    assert_summary_not_registered,
    assert_task_start_views,
    assert_transition_envelope_ok,
    assert_unique_success_numbers,
    assert_yaml_write_aborted,
    count_journal_events,
    epic_published_task_numbers,
    guard_product_cli,
    journal_event_names,
    l1_snapshot_bytes,
    observe_create_numbers,
    queue_seq,
    read_l1_snapshot_digest,
    require_product_content_digest,
    run_content_digest_paired_control,
    run_envelope_paired_control,
    run_next_wait_paired_mock_control,
    run_recovery_idempotent_mock_control,
    snapshot_bytes,
    snapshot_tree_bytes,
    snapshot_watch_paths,
)


class WorkflowW03Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W03_01_sensitivity(self) -> None:
        run_content_digest_paired_control("W03-01-sensitivity-content")
        run_envelope_paired_control("W03-01-sensitivity-next-start", "next")

    def test_W03_02_sensitivity(self) -> None:
        run_next_wait_paired_mock_control("W03-02-sensitivity-wait")
        run_envelope_paired_control("W03-02-sensitivity-next", "next")

    def test_W03_03_sensitivity(self) -> None:
        run_recovery_idempotent_mock_control("W03-03-sensitivity-recover")
        run_envelope_paired_control("W03-03-sensitivity-resume", "resume")

    def test_W03_01(self) -> None:
        with self.case("W03-01-base"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            before = snapshot_bytes(stand, snapshot_watch_paths())
            resp = stand.next(request_id="w03-01-base")
            assert_next_started_task(resp, variant_id="W03-01-base", stand=stand, before=before)

        with self.case("W03-01-a"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            before = snapshot_bytes(stand, snapshot_watch_paths())
            first = stand.next(request_id="w03-01-a")
            assert_next_started_task(first, variant_id="W03-01-a-first", stand=stand, before=before)
            events_after = count_journal_events(stand)
            snap = snapshot_bytes(stand, snapshot_watch_paths())
            replay = stand.next(request_id="w03-01-a")
            assert_request_replay(
                first,
                replay,
                variant_id="W03-01-a",
                stand=stand,
                op="next",
                events_before=events_after,
                snapshots_before=snap,
            )

        with self.case("W03-01-b"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            before = snapshot_bytes(stand, snapshot_watch_paths())
            start_task = stand.next(request_id="w03-01-b-task")
            package = assert_next_started_task(
                start_task, variant_id="W03-01-b-task", stand=stand, before=before
            )
            registered = stand.run_op(
                "register",
                {
                    **{key: package[key] for key in ("assignment", "launch", "revision", "modelId", "role")},
                    "agentId": "w03-01-b-executor",
                    "chatId": package.get("chatId") or "w03-01-b-chat",
                },
                actor="orchestrator",
                task=package["task"],
                request_id="w03-01-b-register",
                expected_seq=queue_seq(stand),
            )
            receipt = assert_transition_envelope_ok(
                registered, variant_id="W03-01-b-register", stand=stand, op="register"
            )
            self.assertEqual(receipt["assignment"], package["assignment"])
            step_start = stand.executor_step_start(request_id="w03-01-b-step")
            assert_executor_step_start_ok(
                step_start, variant_id="W03-01-b-step", stand=stand
            )
            events_before = count_journal_events(stand)
            watch = snapshot_bytes(stand, snapshot_watch_paths())
            resp = stand.executor_step_complete(
                request_id="w03-01-b-complete",
                evidence={},
            )
            assert_step_complete_evidence_reject(
                resp,
                variant_id="W03-01-b",
                stand=stand,
                events_before=events_before,
                bytes_before=watch,
            )

        with self.case("W03-01-c"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            stand.next(request_id="w03-01-c-shared")
            events_before = count_journal_events(stand)
            resp = stand.next(
                request_id="w03-01-c-shared",
                launch="L2",
            )
            assert_request_id_mismatch(
                resp,
                variant_id="W03-01-c",
                stand=stand,
                op="next",
                events_before=events_before,
            )

        with self.case("W03-01-d"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            watch = snapshot_bytes(stand, snapshot_watch_paths())
            events_before = count_journal_events(stand)
            adapter_write_unpublished_event_temp(stand, request_id="w03-01-d")
            stand.make_events_unwritable()
            try:
                resp = stand.next(request_id="w03-01-d")
            finally:
                stand.restore_events_writable()
            assert_publish_aborted(
                resp,
                variant_id="W03-01-d",
                stand=stand,
                op="next",
                events_before=events_before,
                bytes_before=watch,
            )

        with self.case("W03-01-x-confirmed-status"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            before_text = stand.read_text(STAND_TASK_ROOT)
            before_digest = require_product_content_digest(
                stand, STAND_TASK_ROOT, variant_id="W03-01-x-confirmed-status-before"
            )
            journal_before = journal_event_names(stand)
            l1_before = l1_snapshot_bytes(stand)
            adapter_publish_confirmed_projection(stand, request_id="w03-01-x-confirmed")
            resp = stand.resume(request_id="w03-01-x-status-project")
            assert_resume_ok(resp, variant_id="W03-01-x-confirmed-status", stand=stand)
            assert_content_revision_stable_confirmed(
                stand,
                variant_id="W03-01-x-confirmed-status",
                before_text=before_text,
                before_digest=before_digest,
            )
            journal_after = journal_event_names(stand)
            assert_recovery_coherent(
                stand,
                variant_id="W03-01-x-confirmed-status",
                journal_before=journal_after,
                l1_before=l1_before,
            )
            self.assertNotEqual(journal_before, journal_after)

        with self.case("W03-01-x-criterion-checkbox"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            before_digest = require_product_content_digest(
                stand, STAND_TASK_ROOT, variant_id="W03-01-x-criterion-checkbox"
            )
            stand.write_text(
                STAND_TASK_ROOT,
                stand.read_text(STAND_TASK_ROOT).replace(
                    "| [ ] | AC-stand",
                    "| [x] | AC-stand",
                ),
            )
            assert_content_revision_changed(
                stand,
                variant_id="W03-01-x-criterion-checkbox",
                before_digest=before_digest,
            )

        with self.case("W03-01-x-map-path"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            before_digest = require_product_content_digest(
                stand, STAND_TASK_ROOT, variant_id="W03-01-x-map-path"
            )
            stand.write_text(
                STAND_TASK_ROOT,
                stand.read_text(STAND_TASK_ROOT).replace(
                    "./0100-tests.md",
                    "./0100-other.md",
                ),
            )
            assert_content_revision_changed(
                stand,
                variant_id="W03-01-x-map-path",
                before_digest=before_digest,
            )

        with self.case("W03-01-x-example-text"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            before_digest = require_product_content_digest(
                stand, STAND_TASK_ROOT, variant_id="W03-01-x-example-text"
            )
            stand.write_text(
                STAND_TASK_ROOT,
                stand.read_text(STAND_TASK_ROOT).replace(
                    "# Stand task journal",
                    "# Stand task journal NOISE",
                ),
            )
            assert_content_revision_changed(
                stand,
                variant_id="W03-01-x-example-text",
                before_digest=before_digest,
            )

        with self.case("W03-01-x-norm-version"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            before_bytes = stand.read_bytes(STAND_TASK_ROOT)
            before_digest = require_product_content_digest(
                stand, STAND_TASK_ROOT, variant_id="W03-01-x-norm-version"
            )
            after_digest = require_product_content_digest(
                stand,
                STAND_TASK_ROOT,
                variant_id="W03-01-x-norm-version-next",
                norm_version="w03-tests-v2",
            )
            self.assertEqual(stand.read_bytes(STAND_TASK_ROOT), before_bytes)
            self.assertNotEqual(
                after_digest,
                before_digest,
                "смена версии нормализации должна менять digest того же пути постановки",
            )

        with self.case("W03-01-x-double-status"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            broken = stand.read_text(STAND_TASK_ROOT).replace(
                "status: planned",
                "status: planned\nstatus: in-progress",
            )
            stand.write_text(STAND_TASK_ROOT, broken)
            resp = stand.next(request_id="w03-01-x-double-status")
            assert_next_blocked_ambiguous(resp, variant_id="W03-01-x-double-status", stand=stand)

        with self.case("W03-01-x-projection-without-journal"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            stand.write_text(
                STAND_TASK_ROOT,
                stand.read_text(STAND_TASK_ROOT).replace("status: planned", "status: in-progress"),
            )
            resp = stand.next(request_id="w03-01-x-projection")
            assert_next_blocked_ambiguous(
                resp, variant_id="W03-01-x-projection-without-journal", stand=stand
            )

    def test_W03_02(self) -> None:
        with self.case("W03-02-a"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            first, second = stand.run_parallel_next(
                request_id_a="w03-02-a-1",
                request_id_b="w03-02-a-2",
            )
            winner, _denied = assert_race_next_exact(first, second, variant_id="W03-02-a")
            assignment = winner.get("data", {}).get("assignment")
            state_before = json.loads(stand.read_text(STATE_REL))
            wait_resp = stand.next(
                request_id="w03-02-a-wait",
                expected_seq=winner.get("seq") or queue_seq(stand),
            )
            assert_next_wait_active(
                wait_resp,
                variant_id="W03-02-a-wait",
                stand=stand,
                expect_assignment=assignment,
                state_before=state_before,
            )

        with self.case("W03-02-b"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            first = stand.next(request_id="w03-02-b-first", expected_seq=0)
            data = assert_next_reservation_ok(first, variant_id="W03-02-b-first", stand=stand)
            state_before = json.loads(stand.read_text(STATE_REL))
            second = stand.next(
                request_id="w03-02-b-second",
                expected_seq=first.get("seq") or queue_seq(stand),
            )
            assert_next_wait_active(
                second,
                variant_id="W03-02-b",
                stand=stand,
                expect_assignment=data["assignment"],
                state_before=state_before,
            )

        with self.case("W03-02-x"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            slug_a = "0002-task-_-a"
            slug_b = "0003-task-_-b"
            interrupted = stand.interrupt_create_publication(
                slug=slug_a,
                request_id="w03-02-x-a",
            )
            first = interrupted["response"]
            assert_create_publication_blocked(interrupted, variant_id="W03-02-x-a")
            recover = stand.resume(request_id="w03-02-x-recover")
            assert_resume_ok(recover, variant_id="W03-02-x-recover", stand=stand)
            second = stand.create_child_task(slug=slug_b, request_id="w03-02-x-b")
            guard_product_cli(second, variant_id="W03-02-x-b", op="create")
            numbers = observe_create_numbers(stand, [first, recover, second])
            published = epic_published_task_numbers(stand)
            assert_unique_success_numbers(
                published, variant_id="W03-02-x-published", minimum=2
            )
            first_dirs = [
                name
                for name in published
                if name != "0001"
            ]
            self.assertTrue(first_dirs, "после recover нет созданных задач")
            first_rel = None
            epic = stand.root / STAND_EPIC_DIR
            for child in sorted(epic.iterdir()):
                if child.is_dir() and child.name[:4] != "0001" and "-task-" in child.name:
                    first_rel = f"{STAND_EPIC_DIR}/{child.name}"
                    break
            self.assertIsNotNone(first_rel)
            first_bytes = snapshot_tree_bytes(stand, first_rel)
            self.assertTrue(first_bytes, "нет байтов первого объекта")
            numbers_before_replay = epic_published_task_numbers(stand)
            replay = stand.create_child_task(slug=slug_a, request_id="w03-02-x-a")
            guard_product_cli(replay, variant_id="W03-02-x-replay", op="create")
            if replay.get("status") == "OK":
                data = replay.get("data") or {}
                self.assertTrue(data.get("replay"), "повтор requestId должен replay")
            numbers_after_replay = epic_published_task_numbers(stand)
            self.assertEqual(
                numbers_after_replay,
                numbers_before_replay,
                "повтор requestId не должен расходовать третий номер",
            )
            self.assertEqual(
                snapshot_tree_bytes(stand, first_rel),
                first_bytes,
                "файлы первого объекта не должны быть затёрты",
            )
            self.assertTrue(numbers)

    def test_W03_03(self) -> None:
        for fault in ("missing", "path", "digest"):
            variant = f"W03-03-a-projection-{fault}"
            with self.case(variant):
                stand = W03Stand()
                self.addCleanup(stand.close)
                stand.materialize_planned_standard_task()
                adapter_publish_event_then_partial_yaml(stand, request_id=variant, fault=fault)
                before = snapshot_bytes(stand, snapshot_watch_paths())
                journal = journal_event_names(stand)
                result = stand.resume(request_id=f"{variant}-recover")
                assert_resume_blocked(result, variant_id=variant, stand=stand)
                self.assertEqual(result["reason"], "repair_evidence")
                self.assertEqual(snapshot_bytes(stand, snapshot_watch_paths()), before)
                self.assertEqual(journal_event_names(stand), journal)

        with self.case("W03-03-a"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            stand.write_text(STAND_TASK_ROOT, stand.read_text(STAND_TASK_ROOT)
                             + "\n## Исходное требование\n\nСохранить текст и ссылку [ABC](./ABC).\n")
            planned_before = snapshot_bytes(stand, snapshot_watch_paths())
            l1_before = l1_snapshot_bytes(stand)
            adapter_publish_event_then_partial_yaml(stand, request_id="w03-03-a")
            journal_before = journal_event_names(stand)
            assert_yaml_write_aborted(stand, variant_id="W03-03-a-partial")
            blocked = stand.next(request_id="w03-03-a-next")
            assert_next_blocked_ambiguous(blocked, variant_id="W03-03-a-next", stand=stand)
            rec = stand.resume(request_id="w03-03-a-recover")
            assert_resume_ok(rec, variant_id="W03-03-a", stand=stand)
            self.assertEqual(stand.read_bytes(STAND_TASK_ROOT).split(b"---", 2)[2],
                             planned_before[STAND_TASK_ROOT].split(b"---", 2)[2])
            assert_task_start_views(stand, variant_id="W03-03-a", before=planned_before)
            assert_recovery_coherent(
                stand,
                variant_id="W03-03-a",
                journal_before=journal_before,
                l1_before=l1_before,
            )

        with self.case("W03-03-b"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            summary_rel = f"{STAND_TASK_DIR}/media/pending-summary.json"
            adapter_stage_pending_summary(stand, summary_rel)
            assert_summary_not_registered(stand, variant_id="W03-03-b")
            rec = stand.resume(request_id="w03-03-b-recover", action="accept-summary")
            data = assert_resume_ok(rec, variant_id="W03-03-b", stand=stand, expect_applied=1)
            repeat = stand.resume(request_id="w03-03-b-recover-2", action="accept-summary")
            assert_resume_ok(
                repeat,
                variant_id="W03-03-b-repeat",
                stand=stand,
                expect_applied=0,
                allow_replay=True,
            )
            self.assertTrue((stand.root / summary_rel).is_file())
            self.assertIsNotNone(data)

        with self.case("W03-03-c"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            adapter_publish_event_then_partial_yaml(stand, request_id="w03-03-c")
            assert_yaml_write_aborted(stand, variant_id="W03-03-c-partial")
            first = stand.resume(request_id="w03-03-c-recover-1")
            assert_resume_ok(first, variant_id="W03-03-c-first", stand=stand, expect_applied=1)
            second = stand.resume(request_id="w03-03-c-recover-2")
            assert_resume_ok(
                second,
                variant_id="W03-03-c",
                stand=stand,
                expect_applied=0,
                allow_replay=True,
            )

        with self.case("W03-03-d"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            adapter_seed_journal_chain(stand, count=2)
            adapter_write_snapshot_a(stand)
            adapter_corrupt_journal(stand, "digest-a")
            rec = stand.resume(request_id="w03-03-d")
            assert_resume_blocked(rec, variant_id="W03-03-d", stand=stand)
            nxt = stand.next(request_id="w03-03-d-next")
            assert_next_blocked_ambiguous(nxt, variant_id="W03-03-d-next", stand=stand)

        with self.case("W03-03-x-restore-snapshot"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            digest_a = adapter_write_snapshot_a(stand)
            journal_before = journal_event_names(stand)
            l1_before = l1_snapshot_bytes(stand)
            adapter_publish_config_snapshot_event(
                stand,
                request_id="w03-03-x-snap-event",
                snapshot_digest=digest_a,
                snapshot_rel=SNAPSHOT_A_REL,
            )
            journal_after_event = journal_event_names(stand)
            adapter_overwrite_global_config_b(stand)
            rec = stand.resume(request_id="w03-03-x-restore", action="restore-snapshot")
            data = assert_resume_ok(rec, variant_id="W03-03-x-restore-snapshot", stand=stand)
            restored = (
                data.get("digest")
                or data.get("snapshotDigest")
                or read_l1_snapshot_digest(stand)
            )
            self.assertEqual(restored, digest_a, "восстановленный digest должен совпасть с A")
            self.assertEqual(read_l1_snapshot_digest(stand), digest_a)
            cfg_b = json.loads(stand.read_text(".cursor/workflow.json"))
            self.assertEqual(cfg_b["timeouts"]["targeted"], 120)
            assert_recovery_coherent(
                stand,
                variant_id="W03-03-x-restore-snapshot",
                journal_before=journal_after_event,
                l1_before=l1_before,
                expect_task_in_progress=False,
            )
            self.assertEqual(journal_event_names(stand), journal_after_event)
            self.assertNotEqual(journal_before, journal_after_event)

        with self.case("W03-03-x-corrupt-digest"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            adapter_seed_journal_chain(stand, count=3)
            adapter_write_snapshot_a(stand)
            names_before = journal_event_names(stand)
            l1_before = l1_snapshot_bytes(stand)
            adapter_corrupt_journal(stand, "digest-a")
            names_after_fault = journal_event_names(stand)
            rec = stand.resume(request_id="w03-03-x-digest")
            assert_resume_blocked(rec, variant_id="W03-03-x-corrupt-digest", stand=stand)
            nxt = stand.next(request_id="w03-03-x-digest-next")
            assert_next_blocked_ambiguous(
                nxt, variant_id="W03-03-x-corrupt-digest-next", stand=stand
            )
            assert_history_not_renumbered(
                stand,
                variant_id="W03-03-x-corrupt-digest",
                names_after_prepare=names_before,
                names_after_fault=names_after_fault,
                l1_before=l1_before,
            )

        with self.case("W03-03-x-delete-mid-event"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            adapter_seed_journal_chain(stand, count=3)
            adapter_write_snapshot_a(stand)
            names_before = journal_event_names(stand)
            l1_before = l1_snapshot_bytes(stand)
            adapter_corrupt_journal(stand, "delete-mid-event")
            names_after_fault = journal_event_names(stand)
            self.assertEqual(len(names_after_fault), len(names_before) - 1)
            rec = stand.resume(request_id="w03-03-x-mid")
            assert_resume_blocked(rec, variant_id="W03-03-x-delete-mid-event", stand=stand)
            nxt = stand.next(request_id="w03-03-x-mid-next")
            assert_next_blocked_ambiguous(nxt, variant_id="W03-03-x-mid-next", stand=stand)
            assert_history_not_renumbered(
                stand,
                variant_id="W03-03-x-delete-mid-event",
                names_after_prepare=names_before,
                names_after_fault=names_after_fault,
                l1_before=l1_before,
            )

        with self.case("W03-03-x-substitute-prev"):
            stand = W03Stand()
            self.addCleanup(stand.close)
            stand.materialize_planned_standard_task()
            adapter_seed_journal_chain(stand, count=3)
            adapter_write_snapshot_a(stand)
            names_before = journal_event_names(stand)
            l1_before = l1_snapshot_bytes(stand)
            adapter_corrupt_journal(stand, "substitute-previous")
            names_after_fault = journal_event_names(stand)
            rec = stand.resume(request_id="w03-03-x-prev")
            assert_resume_blocked(rec, variant_id="W03-03-x-substitute-prev", stand=stand)
            nxt = stand.next(request_id="w03-03-x-prev-next")
            assert_next_blocked_ambiguous(nxt, variant_id="W03-03-x-substitute-prev-next", stand=stand)
            assert_history_not_renumbered(
                stand,
                variant_id="W03-03-x-substitute-prev",
                names_after_prepare=names_before,
                names_after_fault=names_after_fault,
                l1_before=l1_before,
            )
