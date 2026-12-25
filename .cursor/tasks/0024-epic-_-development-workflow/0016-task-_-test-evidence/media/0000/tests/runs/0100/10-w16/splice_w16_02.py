from pathlib import Path

NEW = r'''
    def _slow_plan(self, selection_id: str, *, follow: bool = False) -> dict:
        cases = [
            {
                "path": "test/fixtures/workflow-plan-stand/w16/controlled-slow.test.mjs",
                "fullName": "[W16-CTL-SLOW] slow",
                "id": "W16-CTL-SLOW",
                "variant": "default",
                "profile": "unit",
                "repeat": 1,
                "level": "unit",
                "timeout": 30,
            }
        ]
        if follow:
            cases.append(
                {
                    "path": "test/fixtures/workflow-plan-stand/w16/controlled-slow-follow.test.mjs",
                    "fullName": "[W16-CTL-FOLLOW] follow",
                    "id": "W16-CTL-FOLLOW",
                    "variant": "default",
                    "profile": "unit",
                    "repeat": 1,
                    "level": "unit",
                    "timeout": 30,
                }
            )
        return {
            "schema": 1,
            "runId": "w16-slow",
            "selectionId": selection_id,
            "timeout": 120,
            "cases": cases,
        }

    def test_W16_02(self) -> None:
        with self.case("W16-02-a"):
            with W16Stand() as stand:
                server_before = stand.docker_inspect_server()
                slow_plan = self._slow_plan("SEL-W16-SLOW")
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(
                    variant_id="W16-02-a",
                    selection_id="SEL-W16-SLOW",
                    plan=slow_plan,
                    plan_name="plan-w16-slow.json",
                )
                marker_a = stand.marker_dir_rel("lock-a")
                marker_b = stand.marker_dir_rel("lock-b")
                resp_a, resp_b, exit_a, exit_b, inspect_during, lock_during = concurrent_test_lock_probe(
                    stand,
                    task=task_num,
                    selection_id="SEL-W16-SLOW",
                    events_a=".cursor/tmp/w16-lock-a.jsonl",
                    results_a=".cursor/tmp/w16-lock-a.json",
                    events_b=".cursor/tmp/w16-lock-b.jsonl",
                    results_b=".cursor/tmp/w16-lock-b.json",
                    marker_a=marker_a,
                    marker_b=marker_b,
                    release_rel=".cursor/tmp/w16-lock-release",
                )
                guard_w16_cli(stand, resp_a, variant_id="W16-02-a-first", op="test", exit_code=exit_a)
                guard_w16_cli(stand, resp_b, variant_id="W16-02-a-second", op="test", exit_code=exit_b)
                self.assertTrue(inspect_during, "RED: во время первого запуска нет контейнера f-logic-tests")
                self.assertEqual(inspect_during.get("name"), "f-logic-tests")
                self.assertTrue(inspect_during.get("id"))
                lock_run = lock_during.get("runId")
                owner_run = inspect_during.get("ownerRunId")
                self.assertEqual(lock_run, owner_run, "lock и inspect должны указывать одного владельца")
                winner_run = lock_run
                self.assertIn(winner_run, {"w16-lock-a", "w16-lock-b"})
                if winner_run == "w16-lock-a":
                    self.assertEqual(resp_b.get("status"), "BLOCKED")
                    self.assertEqual(resp_b.get("reason"), "test_run_in_progress")
                    self.assertEqual(exit_b, 4)
                    self.assertNotEqual(resp_a.get("status"), "BLOCKED")
                    winner_marker = stand.root / marker_a
                    loser_marker = stand.root / marker_b
                else:
                    self.assertEqual(resp_a.get("status"), "BLOCKED")
                    self.assertEqual(resp_a.get("reason"), "test_run_in_progress")
                    self.assertEqual(exit_a, 4)
                    self.assertNotEqual(resp_b.get("status"), "BLOCKED")
                    winner_marker = stand.root / marker_b
                    loser_marker = stand.root / marker_a
                self.assertTrue(
                    winner_marker.is_dir() and any(winner_marker.glob("*.marker")),
                    f"победитель {winner_run}: нет маркера старта",
                )
                self.assertFalse(
                    loser_marker.is_dir() and any(loser_marker.glob("*.marker")),
                    "проигравший не должен стартовать тело",
                )
                self.assertEqual(inspect_during.get("ownerRunId"), winner_run)
                server_after = stand.docker_inspect_server()
                if server_before or server_after:
                    self.assertEqual(
                        (server_before or {}).get("id"),
                        (server_after or {}).get("id"),
                        "сервер f-logic-server должен сохранить Docker ID",
                    )
                else:
                    self.assertIsNone(server_before)
                    self.assertIsNone(server_after)

        with self.case("W16-02-b-foreign-owner"):
            with W16Stand() as stand:
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(variant_id="W16-02-b")
                foreign_owner = "foreign-owner-real"
                inspect_before = stand.ensure_foreign_tests_container(foreign_owner)
                foreign_id = inspect_before.get("id")
                resp = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02b.jsonl",
                        results_rel=".cursor/tmp/w16-02b.json",
                        run_id="w16-02b",
                    ),
                    request_id="w16-02-b",
                    task=task_num,
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-02-b-foreign-owner",
                    op="test",
                    request_id="w16-02-b",
                )
                exit_b = stand.proc_exit("w16-02-b")
                self.assertEqual(exit_b, 4, "чужой владелец — BLOCKED exit 4 как W06-03-b")
                self.assertEqual(resp.get("status"), "BLOCKED")
                self.assertEqual(resp.get("reason"), "container_owner_mismatch")
                inspect_after = stand.docker_inspect_tests()
                self.assertEqual(inspect_after and inspect_after.get("id"), foreign_id)
                self.assertEqual(inspect_after and inspect_after.get("ownerRunId"), foreign_owner)
                self.assertTrue(inspect_after and inspect_after.get("running"))

        with self.case("W16-02-c-stale-lock"):
            with W16Stand() as stand:
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(variant_id="W16-02-c-stale")
                stand.write_text(
                    ".cursor/workflow-test-lock.json",
                    json.dumps(
                        {"schema": 1, "runId": "stale-w16", "ownerLabel": "stale", "containerName": "f-logic-tests"},
                        sort_keys=True,
                    )
                    + "\n",
                )
                resp = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02c.jsonl",
                        results_rel=".cursor/tmp/w16-02c.json",
                        run_id="w16-02c-new",
                    ),
                    request_id="w16-02-c-1",
                    task=task_num,
                )
                guard_w16_cli(stand, resp, variant_id="W16-02-c-stale-lock-block", op="test")
                self.assertEqual(resp.get("status"), "BLOCKED")
                self.assertEqual(resp.get("reason"), "test_run_in_progress")

        with self.case("W16-02-c-timeout-recovery"):
            with W16Stand() as stand:
                slow_plan = self._slow_plan("SEL-W16-02-HUNG", follow=True)
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(
                    variant_id="W16-02-c-timeout",
                    selection_id="SEL-W16-02-HUNG",
                    plan=slow_plan,
                    plan_name="plan-w16-timeout.json",
                )
                marker_rel = stand.marker_dir_rel("02-c-timeout")
                stand.enable_marker_dir(marker_rel)
                stand.stand_env["F_LOGIC_PLAN_SLOW_MS"] = "20000"
                events_hung_rel = ".cursor/tmp/w16-02c-hung.jsonl"
                results_hung_rel = ".cursor/tmp/w16-02c-hung.json"
                hung = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-02-HUNG",
                        events_rel=events_hung_rel,
                        results_rel=results_hung_rel,
                        run_id="w16-02c-hung",
                        timeout=2,
                    ),
                    request_id="w16-02-c-hung",
                    task=task_num,
                )
                guard_w16_cli(stand, hung, variant_id="W16-02-c-hung", op="test", request_id="w16-02-c-hung")
                self.assertTrue(
                    stand.wait_marker(marker_rel, "W16-CTL-SLOW", timeout_s=5)
                    or any(e.get("kind") == "start" for e in stand.read_events(events_hung_rel)),
                    "RED: timeout-recovery без старта тела",
                )
                self.assertEqual(hung.get("status"), "FAILED")
                self.assertEqual(hung.get("reason"), "test_external_timeout")
                self.assertEqual(stand.proc_exit("w16-02-c-hung"), 1)
                events_hung = stand.read_events(events_hung_rel)
                outcomes = {
                    e.get("caseId"): e.get("outcome")
                    for e in events_hung
                    if e.get("kind") == "finish"
                }
                self.assertEqual(outcomes.get("W16-CTL-SLOW"), "CANCELLED")
                self.assertEqual(outcomes.get("W16-CTL-FOLLOW"), "MISSING")
                leftover = stand.docker_inspect_tests()
                if leftover and leftover.get("ownerRunId") == "w16-02c-hung":
                    self.fail(f"свой контейнер не очищен после внешнего таймаута: {leftover!r}")
                self.assertFalse((stand.root / ".cursor/workflow-test-lock.json").is_file())
                retry_marker = stand.marker_dir_rel("02-c-retry")
                stand.enable_marker_dir(retry_marker)
                retry = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02c2.jsonl",
                        results_rel=".cursor/tmp/w16-02c2.json",
                        run_id="w16-02c2",
                    ),
                    request_id="w16-02-c-2",
                    task=task_num,
                )
                guard_w16_cli(stand, retry, variant_id="W16-02-c-stale-lock-retry", op="test", request_id="w16-02-c-2")
                self.assertEqual(retry.get("status"), "OK")
                self.assertEqual(retry.get("reason"), "test_completed")
                leftover_after = stand.docker_inspect_tests()
                if leftover_after and leftover_after.get("ownerRunId") == "w16-02c2":
                    self.fail(f"остаточный свой контейнер после повтора: {leftover_after!r}")

        with self.case("W16-02-c-restart"):
            with W16Stand() as stand:
                slow_plan = self._slow_plan("SEL-W16-02-RESTART-HUNG")
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(
                    variant_id="W16-02-c-restart",
                    selection_id="SEL-W16-02-RESTART-HUNG",
                    plan=slow_plan,
                    plan_name="plan-w16-restart.json",
                )
                hung_run_id = "w16-02-restart-hung"
                marker_hung = stand.marker_dir_rel("02-restart-hung")
                release_rel = ".cursor/tmp/w16-restart-release"
                stand.enable_marker_dir(marker_hung)
                stand.enable_hold_release(release_rel, emergency_ms=60000)
                hung_proc = stand.start_test_op_background(
                    self._assigned_payload(
                        selection_id="SEL-W16-02-RESTART-HUNG",
                        events_rel=".cursor/tmp/w16-02-restart-hung.jsonl",
                        results_rel=".cursor/tmp/w16-02-restart-hung.json",
                        run_id=hung_run_id,
                        timeout=120,
                    ),
                    request_id="w16-02-c-restart-hung",
                    task=task_num,
                )
                try:
                    self.assertTrue(
                        stand.wait_marker(marker_hung, "W16-CTL-SLOW", timeout_s=30),
                        "RED: restart A без маркера старта",
                    )
                    deadline = time.time() + 30
                    container_a_id: str | None = None
                    while time.time() < deadline:
                        lock_payload: dict[str, Any] = {}
                        lock_path = stand.root / ".cursor/workflow-test-lock.json"
                        if lock_path.is_file():
                            try:
                                lock_payload = json.loads(lock_path.read_text(encoding="utf-8"))
                            except (OSError, json.JSONDecodeError):
                                lock_payload = {}
                        inspect = stand.docker_inspect_tests()
                        if (
                            lock_payload.get("runId") == hung_run_id
                            and (inspect or {}).get("ownerRunId") == hung_run_id
                            and inspect
                            and inspect.get("id")
                        ):
                            container_a_id = inspect.get("id")
                            break
                        if hung_proc.poll() is not None:
                            break
                        time.sleep(0.05)
                    self.assertTrue(
                        container_a_id,
                        "RED: обрыв не зафиксировал незавершённый свой запуск (lock/runId и контейнер)",
                    )
                    hung_proc.kill()
                    hung_proc.wait(timeout=60)
                    inspect_after_kill = stand.docker_inspect_tests()
                    self.assertTrue(
                        inspect_after_kill and inspect_after_kill.get("running"),
                        "RED: контейнер A должен остаться живым после обрыва управляющего CLI",
                    )
                    self.assertEqual(inspect_after_kill.get("id"), container_a_id)
                    marker_b = stand.marker_dir_rel("02-restart-b")
                    stand.enable_marker_dir(marker_b)
                    resp, exit_code = stand.run_test_op_restarted_manager(
                        self._assigned_payload(
                            selection_id="SEL-W16-01",
                            events_rel=".cursor/tmp/w16-02-restart.jsonl",
                            results_rel=".cursor/tmp/w16-02-restart.json",
                            run_id="w16-02-restart",
                        ),
                        request_id="w16-02-c-restart",
                    )
                    guard_w16_cli(
                        stand,
                        resp,
                        variant_id="W16-02-c-restart",
                        op="test",
                        request_id="w16-02-c-restart",
                        exit_code=exit_code,
                    )
                    self.assertEqual(resp.get("status"), "BLOCKED")
                    self.assertEqual(resp.get("reason"), "test_run_in_progress")
                    self.assertEqual(exit_code, 4)
                    self.assertFalse(
                        (stand.root / marker_b).is_dir() and any((stand.root / marker_b).glob("*.marker")),
                        "RED: маркер старта B при BLOCKED второго CLI",
                    )
                    stand.release_hold(release_rel)
                    gone_deadline = time.time() + 30
                    while time.time() < gone_deadline and stand.docker_inspect_tests():
                        time.sleep(0.1)
                    if stand.docker_inspect_tests() and stand.docker_inspect_tests().get("id") == container_a_id:
                        subprocess.run(["docker", "stop", container_a_id], capture_output=True, text=True, timeout=60)
                        subprocess.run(["docker", "rm", container_a_id], capture_output=True, text=True, timeout=60)
                    self.assertIsNone(stand.docker_inspect_tests())
                    marker_rel_c = stand.marker_dir_rel("02-restart-c")
                    stand.enable_marker_dir(marker_rel_c)
                    resp_c = stand.run_test_op(
                        self._assigned_payload(
                            selection_id="SEL-W16-01",
                            events_rel=".cursor/tmp/w16-02-restart-c.jsonl",
                            results_rel=".cursor/tmp/w16-02-restart-c.json",
                            run_id="w16-02-restart-c",
                        ),
                        request_id="w16-02-c-restart-c",
                        task=task_num,
                    )
                    guard_w16_cli(
                        stand,
                        resp_c,
                        variant_id="W16-02-c-restart-c",
                        op="test",
                        request_id="w16-02-c-restart-c",
                    )
                    if resp_c.get("status") == "OK":
                        stand.assert_markers(marker_rel_c, MARKER_IDS, absent=["W16-M1-C"])
                finally:
                    stand.release_hold(release_rel)
                    if hung_proc.poll() is None:
                        hung_proc.kill()
                    try:
                        hung_proc.wait(timeout=60)
                    except subprocess.TimeoutExpired:
                        hung_proc.kill()
                        hung_proc.wait(timeout=30)

        with self.case("W16-02-c-id-mismatch"):
            with W16Stand() as stand:
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(variant_id="W16-02-c-mismatch")
                inspect_before = stand.ensure_named_tests_container(
                    "w16-own-mismatch",
                    owner_label="w16-stand",
                )
                stand.write_text(
                    ".cursor/workflow-test-lock.json",
                    json.dumps(
                        {
                            "schema": 1,
                            "runId": "w16-02-mismatch",
                            "ownerLabel": "w16-stand",
                            "containerName": "f-logic-tests",
                            "containerId": "sha256:not-the-actual-id",
                        },
                        sort_keys=True,
                    )
                    + "\n",
                )
                resp = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02-mismatch.jsonl",
                        results_rel=".cursor/tmp/w16-02-mismatch.json",
                        run_id="w16-02-mismatch",
                    ),
                    request_id="w16-02-c-id-mismatch",
                    task=task_num,
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-02-c-id-mismatch",
                    op="test",
                    request_id="w16-02-c-id-mismatch",
                )
                self.assertEqual(resp.get("status"), "BLOCKED")
                self.assertNotEqual(
                    resp.get("reason"),
                    "test_run_in_progress",
                    "несовпадение ID не должно маскироваться stale-lock с другим runId",
                )
                inspect_after = stand.docker_inspect_tests()
                self.assertEqual(inspect_after and inspect_after.get("id"), inspect_before.get("id"))
                self.assertTrue(inspect_after and inspect_after.get("running"))

        with self.case("W16-02-c-docker-unavailable"):
            with W16Stand() as stand:
                _root, task_num, _assign, _rel = stand.prepare_assigned_w16(variant_id="W16-02-c-docker")
                inspect_before = stand.ensure_named_tests_container(
                    "w16-own-docker",
                    owner_label="w16-stand",
                )
                stand.write_text(
                    ".cursor/workflow-test-lock.json",
                    json.dumps(
                        {
                            "schema": 1,
                            "runId": "w16-02-docker",
                            "ownerLabel": "w16-stand",
                            "containerName": "f-logic-tests",
                            "containerId": inspect_before.get("id"),
                        },
                        sort_keys=True,
                    )
                    + "\n",
                )
                resp = stand.run_test_op(
                    self._assigned_payload(
                        selection_id="SEL-W16-01",
                        events_rel=".cursor/tmp/w16-02-docker.jsonl",
                        results_rel=".cursor/tmp/w16-02-docker.json",
                        run_id="w16-02-docker",
                    ),
                    request_id="w16-02-c-docker-unavailable",
                    env=docker_unavailable_env(),
                    task=task_num,
                )
                guard_w16_cli(
                    stand,
                    resp,
                    variant_id="W16-02-c-docker-unavailable",
                    op="test",
                    request_id="w16-02-c-docker-unavailable",
                )
                self.assertEqual(resp.get("status"), "BLOCKED")
                self.assertNotEqual(
                    resp.get("reason"),
                    "test_run_in_progress",
                    "недоступный Docker не должен маскироваться stale-lock с другим runId",
                )
                self.assertTrue((stand.root / ".cursor/workflow-test-lock.json").is_file())
                inspect_after = stand.docker_inspect_tests()
                self.assertEqual(inspect_after and inspect_after.get("id"), inspect_before.get("id"))

'''

path = Path(".cursor/scripts/tests/test_w16.py")
text = path.read_text(encoding="utf-8")
start = text.index("    def test_W16_02(self) -> None:")
end = text.index("    def _prepare_evidence_chain(self, stand: W16Stand, *, variant_id: str) -> dict:")
path.write_text(text[:start] + NEW.lstrip("\n") + "\n" + text[end:], encoding="utf-8")
print("spliced", start, end)
