from support import ID, Project, doc


class Lifecycle(Project):
    def test_task_and_epic(self):
        self.refuse()
        self.refuse("0091")
        self.evidence()
        self.call("status", ID, "done")
        self.refuse("0091")
        rev = self.call("context", "0091")["revision"]
        decision = self.epic.parent / "media/architecture/decision.json"
        self.put(decision, dict(id="0091", revision=rev, verdict="APPROVED",
                                approver="architect", summary="accepted"))
        self.call("status", "0091", "done")
        self.call("check", "0091")
        (self.root / "src/lib").write_text("v2")
        self.refuse("0091")
        self.evidence()
        self.refuse("0091")

    def test_step_without_closing_task(self):
        step = self.task.parent / "0100-prepare.md"
        key = ID + "/0100"
        self.task.write_text(self.task.read_text()+"\n## План\n\n- [ ] [0100](./0100-prepare.md)\n")
        step.write_text(doc("subtask","parent: ./0000-foo.md\nworkflow: STANDARD\n"
                            "files: tests.py\nchecks: unit\n"))
        self.evidence()
        self.refuse()
        self.evidence(key, self.task.parent / "media/0100")
        self.call("status", key, "done")
        self.assertIn("[x] [0100]", self.task.read_text())
        self.assertEqual(self.call("context", ID)["status"], "in-progress")
        self.evidence()
        self.call("status", ID, "done")
        step.write_text(step.read_text().replace("done", "cancelled"))
        self.refuse()

    def test_no_legacy_op_or_bypass(self):
        before = self.snapshot()
        for args in [("next",ID),("close",ID),("approve",ID),("status",ID,"done","--force"),
                     ("status",ID,"approved")]:
            self.call(*args, ok=False)
        self.assertEqual(before,self.snapshot())
