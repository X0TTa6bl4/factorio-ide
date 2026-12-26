from support import ID, Project, sha


class Check(Project):
    def test_missing_evidence(self):
        self.refuse()
        self.evidence()
        self.call("check", ID)
        for path in (self.last, self.green, self.media / "tests/reviews/01.json", self.impl / "unit.log"):
            data = path.read_bytes()
            path.unlink()
            self.refuse()
            path.write_bytes(data)

    def test_review(self):
        self.evidence()
        for patch in [dict(id="0091"), dict(stage="tests"), dict(verdict="FAIL"),
                      dict(open=["B1"]), dict(reviewer="a"), dict(reviewer=""),
                      dict(greenSha256="old"), dict(revision="old"), dict(summary="")]:
            self.put(self.last, {**self.review, **patch})
            self.refuse()

    def test_outstanding_finding_and_retry(self):
        self.evidence()
        self.put(self.last, dict(self.review, verdict="FAIL", open=["B1"]))
        second = self.last.with_name("02.json")
        self.put(second, self.review)
        self.refuse()
        self.put(second, dict(self.review, resolved=["B1"]))
        self.call("check", ID)
        self.last.unlink()
        self.refuse()

    def test_green_even_when_review_matches_file(self):
        self.evidence()
        for patch in [dict(exit=1),dict(exit=False),dict(tests=0, passed=0),dict(tests=2),
                      dict(skipped=1),dict(failed=1),dict(cancelled=1),dict(id="other"),
                      dict(log="../unit.log"),dict(sha256="0000")]:
            self.put(self.green, dict(id=ID, revision=self.review["revision"],
                                     results=[{**self.result, **patch}]))
            self.put(self.last, dict(self.review, greenSha256=sha(self.green.read_bytes())))
            self.refuse()

    def test_inputs(self):
        self.evidence()
        for path in (self.root / "src/lib", self.root / "tests.py", self.task, self.impl / "unit.log"):
            old = path.read_bytes()
            path.write_bytes(old + b"comment")
            self.refuse()
            path.write_bytes(old)
        self.task.write_text(self.task.read_text().replace("[x]", "[ ]"))
        self.refuse()

    def test_modes(self):
        old = self.task.read_text()
        for mode in ["STANDARD", "LIGHT", "unknown"]:
            self.task.write_text(old.replace("STRICT", mode).replace("tests: tests.py\n",""))
            if mode == "unknown":
                self.refuse()
                continue
            self.evidence()
            self.assertFalse((self.media / "tests").exists())
            self.call("check", ID)
            self.last.unlink()
            self.refuse()

    def test_separate_tests_review(self):
        self.evidence()
        path = self.media / "tests/reviews/01.json"
        tests = dict(self.review, stage="tests", revision=self.call("context", ID)["testsRevision"])
        for patch in [dict(verdict="FAIL"), dict(open=["issue"]), dict(reviewer="a"),
                      dict(revision="other"), dict(id="other"), dict(stage="implementation")]:
            self.put(path, {**tests, **patch})
            self.refuse()

    def test_foreign_green_rehashed(self):
        self.evidence()
        green = dict(id=ID, revision=self.review["revision"], results=[self.result])
        for patch in [dict(id="other"), dict(revision="stale"), dict(results=[self.result] * 2)]:
            self.put(self.green, {**green, **patch})
            self.put(self.last, dict(self.review, greenSha256=sha(self.green.read_bytes())))
            self.refuse()

    def test_duplicate_criteria_and_incomplete_checks(self):
        old = self.task.read_text()
        for extra in ("\n## Критерии приёмки\n- [ ] Открыт\n", "\n* [ ] Открыт\n"):
            self.task.write_text(old + extra)
            self.evidence()
            self.refuse()
