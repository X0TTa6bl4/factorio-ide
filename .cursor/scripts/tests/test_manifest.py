"""Проверки CLI на временном дереве без Git и настоящих задач."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "test_manifest.py"


class ManifestTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.task = ".cursor/tasks/0001-task-_-demo/0100-demo.md"
        self.media = (self.root / self.task).parent / "media"
        self.media.mkdir(parents=True)
        (self.root / self.task).write_text("# Demo")
        self.manifest = self.media / "0100/tests/manifest.json"
        self.inputs = ["--include", "test/unit", "--include", "fixtures/data set.json"]
        self.write("test/unit/case.test.mjs", "version 1")
        self.write("fixtures/data set.json", "{}")

    def write(self, name, text):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)

    def cli(self, action, *args, code=0):
        result = subprocess.run(
            [sys.executable, "-B", str(SCRIPT), action, "--task", self.task, *args],
            cwd=self.root, capture_output=True, text=True, timeout=10,
        )
        self.assertEqual(result.returncode, code, result.stderr + result.stdout)
        if code == 2:
            self.assertTrue(result.stderr)
            return
        return json.loads(result.stdout)

    def review(self, number=1):
        args = ["--review", str(number), *self.inputs]
        version = self.cli("preview", *args)["sha256"]
        self.write(self.media / f"0100/tests/reviews/grok-0100-tests-{number:02}.md", f"TESTS PASS SHA256={version}\n")
        return args

    def test_untracked_files_no_impact_from_outputs_and_read_only_check(self):
        args = self.review()
        self.assertFalse(self.manifest.exists())
        self.cli("save", *args)
        saved = self.manifest.read_bytes()
        self.write("src/product.js", "new")
        self.write(self.media / "grok-0100-implementation-01.md", "PASS")
        self.write(self.media / "measurements.json", "new")
        self.assertEqual(self.cli("check")["count"], 2)
        self.assertEqual(saved, self.manifest.read_bytes())

    def test_only_tests_plan_frontmatter_is_normalized(self):
        plan = str(Path(self.task).with_name("0100-tests.md"))
        fixture = "test/unit/0100-tests.md"
        base = "---\ntype: subtask\nstatus: in-progress\nupdated: 2026-12-20\n---\nstatus: done\n"
        self.write(plan, base)
        self.write(fixture, base)
        self.inputs.extend(["--include", plan])
        args = self.review()
        done = base.replace("in-progress", "done").replace("12-20", "12-24")
        self.write(plan, done)
        self.cli("save", *args)
        self.cli("check")
        self.write(fixture, done)
        self.assertEqual(self.cli("check", code=1)["changed"], [fixture])
        self.write(fixture, base)
        for changed in (done + "new", done.replace("subtask", "task"),
                        done.replace("updated:", "status: blocked\nupdated:"),
                        done.rstrip().removesuffix("done") + "blocked\n"):
            self.write(plan, changed)
            self.assertEqual(self.cli("check", code=1)["changed"], [plan])

    def test_changed_added_and_deleted_in_one_report(self):
        self.cli("save", *self.review())
        self.write("test/unit/case.test.mjs", "version 2")
        self.write("test/unit/new/added.test.mjs", "added")
        (self.root / "fixtures/data set.json").unlink()
        result = self.cli("check", code=1)
        self.assertEqual(result["changed"], ["test/unit/case.test.mjs"])
        self.assertEqual(result["added"], ["test/unit/new/added.test.mjs"])
        self.assertEqual(result["removed"], ["fixtures/data set.json"])

    def test_only_current_pass_can_save_the_reviewed_content(self):
        self.cli("save", "--review", "1", *self.inputs, code=2)
        args = self.review()
        self.write("test/unit/case.test.mjs", "changed during review")
        self.cli("save", *args, code=2)
        self.assertFalse(self.manifest.exists())
        self.cli("save", *self.review(2))
        self.write(self.media / "grok-0100-tests-03.md", "CHANGES_REQUIRED")
        self.cli("check", code=2)
        self.cli("save", "--review", "2", *self.inputs, code=2)
        self.cli("save", *self.review(4))
        self.assertEqual(self.cli("check")["review"], 4)

    def test_missing_or_altered_manifest_blocks_check(self):
        self.cli("check", code=2)
        self.cli("save", *self.review())
        data = json.loads(self.manifest.read_text())
        data["files"] = {}
        self.manifest.write_text(json.dumps(data))
        self.cli("check", code=2)

    def test_contradictory_review_and_wrong_scope_cannot_replace_approved_version(self):
        self.cli("save", *self.review())
        saved = self.manifest.read_bytes()
        args = self.review(2)
        self.cli("save", "--review", "2", "--include", "test/unit", code=2)
        report = self.media / "0100/tests/reviews/grok-0100-tests-02.md"
        self.write(report, "CHANGES_REQUIRED\n" + report.read_text())
        self.cli("save", *args, code=2)
        self.assertEqual(self.manifest.read_bytes(), saved)

    def test_root_step_and_fix_up_are_independent(self):
        for number in ("0000", "0100", "0101"):
            self.task = f".cursor/tasks/0001-task-_-demo/{number}-demo.md"
            self.write(self.task, "# Demo")
            for index in range(1, 6):
                self.write(self.media / f"grok-{number}-tests-{index:02}.md", "CHANGES_REQUIRED")
            args = ["--review", "6", *self.inputs]
            version = self.cli("preview", *args)["sha256"]
            self.write(self.media / f"grok-{number}-tests-06.md", f"TESTS PASS SHA256={version}\n")
            self.cli("save", *args)
            self.assertEqual(self.cli("check")["sha256"], version)
        self.assertEqual(len(list(self.media.glob("*/tests/manifest.json"))), 3)

    def test_preview_rejects_reuse_and_skips_but_allows_technical_retry(self):
        args = ["--review", "1", *self.inputs]
        self.assertEqual(self.cli("preview", *args), self.cli("preview", *args))
        self.write(self.media / "grok-0100-tests-01.md", "CHANGES_REQUIRED")
        for n in ("0", "1", "3"):
            self.cli("preview", "--review", n, *self.inputs, code=2)
        self.assertEqual(self.cli("preview", "--review", "2", *self.inputs)["review"], 2)

    def test_legacy_history_keeps_real_index(self):
        for index in range(1, 13):
            self.write(self.media / f"grok-0100-tests-{index:02}.md", "CHANGES_REQUIRED")
        self.cli("preview", "--review", "10", *self.inputs, code=2)
        self.cli("preview", "--review", "13", *self.inputs, code=2)
        self.write(self.media / "grok-0100-tests-13.md", "TESTS PASS SHA256=" + "0" * 64)
        self.cli("save", "--review", "13", *self.inputs, code=2)
        self.assertEqual(len(list(self.media.glob("grok-*.md"))), 13)
        self.assertFalse(self.manifest.exists())

    def test_check_legacy_then_save_new_without_changing_history(self):
        args = self.review()
        self.cli("save", *args)
        legacy = self.media / "0100-tests-manifest.json"
        old_review = self.media / "grok-0100-tests-01.md"
        self.manifest.rename(legacy)
        (self.manifest.parent / "reviews" / old_review.name).rename(old_review)
        original = legacy.read_bytes()
        self.assertEqual(self.cli("check")["manifest"], str(legacy.relative_to(self.root)))
        self.assertFalse(self.manifest.exists())
        saved = self.cli("save", *self.review(2))
        self.assertEqual(saved["manifest"], str(self.manifest.relative_to(self.root)))
        self.assertEqual(self.cli("check")["review"], 2)
        self.assertEqual(legacy.read_bytes(), original)
        self.assertTrue(old_review.exists())

    def test_nested_inputs_separate_from_reports_and_manifest(self):
        self.cli("save", *self.review())
        for entry in (self.manifest, self.manifest.parent, self.manifest.parent.parent,
                      self.manifest.parent / "reviews", next(self.manifest.parent.glob("reviews/*.md"))):
            self.cli("preview", "--review", "2", "--include", entry.relative_to(self.root), code=2)
        inputs = self.manifest.parent / "inputs"
        self.write(inputs / "case.json", "{}")
        self.assertEqual(self.cli("preview", "--review", "2", "--include",
                                  inputs.relative_to(self.root))["count"], 1)

    def test_copy_is_checked_during_review_and_afterwards(self):
        self.inputs.extend(["--copy-root", "copy"])
        self.write("copy/test/unit/case.test.mjs", "version 1")
        self.cli("preview", "--review", "1", *self.inputs, code=1)
        self.write("copy/fixtures/data set.json", "{}")
        self.cli("save", *self.review())
        self.write("copy/test/unit/case.test.mjs", "changed only in copy")
        result = self.cli("check", code=1)
        self.assertEqual(result["copy"]["changed"], ["test/unit/case.test.mjs"])
        self.assertEqual(result["changed"], [])

    def test_unsafe_or_missing_inputs_are_rejected(self):
        (self.root / "link").symlink_to(self.root / "test", target_is_directory=True)
        for entry in ("unknown", ".", "../outside", "link/unit", str(self.root), self.media.relative_to(self.root)):
            self.cli("preview", "--review", "1", "--include", str(entry), code=2)


if __name__ == "__main__":
    unittest.main()
