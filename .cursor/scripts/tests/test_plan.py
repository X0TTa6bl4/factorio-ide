import json

from support import ID, Project, doc, sha


class Plan(Project):
    def setUp(self):
        super().setUp()
        self.policy = self.root / "policy.js"
        self.policy.write_text("A")
        self.task.write_text(self.task.read_text().replace("files: src", "files: src, policy.js")
                             .replace("checks: unit", "checks: unit, graph"))
        self.rules = self.media / "brief/checks.json"
        self.put(self.rules, {"unit": ["policy.js"]})

    def accepted(self, legacy=False):
        self.evidence()
        record = json.loads(self.green.read_text())
        record["results"].append(dict(self.result, id="graph"))
        if not legacy:
            record["checkRevisions"] = self.call("plan", ID)["checkRevisions"]
        self.put(self.green, record)
        self.put(self.last, dict(self.review, greenSha256=sha(self.green.read_bytes())))
        self.call("check", ID)

    def test_only_proven_independent_check_is_reusable(self):
        self.assertEqual(self.call("plan", ID)["tests"], "required")
        self.accepted()
        self.assertEqual(self.call("plan", ID)["run"], [])
        self.policy.write_text("B")
        before = self.snapshot()
        planned = self.call("plan", ID)
        self.assertEqual(planned["tests"], "current")
        self.assertEqual(planned["reuse"], ["unit"])
        self.assertEqual(planned["run"], ["graph"])
        self.assertEqual(before, self.snapshot())
        self.refuse()
        (self.root / "src/lib").write_text("v2")
        self.assertEqual(self.call("plan", ID)["reuse"], [])
        (self.root / "tests.py").write_text("v2")
        self.assertEqual(self.call("plan", ID)["tests"], "required")

    def test_missing_invalid_or_unreviewed_proof(self):
        self.accepted(legacy=True)
        self.assertEqual(self.call("plan", ID)["run"], [])
        self.policy.write_text("B")
        self.assertEqual(self.call("plan", ID)["reuse"], [])
        self.accepted()
        (self.impl / "unit.log").write_text("changed")
        self.assertEqual(self.call("plan", ID)["reuse"], [])
        self.accepted()
        self.put(self.last, dict(json.loads(self.last.read_text()), verdict="FAIL", open=["A"]))
        self.assertEqual(self.call("plan", ID)["reuse"], [])

    def test_explicit_files_only(self):
        self.accepted()
        for files in (["tests.py"], ["src"], ["unknown"], ["../policy.js"], [], ["policy.js"] * 2):
            self.put(self.rules, {"unit": files})
            self.call("plan", ID, ok=False)
        self.put(self.rules, {"other": ["policy.js"]})
        self.call("plan", ID, ok=False)
        self.rules.unlink()
        self.refuse()
        self.policy.unlink()
        self.assertFalse(self.call("plan", ID)["reuse"])

    def test_subtask_inputs_are_preserved(self):
        self.task.write_text(self.task.read_text()+"\n## План\n- [ ] [0100](./0100-test.md)\n")
        child = self.task.parent / "0100-test.md"
        child.write_text(doc("subtask", "parent: ./0000-foo.md\nfiles: tests.py\nchecks: control\n"))
        first = self.call("plan", ID)["checkRevisions"]
        child.write_text(child.read_text() + "\nДругое условие\n")
        after = self.call("plan", ID)["checkRevisions"]
        self.assertNotEqual(first["unit"], after["unit"])
