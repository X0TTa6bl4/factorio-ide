from pathlib import Path

NEW = r'''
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
                    "log": results_rel,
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
                evidence1 = {
                    "runId": (test1.get("data") or {}).get("runId") or "w16-03a-step1",
                    "assignment": impl_data.get("assignment") or assignment_id,
                    "launch": impl_data.get("launch") or assign.get("launch") or "L1",
                    "revision": (test1.get("data") or {}).get("revision"),
                    "digest": digest1,
                    "resultsPath": results1,
                    "eventsPath": events1,
                    "log": results1,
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
                evidence2 = {
                    "runId": (test2.get("data") or {}).get("runId") or "w16-03a-step2",
                    "assignment": impl_data.get("assignment") or assignment_id,
                    "launch": impl_data.get("launch") or assign.get("launch") or "L1",
                    "revision": (test2.get("data") or {}).get("revision"),
                    "digest": digest2,
                    "resultsPath": results2,
                    "eventsPath": events2,
                    "log": results2,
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
                events_before = count_epic_events(stand)
                sub = stand.run_op(
                    "submit",
                    {"resultPath": results2, "digest": digest2, "eventsPath": events2},
                    actor="orchestrator",
                    task=task_num,
                    request_id="w16-03a-submit",
                    expected_seq=queue_seq(stand),
                )
                assert_cli(stand, sub, variant_id="W16-03-a-submit", op="submit")
                self.assertEqual(count_epic_events(stand), events_before + 1)
                sub2 = stand.run_op(
                    "submit",
                    {"resultPath": results2, "digest": digest2, "eventsPath": events2},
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

'''

path = Path(".cursor/scripts/tests/test_w16.py")
text = path.read_text(encoding="utf-8")
start = text.index('        with self.case("W16-03-a"):')
end = text.index("        mutation_fields = (")
path.write_text(text[:start] + NEW.lstrip("\n") + "\n" + text[end:], encoding="utf-8")
print("spliced W16-03-a")
