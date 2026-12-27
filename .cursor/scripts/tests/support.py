"""Изолированный проект. Процесс CLI получает только рабочий каталог стенда."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

CLI = Path(__file__).resolve().parents[1] / "workflow.py"
ID = "0091/0012"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def doc(kind, meta="", body="- [x] Проверено"):
    return ("---\ntype: " + kind + "\nstatus: in-progress\nupdated: 2020-01-01\n"
            + meta + "---\n# Задача\n\n## Критерии приёмки\n\n" + body + "\n")


class Project(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.tasks = self.root / ".cursor/tasks"
        self.epic = self.tasks / "0091-epic-_-abc/0000-abc.md"
        self.task = self.epic.parent / "0012-task-_-foo/0000-foo.md"
        self.task.parent.mkdir(parents=True)
        self.epic.write_text(doc("epic") + "\n## Карта задач\n\n"
                             "- [ ] [0012. Foo](./0012-task-_-foo/0000-foo.md) <!-- важное -->\n")
        self.task.write_text(doc("task", "parent: ../0000-abc.md\nworkflow: STRICT\n"
                                 "tests: tests.py\nfiles: src\nchecks: unit\n"))
        self.media = self.task.parent / "media/0000"
        self.impl = self.media / "implementation"
        (self.root / "src").mkdir()
        (self.root / "src/lib").write_text("v1")
        (self.root / "tests.py").write_text("v1")

    def snapshot(self):
        return {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}

    def call(self, *args, ok=True, stdin=None):
        p = subprocess.run([sys.executable, "-B", CLI, *args], cwd=self.root,
                           input=stdin, capture_output=True, text=True, timeout=10)
        self.assertEqual(p.returncode == 0, ok, (args, p.stdout, p.stderr))
        if not ok:
            self.assertNotIn("Traceback", p.stderr)
            return p.stderr
        return json.loads(p.stdout)

    def refuse(self, key=ID):
        before = self.snapshot()
        error = self.call("check", key, ok=False)
        for flags in [(), ("--dry-run",)]:
            self.assertEqual(self.call("status", key, "done", *flags, ok=False), error)
        self.assertEqual(before, self.snapshot())

    @staticmethod
    def put(path, data):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data))

    def evidence(self, key=ID, base=None):
        base = base or self.media
        facts = self.call("context", key)
        rev = facts["revision"]
        run = base / "implementation"
        log = b"unit ok\n"
        run.mkdir(parents=True, exist_ok=True)
        (run / "unit.log").write_bytes(log)
        self.result = dict(id="unit", exit=0, tests=1, passed=1, failed=0, skipped=0,
                           cancelled=0, log="unit.log", sha256=sha(log))
        self.green = run / "green.json"
        self.put(self.green, dict(id=key, revision=rev, results=[self.result]))
        self.review = dict(id=key, stage="implementation", revision=rev, verdict="PASS",
                           executor="a", reviewer="b", open=[], resolved=[], summary="ok",
                           greenSha256=sha(self.green.read_bytes()))
        self.last = run / "reviews/01.json"
        self.put(self.last, self.review)
        if facts.get("testsRevision"):
            self.put(base / "tests/reviews/01.json",
                     dict(self.review, stage="tests", revision=facts["testsRevision"]))
