"""Сквозные проверки CLI только во временном каталоге."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1]


class WorkflowTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.cwd = Path(tmp.name)
        self.task = Path(".cursor/tasks/0001-task-_-demo/0000-demo.md")
        self.media = self.task.parent / "media"
        self.write(self.task, "---\ntype: task\nstatus: in-progress\n---\n# Demo\n")
        self.write("test/input", "a")
        self.stage = "TESTS"

    def write(self, path, value):
        file = self.cwd / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(value)

    def cli(self, script, *args, error=False):
        p = subprocess.run([sys.executable, "-B", SCRIPTS / script, *args],
                           cwd=self.cwd, capture_output=True, text=True, timeout=8)
        if error:
            self.assertNotEqual(p.returncode, 0, p.stdout)
            self.assertNotIn("Traceback", p.stderr)
            return p.stderr
        self.assertEqual(p.returncode, 0, p.stderr)
        return p.stdout

    def queue(self, cmd, *args, error=False):
        opts = [] if cmd in ("state", "close") else ["--stage", self.stage]
        if cmd in ("record", "register", "return-tests"):
            opts += ["--review", str(self.number)]
        text = self.cli("task_queue.py", cmd, "--path", self.task, *opts, *args, error=error)
        return text if error else json.loads(text)

    def reserve(self, *args):
        self.plan = self.queue("reserve", *args)
        self.number = self.plan["review"]

    def register(self, *args):
        return self.queue("register", "--agent", "dev", "--model", self.plan["executor"], *args)

    def report(self, passed=True, version=None):
        text = "Verdict: " + ("PASS" if passed else "CHANGES_REQUIRED")
        text += "\nExecutor: " + self.plan["executor"] + "\n"
        if version:
            text += f"TESTS PASS SHA256={version}\n"
        self.write(self.plan["report"], text)

    def manifest(self, action, error=False):
        args = ["--review", str(self.number), "--include", "test/input"]
        output = self.cli("test_manifest.py", action, "--task", self.task, *args, error=error)
        if not error:
            return json.loads(output)["sha256"]

    def accept_tests(self):
        self.reserve()
        self.register()
        self.report(version=self.manifest("preview"))
        self.manifest("save", error=True)
        self.queue("record", "--reviewer", "independent")
        self.manifest("save")
        self.stage = "IMPLEMENTATION"

    def evidence(self):
        folder = self.media / self.task.name[:4] / "implementation/logs"
        self.write(folder / "run.log", "ok")
        self.proof = folder / "green.json"
        self.write(self.proof, json.dumps(dict(status="GREEN", tests=2, passed=2,
                failed=0, skipped=0, cancelled=0, log=str(folder / "run.log"))))
        return self.proof

    def accept_implementation(self, reviewer="independent"):
        self.register("--green", self.evidence())
        self.report()
        self.queue("record", "--reviewer", reviewer)

    def refuse(self, *, expected, review, attempt, launch, stalled=False):
        self.reserve(*(["--stalled"] if stalled else []))
        self.assertEqual((self.plan["executor"], self.number, self.plan["attempt"],
                          self.plan["launch"], self.plan["completed"]),
                         (expected, review, attempt, launch, attempt - 1))
        self.queue("register", "--agent", f"worker-{launch}-{expected}", "--model", expected)
        self.report(False)
        reviewer = "independent" if launch == 1 else f"independent-{launch}"
        return self.queue("record", "--reviewer", reviewer, "--issue", f"F{review}")

    def restart(self, after, *args, error=False):
        return self.queue("new-launch", "--after-review", str(after),
                          "--reason", "Пользователь поручил новый запуск", *args, error=error)

    def test_owner_return_from_implementation_after_exhausted_tests_pass(self):
        for i in range(1, 6):
            self.refuse(expected="composer-2.5" if i <= 3 else "grok",
                        review=i, attempt=i, launch=1)
        self.accept_tests()
        old = self.cwd / self.media / "0000/tests/manifest.json"
        saved = old.read_bytes()
        flags = ["--return-from-implementation", "1", "--issue", "F1", "--owner-approved"]
        self.stage = "TESTS"
        self.restart(6, *flags, error=True)  # no implementation refusal
        self.stage = "IMPLEMENTATION"
        self.refuse(expected="composer-2.5", review=1, attempt=1, launch=1)
        self.stage = "TESTS"
        before = self.queue("state")
        for opts in ([], flags[:-1], [*flags[:3], "unknown", flags[-1]],
                     [flags[0], "2", *flags[2:]]):
            self.restart(6, *opts, error=True)
        self.write("test/input", "changed")
        self.restart(6, *flags, error=True)
        self.write("test/input", "a")
        self.assertEqual(before, self.queue("state"))
        result = self.restart(6, *flags)
        self.assertEqual(result, self.restart(6, *flags))
        self.assertEqual(result["previous_open_issues"], ["F1"])
        self.assertEqual(self.queue("state")["history"], before["history"])
        self.stage = "IMPLEMENTATION"
        self.queue("reserve", error=True)
        self.stage = "TESTS"
        self.reserve()
        self.assertEqual((self.plan["launch"], self.plan["attempt"], self.number), (2, 1, 7))
        self.queue("register", "--model", "composer-2.5", "--agent", "fresh-worker")
        self.write("test/input", "corrected")
        self.report(version=self.manifest("preview"))
        self.queue("record", "--reviewer", "independent", error=True)
        self.queue("record", "--reviewer", "fresh-reviewer")
        self.manifest("save")
        self.assertEqual(old.read_bytes(), saved)
        self.assertTrue(old.with_name("manifest-launch-02.json").exists())
        self.stage = "IMPLEMENTATION"
        self.reserve()
        self.assertEqual((self.plan["launch"], self.plan["attempt"], self.number), (1, 2, 2))
        self.queue("register", "--agent", "worker-1-composer-2.5", "--model", "composer-2.5",
                   "--green", self.evidence())
        self.report()
        self.queue("record", "--reviewer", "fresh-reviewer")
        self.queue("close")

    def test_return_without_exhaustion_uses_reopen(self):
        self.accept_tests()
        self.refuse(expected="composer-2.5", review=1, attempt=1, launch=1)
        self.stage = "TESTS"
        self.restart(1, "--return-from-implementation", "1", "--issue", "F1",
                     "--owner-approved", error=True)
        self.assertEqual(self.queue("reserve", "--reopen")["attempt"], 2)

    def test_fresh_launch_after_six_keeps_audit_and_has_its_own_six(self):
        key = f"{self.task.name}:TESTS"
        for i in range(1, 7):
            result = self.refuse(expected="composer-2.5" if i <= 3 else "grok",
                                 review=i, attempt=i, launch=1)
        self.assertEqual((result["action"], result["last_review"]), ("escalate", 6))
        old_history = self.queue("state")["history"][key]
        old_files = {p: p.read_bytes() for p in
                     (self.cwd / self.media / "0000/tests/reviews").glob("*.md")}
        self.queue("reserve", error=True)
        self.queue("reserve", "--reopen", error=True)
        self.restart(5, error=True)
        self.queue("new-launch", "--after-review", "6", error=True)
        self.assertEqual(self.restart(6)["route"]["executor"], "composer-2.5")
        self.assertIsNone(self.queue("state")["reviewer"])
        for i in range(1, 7):
            if i == 4:
                self.restart(6)  # Повтор доставки поручения, не новый бюджет.
                self.assertEqual(self.queue("state")["reviewer"], "independent-2")
                self.assertEqual(self.queue("route")["executor"], "grok")
            result = self.refuse(expected="composer-2.5" if i <= 3 else "grok",
                                 review=6+i, attempt=i, launch=2)
        self.assertEqual((result["action"], result["completed"], result["last_review"]),
                         ("escalate", 6, 12))
        self.restart(6)
        self.queue("reserve", error=True)
        state = self.queue("state")
        self.assertEqual(state["routes"]["TESTS"]["action"], "escalate")
        self.assertEqual(state["history"][key][:6], old_history)
        self.assertEqual([v["issues"] for v in state["history"][key]],
                         [[f"F{i}"] for i in range(1, 13)])
        self.assertEqual(old_files, {p: p.read_bytes() for p in old_files})
        self.restart(12)
        self.assertIsNone(self.queue("state")["reviewer"])
        self.restart(6, error=True)  # повтор от ещё более старого запуска
        self.assertEqual((self.queue("route")["launch"], self.queue("route")["review"]), (3, 13))

    def test_new_launch_after_three_starts_composer_without_erasing_open_issues(self):
        for i in range(1, 4):
            self.refuse(expected="composer-2.5", review=i, attempt=i, launch=1)
        self.assertEqual(self.queue("route")["executor"], "grok")
        started = self.restart(3)
        self.assertEqual(started["previous_open_issues"], ["F3"])
        self.assertEqual(self.queue("state")["open_issues"][self.task.name + ":TESTS"], ["F3"])
        self.assertEqual(self.queue("reserve"), self.queue("reserve"))
        self.assertEqual((self.queue("route")["attempt"], self.queue("route")["review"]), (1, 4))

    def test_new_launch_requires_fresh_reviewer_then_resumes_same_id(self):
        self.refuse(expected="composer-2.5", review=1, attempt=1, launch=1)
        self.restart(1)
        self.reserve()
        self.register()
        self.report(False)
        self.queue("record", "--reviewer", "independent", "--issue", "F2", error=True)
        self.queue("record", "--reviewer", "fresh", "--issue", "F2")
        self.restart(1)
        self.assertEqual(self.queue("state")["reviewer"], "fresh")
        self.reserve()
        self.register()
        self.report(False)
        self.queue("record", "--reviewer", "other", "--issue", "F3", error=True)
        self.queue("record", "--reviewer", "fresh", "--issue", "F3")

    def test_restart_rejects_pending_and_unregistered_reports(self):
        self.refuse(expected="composer-2.5", review=1, attempt=1, launch=1)
        self.reserve()
        self.restart(1, error=True)
        self.register()
        self.report(False)
        self.restart(2, error=True)
        self.queue("record", "--reviewer", "independent", "--issue", "F2")
        self.plan = self.queue("route")
        self.report(False)  # Нельзя принять непроведённую сводку через --adopt-history.
        self.restart(3, "--adopt-history", error=True)
        self.assertNotIn("launches", self.queue("state"))

    def test_legacy_misassigned_failures_are_explicitly_archived_not_accepted(self):
        for i in range(1, 7):
            report = self.media / f"grok-0000-tests-{i:02d}.md"
            self.write(report, "Verdict: CHANGES_REQUIRED\nExecutor: composer-2.5\n")
        self.assertEqual(len(self.queue("route")["issues"]), 3)
        self.restart(6, error=True)
        started = self.restart(6, "--adopt-history")
        self.assertEqual(len(started["previous_route_issues"]), 3)
        self.assertEqual(self.queue("route")["executor"], "composer-2.5")
        self.reserve()
        self.assertEqual((self.number, self.plan["attempt"]), (7, 1))
        self.register()
        self.report(version=self.manifest("preview"))
        self.queue("record", "--reviewer", "independent")
        self.manifest("save")
        self.assertEqual(json.loads(self.cli("test_manifest.py", "check", "--task",
                                            self.task))["review"], 7)
        self.restart(7, error=True)  # Актуальный PASS не перезапускается.
        self.stage = "IMPLEMENTATION"
        self.reserve()
        self.accept_implementation()
        self.queue("close")
        self.assertIn("grok-0000-tests-07.md", (self.cwd / self.task).read_text())
        self.assertIn("grok-0000-implementation-01.md", (self.cwd / self.task).read_text())
        self.write(report, "Verdict: PASS\nExecutor: composer-2.5\n")
        self.queue("close", error=True)  # Архивные хеши по-прежнему проверяются.

    def test_restarted_implementation_preserves_and_enforces_frozen_tests(self):
        self.accept_tests()
        approved = (self.cwd / self.media / "0000/tests/manifest.json").read_bytes()
        for i in range(1, 5):
            self.refuse(expected="composer-2.5" if i <= 3 else "grok",
                        review=i, attempt=i, launch=1)
        self.restart(4)
        self.assertEqual(self.queue("state")["routes"]["TESTS"]["action"], "verify_pass")
        self.write("test/input", "changed")
        self.queue("reserve", error=True)
        self.write("test/input", "a")
        self.reserve()
        self.assertEqual((self.number, self.plan["attempt"], self.plan["executor"]),
                         (5, 1, "composer-2.5"))
        self.accept_implementation(reviewer="independent-2")
        self.queue("close")
        self.assertEqual((self.cwd / self.media / "0000/tests/manifest.json").read_bytes(), approved)

    def test_previous_manifest_is_neither_fresh_acceptance_nor_overwritten(self):
        self.accept_tests()  # TESTS PASS № 1
        original = self.media / "0000/tests/manifest.json"
        old_bytes = (self.cwd / original).read_bytes()
        self.reserve()
        self.queue("return-tests", "--reason", "новый контрпример")
        self.stage = "TESTS"
        self.reserve("--reopen")
        self.register()
        self.report(False)
        self.queue("record", "--reviewer", "independent", "--issue", "test-gap")
        self.restart(2)
        self.cli("test_manifest.py", "check", "--task", self.task, error=True)
        self.cli("test_manifest.py", "save", "--task", self.task, "--review", "1",
                 "--include", "test/input", error=True)
        self.stage = "IMPLEMENTATION"
        self.queue("reserve", error=True)
        self.stage = "TESTS"
        self.reserve()
        self.assertEqual((self.number, self.plan["attempt"]), (3, 1))
        self.register()
        self.report(version=self.manifest("preview"))
        self.queue("record", "--reviewer", "independent-2")
        self.cli("test_manifest.py", "check", "--task", self.task, error=True)  # до save
        self.manifest("save")
        info = json.loads(self.cli("test_manifest.py", "check", "--task", self.task))
        self.assertEqual((info["review"], info["manifest"]),
                         (3, str(original.with_name("manifest-launch-02.json"))))
        self.assertEqual((self.cwd / original).read_bytes(), old_bytes)
        self.stage = "IMPLEMENTATION"
        self.reserve()

    def test_early_switch_does_not_carry_into_second_launch(self):
        for i in range(1, 6):
            end = self.refuse(expected="composer-2.5" if i <= 2 else "grok",
                              attempt=i, review=i, launch=1, stalled=i == 3)
        self.assertEqual((end["action"], end["limit"]), ("escalate", 5))
        self.restart(5)
        self.queue("route", "--stalled", error=True)
        for i in range(1, 4):
            self.refuse(expected="composer-2.5", review=5 + i, attempt=i, launch=2)
        self.assertEqual((self.queue("route")["executor"], self.queue("route")["limit"]), ("grok", 6))

    def test_upgrade_does_not_replace_registered_assignment_without_launch_fields(self):
        self.refuse(expected="composer-2.5", review=1, attempt=1, launch=1)
        self.reserve()
        registered = self.register()
        path = self.media / "queue/state.json"
        data = json.loads((self.cwd / path).read_bytes())
        for field in ("attempt", "launch", "last_review"):
            del data["active"][field]
        self.write(path, json.dumps(data))  # реальный формат активного назначения до изменения
        self.assertEqual(self.queue("reserve"), registered)
        self.restart(1, error=True)
        self.report(False)
        self.queue("record", "--reviewer", "independent", "--issue", "older")
        self.assertEqual((self.queue("route")["review"], self.queue("route")["attempt"]), (3, 3))

    def test_legacy_migration_requires_explicit_history(self):
        self.plan = self.queue("route")
        self.report(False)
        self.queue("reserve", error=True)
        self.reserve("--adopt-history")
        self.assertEqual(self.number, 2)
        self.assertTrue(self.queue("state")["history"]["0000-demo.md:TESTS"][0]["legacy"])

    def test_shared_plan_and_green_rejects_skipped(self):
        step = self.task.with_name("0100-tests.md")
        self.write(step, "---\ntype: subtask\nstatus: planned\nparent: ./0000-demo.md\n---\n")
        self.write(self.task, (self.cwd / self.task).read_text() + "- [ ] [План](./0100-tests.md)\n")
        self.accept_tests()
        self.cli("task_status.py", "done", "--path", step, "--stage", "TESTS")
        self.assertIn("[x] [План]", (self.cwd / self.task).read_text())
        self.reserve()
        proof = self.evidence()
        data = json.loads((self.cwd / proof).read_text())
        self.write(proof, json.dumps(dict(data, skipped=1)))
        self.queue("register", "--model", "composer-2.5", "--agent", "dev", "--green", proof, error=True)

    def test_change_reviewer_requires_reason_and_independence(self):
        self.accept_tests()
        self.queue("replace-reviewer", "--reviewer", "new", error=True)
        self.queue("replace-reviewer", "--reviewer", "dev", "--reason", "lost", error=True)
        self.queue("replace-reviewer", "--reviewer", "new", "--reason", "lost")
        self.reserve()
        self.queue("register", "--model", "composer-2.5", "--agent", "independent", error=True)
        self.assertEqual(self.queue("state")["reviewer"], "new")

    def test_missing_green_and_untracked_review(self):
        self.accept_tests()
        self.reserve()
        self.register()
        self.report()
        self.queue("record", "--reviewer", "independent", error=True)
        self.queue("close", error=True)
        self.cli("task_status.py", "done", "--path", self.task, error=True)

    def test_resume_after_report_before_record(self):
        self.reserve()
        self.register()
        self.report(False)
        self.queue("reserve", error=True)
        self.assertEqual(self.queue("state")["active"]["review"], 1)
        self.queue("record", "--reviewer", "independent", "--issue", "A")
        self.queue("record", "--reviewer", "independent", "--issue", "A", error=True)
        self.reserve()
        self.assertEqual(self.number, 2)
        self.assertEqual(self.queue("state")["open_issues"]["0000-demo.md:TESTS"], ["A"])

    def test_early_switch_and_terminal_refusal_survive_restart(self):
        for i in range(1, 6):
            self.reserve(*(["--stalled"] if i == 3 else []))
            expected = "grok" if i >= 3 else "composer-2.5"
            self.assertEqual(self.plan["executor"], expected)
            self.queue("register", "--agent", "worker-" + expected, "--model", expected)
            self.report(False)
            result = self.queue("record", "--reviewer", "independent", "--issue", "A")
        self.assertEqual(result["action"], "escalate")
        self.queue("reserve", error=True)
        self.assertEqual(self.queue("state")["routes"]["TESTS"]["limit"], 5)

    def test_resume_and_no_unregistered_review(self):
        self.reserve()
        self.assertEqual(self.queue("reserve"), self.plan)
        self.manifest("preview", error=True)
        self.queue("register", "--model", "grok", "--agent", "dev", error=True)
        self.register()
        self.assertEqual(self.queue("state")["active"]["agent"], "dev")
        self.report(False)
        self.queue("record", "--reviewer", "dev", "--issue", "F1", error=True)
        self.queue("record", "--reviewer", "independent", "--issue", "F1")
        self.assertEqual(next(iter(self.queue("state")["history"].values()))[0]["issues"], ["F1"])
        self.queue("record", "--reviewer", "independent", "--issue", "F1", error=True)
        self.write(self.plan["report"], "Verdict: PASS\nExecutor: composer-2.5\n")
        self.queue("reserve", "--reopen", error=True)

    def test_requires_pass_fresh_manifest_green_and_same_reviewer(self):
        self.stage = "IMPLEMENTATION"
        self.queue("reserve", error=True)
        self.stage = "TESTS"
        self.accept_tests()
        self.queue("close", error=True)
        self.write("test/input", "changed")
        self.queue("reserve", error=True)
        self.write("test/input", "a")
        self.reserve()
        self.queue("register", "--model", "composer-2.5", "--agent", "independent", error=True)
        self.queue("register", "--model", "composer-2.5", "--agent", "dev", "--green", "missing", error=True)
        self.register("--green", self.evidence())
        self.report()
        self.queue("record", "--reviewer", "other", error=True)
        self.queue("record", "--reviewer", "independent")
        self.write(self.proof.parent / "run.log", "changed")
        self.queue("close", error=True)
        self.write(self.proof.parent / "run.log", "ok")
        self.write("test/input", "b")
        self.queue("close", error=True)
        self.write("test/input", "a")
        self.queue("close")
        text = (self.cwd / self.task).read_text()
        self.assertIn("status: done", text)
        self.assertIn("grok-0000-implementation-01.md", text)

    def test_pending_pass_requires_matching_green_and_unchanged_report(self):
        self.accept_tests()
        self.reserve()
        self.register()
        proof = self.evidence()
        self.report()
        args = ("--agent", "dev", "--model", self.plan["executor"], "--green", proof)
        info = json.loads((self.cwd / proof).read_text())
        info.update(stage=self.stage, attempt=1, manifestSha256=self.plan["manifest"])
        for bad in (dict(attempt=2), dict(manifestSha256="other"), dict(stage="TESTS")):
            self.write(proof, json.dumps({**info, **bad}))
            self.queue("register", *args, error=True)
        self.write(proof, json.dumps(info))
        self.queue("register", *args)
        self.queue("register", *args, error=True)
        self.report(False)
        self.queue("record", "--reviewer", "independent", "--issue", "changed", error=True)
        self.report()
        self.queue("record", "--reviewer", "independent")
        self.queue("close")

    def test_separate_fixup_updates_parent_and_links(self):
        root = self.task
        self.task = root.with_name("0101-fix.md")
        self.write(root, (self.cwd / root).read_text() + "- [ ] [Fix](./0101-fix.md)\n")
        self.write(self.task, "---\ntype: fix-up\nparent: ./0000-demo.md\nstatus: planned\n---\n")
        self.accept_tests()
        self.reserve()
        self.cli("task_status.py", "done", "--path", self.task, error=True)
        self.accept_implementation()
        self.queue("close")
        self.assertIn("status: done", (self.cwd / self.task).read_text())
        text = (self.cwd / root).read_text()
        self.assertIn("status: in-progress", text)
        self.assertIn("- [x] [Fix]", text)
        self.assertIn("grok-0101-tests-01.md", text)

    def test_common_step_and_architecture_gate(self):
        step = self.task.with_name("0300-step.md")
        decision = self.task.with_name("0200-before.md")
        text = (self.cwd / self.task).read_text() + (
            "- [ ] **Остановка** [допуск](./0200-before.md#решение)\n"
            "- [ ] [Шаг](./0300-step.md)\n")
        self.write(self.task, text)
        self.write(step, "---\ntype: subtask\nstatus: planned\nparent: ./0000-demo.md\n---\n")
        self.accept_tests()
        self.reserve()
        self.cli("task_status.py", "in-progress", "--path", step, "--with-parent", error=True)
        self.write(self.task, text.replace("[ ] **", "[x] **"))
        self.write(decision, "# Решение\n")
        self.cli("task_status.py", "in-progress", "--path", step, error=True)
        self.write(decision, "Architecture: APPROVED v1 accepted\n")
        self.cli("task_status.py", "in-progress", "--path", step, "--with-parent")
        self.cli("task_status.py", "done", "--path", step, error=True)
        self.cli("task_status.py", "done", "--path", step, "--green", self.evidence())
        self.assertIn("[x] [Шаг]", (self.cwd / self.task).read_text())
        self.accept_implementation()
        self.write(decision, "Architecture: APPROVED v2 changed\n")
        self.queue("close", error=True)
        self.write(decision, "Architecture: APPROVED v1 accepted\n")
        self.queue("close")

    def test_return_to_tests_preserves_index(self):
        self.accept_tests()
        self.reserve()
        self.queue("return-tests", "--reason", "coverage")
        self.queue("reserve", error=True)
        self.stage = "TESTS"
        self.reserve("--reopen")
        self.assertEqual(self.number, 2)

    def test_strict_epic_task_cli_protocol(self):
        epic_dir = Path(".cursor/tasks/9999-epic-_-wf-strict-cli")
        task_dir = epic_dir / "0001-task-_-strict-sample"
        self.task = task_dir / "0000-strict.md"
        self.media = task_dir / "media"
        self.write(epic_dir / "0000-strict-epic.md", "---\ntype: epic\nstatus: in-progress\n---\n# Strict epic\n")
        self.write(
            self.task,
            "---\n"
            "type: task\n"
            "status: planned\n"
            "workflow: STRICT\n"
            f"parent: ../0000-strict-epic.md\n"
            "---\n"
            "# Strict sample\n"
            "- [ ] [0100](./0100-tests.md)\n",
        )
        self.write(task_dir / "0100-tests.md", "---\ntype: subtask\nstatus: planned\nparent: ./0000-strict.md\n---\n# Tests\n")
        self.write(task_dir / "0200-core.md", "---\ntype: subtask\nstatus: planned\nparent: ./0000-strict.md\n---\n# Core\n")
        self.write("test/input", "strict-base\n")
        self.stage = "TESTS"
        self.reserve()
        plan = self.plan
        self.assertTrue(plan.get("executor"), "reserve STRICT без executor")
        self.cli(
            "task_queue.py",
            "register",
            "--path",
            str(self.task),
            "--stage",
            "TESTS",
            "--review",
            str(self.number),
            "--agent",
            "short-cut",
            error=True,
        )
        self.register("--model", plan["executor"], "--agent", "executor-a")
        self.assertEqual(self.queue("state")["active"]["agent"], "executor-a")
        self.queue(
            "register",
            "--model",
            plan["executor"],
            "--agent",
            "executor-b",
            error=True,
        )
        manifest_sha = self.manifest("preview")
        self.report(passed=False)
        record_opts = ["--reviewer", "independent", "--manager", "owner", "--reviewer-model", "grok"]
        refused = self.queue("record", *record_opts, "--issue", "strict-miss")
        self.assertEqual(refused.get("verdict"), "CHANGES_REQUIRED")
        receipt_rel = refused["call"]["path"]
        self.assertTrue((self.cwd / receipt_rel).is_file(), "нет квитанции CHANGES_REQUIRED")
        self.queue("record", *record_opts, "--issue", "strict-miss", error=True)
        self.reserve()
        plan = self.plan
        self.register("--model", plan["executor"], "--agent", "executor-a")
        manifest_sha = self.manifest("preview")
        self.report(version=manifest_sha)
        self.queue("record", "--manager", "owner", "--reviewer", "owner", "--reviewer-model", "grok", error=True)
        self.queue("record", *record_opts, "--issue", "strict-miss", error=True)
        for missing in ("--reviewer", "--manager", "--reviewer-model"):
            partial = [x for x in record_opts if x != missing]
            self.queue("record", *partial, error=True)
        self.queue("register", "--model", plan["executor"], "--agent", "short-cut", error=True)
        report_path = self.cwd / self.plan["report"]
        original_report = report_path.read_text()
        report_path.write_text(original_report.replace("Executor: " + plan["executor"], "Executor: grok"))
        self.queue("record", *record_opts, error=True)
        report_path.write_text(original_report)
        recorded = self.queue("record", *record_opts)
        pass_receipt = recorded["call"]["path"]
        self.assertTrue((self.cwd / pass_receipt).is_file(), "нет квитанции PASS")
        saved_manifest = self.manifest("save")
        saved_receipt = (self.cwd / pass_receipt).read_bytes()
        (self.cwd / pass_receipt).unlink()
        self.cli("test_manifest.py", "check", "--task", str(self.task), error=True)
        (self.cwd / pass_receipt).write_bytes(saved_receipt)
        self.assertEqual(saved_manifest, manifest_sha)
        step0100 = task_dir / "0100-tests.md"
        self.cli(
            "task_status.py",
            "done",
            "--path",
            str(step0100),
            "--stage",
            "TESTS",
        )
        self.stage = "IMPLEMENTATION"
        self.reserve()
        green = self.evidence()
        info = json.loads((self.cwd / green).read_text())
        info.update(
            stage="IMPLEMENTATION",
            attempt=int(self.plan["attempt"]),
            manifestSha256=self.plan.get("manifest") or saved_manifest,
        )
        self.write(green, json.dumps(info))
        for drop in ("tests", "passed", "log"):
            bad = dict(info)
            bad.pop(drop, None)
            bad_rel = f"{self.media}/0000/implementation/logs/green-bad-{drop}.json"
            self.write(bad_rel, json.dumps(bad))
            self.queue(
                "register",
                "--model",
                self.plan["executor"],
                "--agent",
                f"impl-bad-{drop}",
                "--green",
                bad_rel,
                error=True,
            )
        self.register(
            "--model",
            self.plan["executor"],
            "--agent",
            "impl-ex",
            "--green",
            green,
        )
        self.queue(
            "register",
            "--model",
            self.plan["executor"],
            "--agent",
            "impl-ex-2",
            "--green",
            green,
            error=True,
        )
        self.report()
        self.queue("record", *record_opts)
        subprocess.run(["git", "-C", str(self.cwd), "init"], check=True, capture_output=True)
        subprocess.run(["git", "-C", str(self.cwd), "add", "-A"], check=True, capture_output=True)
        subprocess.run(
            ["git", "-C", str(self.cwd), "commit", "-m", "strict-pre-close", "--no-gpg-sign"],
            check=True,
            capture_output=True,
        )
        pre_close = subprocess.run(
            ["git", "-C", str(self.cwd), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        self.cli(
            "test_manifest.py",
            "check-commit",
            "--task",
            str(self.task),
            "--commit",
            pre_close,
            error=True,
        )
        self.queue("close")
        text = (self.cwd / self.task).read_text()
        self.assertIn("status: done", text)
        subprocess.run(["git", "-C", str(self.cwd), "add", "-A"], check=True, capture_output=True)
        subprocess.run(
            ["git", "-C", str(self.cwd), "commit", "-m", "strict-epic-close", "--no-gpg-sign"],
            check=True,
            capture_output=True,
        )
        commit = subprocess.run(
            ["git", "-C", str(self.cwd), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        check_out = self.cli(
            "test_manifest.py",
            "check-commit",
            "--task",
            str(self.task),
            "--commit",
            commit,
        )
        self.assertIn("historical_ok", check_out)
        self.write("test/input", "strict-changed\n")
        subprocess.run(["git", "-C", str(self.cwd), "add", "-A"], check=True, capture_output=True)
        subprocess.run(
            ["git", "-C", str(self.cwd), "commit", "-m", "strict-changed-inputs", "--no-gpg-sign"],
            check=True,
            capture_output=True,
        )
        changed = subprocess.run(
            ["git", "-C", str(self.cwd), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        self.cli(
            "test_manifest.py",
            "check-commit",
            "--task",
            str(self.task),
            "--commit",
            changed,
            error=True,
        )
