import os
import sys
from unittest.mock import patch

from support import CLI, ID, Project


class Status(Project):
    def test_preserve_and_preview(self):
        for path in [self.task, self.epic]:
            path.write_bytes(path.read_bytes().rstrip().replace(b"\n", b"\r\n"))
        before = self.snapshot()
        self.call("status", ID, "blocked", "--dry-run")
        self.assertEqual(before, self.snapshot())
        self.call("status", ID, "blocked")
        self.assertEqual(self.epic.read_bytes(), before[self.epic])
        new = self.task.read_bytes()
        self.assertNotIn(b"2020-01-01", new)
        self.assertEqual(new.split(b"\r\n")[4:], before[self.task].split(b"\r\n")[4:])
        self.assertEqual(self.call("context", ID)["status"], "blocked")

    def test_parent_integrity(self):
        self.task.write_text(self.task.read_text().replace("../0000-abc.md", "../0000-other.md"))
        before = self.snapshot()
        self.call("status", ID, "planned", ok=False)
        self.assertEqual(before, self.snapshot())

    def test_duplicate_map_row(self):
        self.epic.write_text(self.epic.read_text() * 1 + self.epic.read_text().splitlines(True)[-1])
        self.call("status", ID, "blocked", ok=False)

    def test_rollback_second_write(self):
        sys.path.insert(0, str(CLI.parent))
        from lib.status import change
        from lib.tasks import load
        sys.path.pop(0)
        self.evidence()
        before = self.snapshot()
        prev = os.getcwd()
        os.chdir(self.root)
        self.addCleanup(os.chdir, prev)
        replace = os.replace
        calls = []

        def inject(src, dst):
            calls.append(dst)
            if len(calls) == 2:
                raise OSError("injected")
            replace(src, dst)

        with patch("os.replace", side_effect=inject), self.assertRaisesRegex(OSError, "injected"):
            change(load(ID), "done", False)
        self.assertGreaterEqual(len(calls), 2)
        self.assertEqual(before, self.snapshot())

    def test_done_and_reopen(self):
        self.evidence()
        self.call("status", ID, "done")
        self.assertIn("[x] [0012.", self.epic.read_text())
        self.assertIn("<!-- важное -->", self.epic.read_text())
        before = self.snapshot()
        self.call("status", ID, "done")
        self.assertEqual(before, self.snapshot())
        self.green.unlink()
        self.refuse()
        self.call("status", ID, "in-progress")
        self.assertIn("[ ] [0012.", self.epic.read_text())

    def test_example_outside_map(self):
        before = self.epic.read_text()
        example = before.splitlines(True)[-1]
        self.epic.write_text(before.replace("## Карта задач", example + "\n## Карта задач"))
        self.evidence()
        self.call("status", ID, "done")
        header, rows = self.epic.read_text().split("## Карта задач")
        self.assertIn(example, header)
        self.assertIn("[x] [0012.", rows)
