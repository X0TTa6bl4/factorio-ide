from support import ID, Project, doc


class Context(Project):
    def test_order_and_read_only(self):
        nxt = self.epic.parent / "0003-task-_-other/0000-other.md"
        nxt.parent.mkdir()
        nxt.write_text(doc("task", "parent: ../0000-abc.md\npredecessor: ../0012-task-_-foo/0000-foo.md\n"))
        self.epic.write_text(self.epic.read_text() + "- [ ] [0003](./0003-task-_-other/0000-other.md)\n")
        self.evidence()
        before = self.snapshot()
        data = self.call("context", ID)
        self.assertEqual(data, self.call("context", ID))
        self.assertEqual(data["next"], "0091/0003")
        self.assertEqual(self.call("context", data["next"])["predecessor"], ID)
        self.assertEqual(data["checks"], ["unit"])
        self.assertEqual(data["tests"], ["tests.py"])
        self.assertEqual(data["reviews"]["implementation"][0]["attempt"], 1)
        self.assertEqual(data["status"], "in-progress")
        self.assertTrue(data["path"].endswith("0000-foo.md"))
        self.assertNotIn("assignment", data)
        self.assertEqual(before, self.snapshot())

    def test_ambiguous_or_unsafe(self):
        for key in ["../0091", "0091/12", ID + "/0000", "/0091", "0091/0013"]:
            self.call("context", key, ok=False)
        (self.epic.parent / "0012-task-_-duplicate").mkdir()
        self.call("context", ID, ok=False)

    def test_no_unsafe_input(self):
        old = self.task.read_text()
        (self.root / "link").symlink_to(self.root / "src")
        for value in ("../src", "/etc/passwd", "link/lib", ".git"):
            self.task.write_text(old.replace("files: src", "files: " + value))
            self.call("context", ID, ok=False)

    def test_missing_sources_do_not_block_preparation(self):
        (self.root / "src/lib").unlink()
        self.assertFalse(self.call("context", ID)["revision"])
        self.refuse()
