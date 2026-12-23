"""Маршрутизация и передача этапа без запуска агентов."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "task_queue.py"


class QueueTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.task = Path(".cursor/tasks/0009-task-_-demo/0000-demo.md")
        self.media = self.root / self.task.parent / "media"
        self.media.mkdir(parents=True)
        (self.root / self.task).write_text("---\nstatus: in-progress\n---\n")

    def cli(self, *args, code=0):
        result = subprocess.run(
            [sys.executable, "-B", str(SCRIPT), *args], cwd=self.root,
            capture_output=True, text=True, timeout=10,
        )
        self.assertEqual(result.returncode, code, result.stderr + result.stdout)
        return result.stdout

    def route(self, *args, stage="TESTS", code=0):
        out = self.cli("route", "--path", self.task, "--stage", stage, *args, code=code)
        return json.loads(out) if not code else None

    def finish(self, proposal, verdict="CHANGES_REQUIRED"):
        path = self.root / proposal["report"]
        path.parent.mkdir(parents=True, exist_ok=True)
        self.assertFalse(path.exists())
        path.write_text(f"Verdict: {verdict}\nExecutor: {proposal['executor']}\n")

    def test_three_plus_three_and_independent_stages(self):
        for index in range(1, 7):
            proposed = self.route()
            self.assertEqual(proposed, self.route())
            self.assertEqual(proposed["review"], index)
            self.assertEqual(proposed["executor"], "composer-2.5" if index <= 3 else "grok")
            self.finish(proposed)
        self.assertEqual(self.route()["action"], "escalate")
        self.assertEqual(self.route(stage="IMPLEMENTATION")["review"], 1)
        self.task = self.task.with_name("0400-step.md")
        (self.root / self.task).write_text("# Step")
        self.assertEqual(self.route()["review"], 1)

    def test_mixed_layout_continues_without_overwriting_or_double_counting(self):
        old = self.media / "grok-0000-tests-01.md"
        old.write_text("CHANGES_REQUIRED")
        proposed = self.route()
        self.assertEqual(self.root / proposed["report"],
                         self.media / "0000/tests/reviews/grok-0000-tests-02.md")
        self.assertFalse((self.media / "0000").exists())
        self.finish(proposed)
        self.assertEqual(self.route()["review"], 3)
        separate = self.route(stage="IMPLEMENTATION")
        self.assertEqual(self.root / separate["report"],
                         self.media / "0000/implementation/reviews/grok-0000-implementation-01.md")
        (self.media / "grok-0000-tests-02.md").write_text("PASS")
        self.route(code=2)

    def test_nested_symlink_rejected(self):
        (self.media / "0000").symlink_to(self.root, target_is_directory=True)
        self.route(code=2)

    def test_early_switch_survives_resume(self):
        self.route("--stalled", code=2)
        for _ in range(2):
            self.finish(self.route())
        self.assertEqual(self.route()["executor"], "composer-2.5")
        for index in range(3, 6):
            proposed = self.route("--stalled") if index == 3 else self.route()
            self.assertEqual(proposed["executor"], "grok")
            self.assertEqual(proposed["limit"], 5)
            self.finish(proposed)
        self.assertEqual(self.route()["action"], "escalate")

    def test_overrun_or_wrong_assignment_cannot_be_hidden_by_pass(self):
        for _ in range(6):
            self.finish(self.route())
        self.media.joinpath("grok-0000-tests-07.md").write_text("Verdict: PASS\nExecutor: grok\n")
        self.assertEqual(self.route()["action"], "escalate")
        self.media.joinpath("grok-0000-tests-07.md").unlink()
        self.media.joinpath("0000/tests/reviews/grok-0000-tests-06.md").write_text(
            "Verdict: PASS\nExecutor: composer-2.5\n")
        result = self.route()
        self.assertEqual(result["action"], "escalate")
        self.assertIn("06.md", result["issues"][0])

    def test_pass_then_reopen_keeps_count(self):
        for _ in range(2):
            self.finish(self.route())
        self.finish(self.route(), "PASS")
        self.assertEqual(self.route()["action"], "verify_pass")
        self.assertEqual(self.route("--reopen")["review"], 4)
        self.assertEqual(self.route("--reopen")["executor"], "grok")

    def test_legacy_overrun_stops_and_history_is_unchanged(self):
        for i in range(1, 13):
            path = self.media / f"grok-0000-tests-{i:02d}.md"
            path.write_text("- **Вердикт:** CHANGES_REQUIRED · предыдущий PASS утрачен")
        result = self.route()
        self.assertEqual((result["completed"], result["action"]), (12, "escalate"))
        self.assertEqual(len(list(self.media.iterdir())), 12)

    def test_incomplete_history_is_not_a_new_attempt(self):
        report = self.media / "grok-0000-tests-02.md"
        report.write_text("PASS")
        self.route(code=2)
        previous = self.media / "grok-0000-tests-01.md"
        for body in ("", "pending", "Verdict: PASS", "Verdict: PASS\nExecutor: grok\nVerdict: CHANGES_REQUIRED"):
            previous.write_text(body)
            self.route(code=2)

    def test_last_pass_precedes_escalation_and_new_work_cannot_reset_it(self):
        for _ in range(5):
            self.finish(self.route())
        self.finish(self.route(), "PASS")
        self.assertEqual(self.route()["action"], "verify_pass")
        self.assertEqual(self.route("--reopen")["action"], "escalate")

    def test_explicit_plan_cannot_be_bypassed_by_path(self):
        self.route("--plan", "plan.json", code=2)

    def test_prompt_is_scoped_to_one_stage(self):
        self.cli("prompt", "--path", self.task, code=2)
        prompt = self.cli("prompt", "--path", self.task, "--stage", "tests", "--branch", "demo")
        self.assertTrue(prompt.startswith("начинай делать 0009\n"))
        self.assertIn("TESTS", prompt)
        self.assertNotIn("IMPLEMENTATION", prompt)
        self.assertIn("media/0000/tests/", prompt)
        self.assertIn("Веди статусы и галочки", prompt)
        self.assertNotIn("оставь управляющему", prompt)
        self.assertFalse(list(self.media.iterdir()))


if __name__ == "__main__":
    unittest.main()
