import json

from support import ID, Project, doc


class BriefTests(Project):
    def setUp(self):
        super().setUp()
        self.spec = self.root / ".cursor/docs/domain.md"
        self.spec.parent.mkdir()
        self.spec.write_text('# Обзор\n\n<a id="rule-001"></a>\n### Право → Вход\n'
                             'Граница [ссылка](missing.md)\n\n```md\n## Пример\n```\n'
                             '### Чужой раздел\nНе нужно\n')
        self.epic.write_text(self.epic.read_text() + '\n## Наследуемый контекст\n'
                             '- [Правило](../../docs/domain.md#rule-001)\n')
        self.task.write_text(self.task.read_text() + '\n## План\n'
                             '- [ ] [0100. TESTS](./0100-tests.md)\n'
                             '- [ ] [0200. Код](./0200-code.md)\n'
                             '- [ ] [0300. Стык](./0300-end.md)\n'
                             '\n## Наследуемый контекст\n- [Ещё раз](../../../docs/domain.md#право--вход)\n'
                             '- [Договор](#контракт)\n\n## Контракт\nОбщие условия\n')
        for name in ('0100-tests', '0200-code', '0300-end'):
            (self.task.parent / (name + '.md')).write_text(doc(
                "subtask", "parent: 0000-foo.md\nworkflow: STANDARD\nfiles: src\nchecks: unit\n",
                "- [x] " + name))
        self.step = self.task.parent / "0200-code.md"
        self.step.write_text(self.step.read_text() + '\n## Контекст шага\n'
                             '- [Проверка](./0100-tests.md#критерии-приёмки)\n')

    def test_inherits_in_order_once_without_writes_or_recursion(self):
        before = self.snapshot()
        data = self.call("brief", ID + "/0200")
        self.assertEqual(data, self.call("brief", ID + "/0200"))
        self.assertEqual(before, self.snapshot())
        parts = data["parts"]
        self.assertEqual([p["owner"] for p in parts], ["0091", ID, ID + "/0200", ID + "/0200"])
        self.assertIn("## Пример", parts[0]["text"])
        self.assertNotIn("Не нужно", parts[0]["text"])
        self.assertIn("Общие условия", parts[1]["text"])
        self.assertIn("0100-tests", parts[2]["text"])
        self.assertIn("0200-code", parts[3]["text"])
        self.assertEqual(data["items"][-1]["checks"], ["unit"])

    def test_stages_and_delta(self):
        tests = self.call("brief", ID, "--stage", "tests")
        code = self.call("brief", ID, "--stage", "implementation")
        self.assertEqual([i["id"] for i in tests["items"]], [ID, ID + "/0100"])
        self.assertEqual([i["id"] for i in code["items"]], [ID, ID + "/0200", ID + "/0300"])
        self.assertEqual(sum(p["text"].count("Общие условия") for p in code["parts"]), 1)
        known = [arg for p in code["parts"] for arg in ("--known", p["sha256"])]
        again = self.call("brief", ID, "--stage", "implementation", *known)
        self.assertFalse(any("text" in p for p in again["parts"]))
        self.spec.write_text(self.spec.read_text().replace("Граница", "Новая граница"))
        delta = self.call("brief", ID, "--stage", "implementation", *known)
        self.assertEqual(sum("text" in p for p in delta["parts"]), 1)
        self.assertNotEqual(code["briefSha256"], delta["briefSha256"])
        self.call("brief", ID + "/0100", "--stage", "tests", ok=False)

    def test_repeat_packet(self):
        command = ("brief", ID, "--stage", "tests")
        full = self.call(*command)
        previous = json.dumps(full)
        repeat = self.call(*command, "--since-stdin", stdin=previous)
        self.assertEqual(repeat["briefSha256"], full["briefSha256"])
        self.assertFalse(any("text" in part for part in repeat["parts"]))
        self.assertEqual(repeat["removed"], [])
        self.spec.write_text(self.spec.read_text().replace("Граница", "Изменение"))
        delta = self.call(*command, "--since-stdin", stdin=json.dumps(repeat))
        self.assertEqual(sum("text" in p for p in delta["parts"]), 1)
        self.assertEqual(delta["briefSha256"], self.call(*command)["briefSha256"])
        self.task.write_text(self.task.read_text().replace("- [Договор](#контракт)\n", ""))
        self.assertEqual(self.call(*command, "--since-stdin", stdin=previous)["removed"], [])
        self.epic.write_text(self.epic.read_text().split("## Наследуемый контекст")[0])
        self.task.write_text(self.task.read_text().split("## Наследуемый контекст")[0])
        removed = self.call(*command, "--since-stdin", stdin=previous)["removed"]
        self.assertTrue(any(p["anchor"] == "rule-001" for p in removed))
        for bad in (dict(full, id="other"), dict(full, stage="implementation"), dict(full, parts=[]),
                    dict(full, parts=[{}]), []):
            self.call(*command, "--since-stdin", stdin=json.dumps(bad), ok=False)

    def test_bad_declaration_missing_or_ambiguous_fragment(self):
        original = self.epic.read_text()
        for target in ("#unknown", "/etc/hosts", "../../../../x.md", "https://example.org/a.md",
                       "../../docs/missing.md#x", "../../docs/domain.md", "../x.json", "../media/log.md#x"):
            with self.subTest(target=target):
                self.epic.write_text(original.replace("../../docs/domain.md#rule-001", target))
                self.assertIn(self.epic.name, self.call("brief", ID, ok=False))
        self.epic.write_text(original + "пропущена ссылка\n")
        self.call("brief", ID, ok=False)
        self.epic.write_text(original)
        self.spec.write_text(self.spec.read_text() + "### Право → Вход\nДругая версия\n")
        self.assertIn("право--вход", self.call("brief", ID, ok=False))

    def test_symlink_rejected(self):
        self.spec.rename(self.spec.with_name("other.md"))
        self.spec.symlink_to("other.md")
        self.call("brief", ID, ok=False)

    def test_existing_assignment_keeps_revision(self):
        key = ID + "/0300"
        before = self.call("context", key)
        links = self.task.parent / "media/0300/brief/links.md"
        links.parent.mkdir(parents=True)
        links.write_text("## Контекст шага\n- [Кейсы](../../../0100-tests.md#критерии-приёмки)\n")
        data = self.call("brief", key)
        self.assertIn("0100-tests", data["parts"][-2]["text"])
        self.assertEqual(before, self.call("context", key))
        links.write_text("## Опечатка\n")
        self.call("brief", key, ok=False)

    def test_partial_review_history_and_missing_inputs(self):
        for number, opened, resolved in [("01", ["A", "B"], []), ("02", ["C"], ["B"])]:
            self.put(self.media / ("tests/reviews/" + number + ".json"),
                     dict(verdict="FAIL", revision="old", open=opened, resolved=resolved))
        (self.root / "tests.py").unlink()
        data = self.call("brief", ID, "--stage", "tests")
        self.assertIsNone(data["items"][0]["testsRevision"])
        self.assertEqual(data["items"][0]["reviews"]["tests"]["open"], ["A", "C"])

    def test_standard_and_legacy(self):
        self.task.write_text(self.task.read_text().replace("STRICT", "STANDARD"))
        self.epic.write_text(self.epic.read_text().split("## Наследуемый контекст")[0])
        data = self.call("brief", ID, "--stage", "implementation")
        self.assertEqual(data["unconfigured"], ["0091"])
        self.assertEqual(len(data["items"]), 4)
        self.call("brief", ID, "--stage", "tests", ok=False)
        self.call("brief", ID, "--known", "partial", ok=False)

    def test_joint_review_still_requires_every_step(self):
        self.evidence(ID + "/0100", self.task.parent / "media/0100")
        self.put(self.last, dict(self.review, executor="composer-tests", reviewer="astra-tests"))
        tests = self.call("context", ID)["testsRevision"]
        self.evidence()
        self.put(self.media / "tests/reviews/01.json",
                 dict(self.review, stage="tests", revision=tests,
                      executor="composer-tests", reviewer="astra-tests"))
        self.put(self.last, dict(self.review, executor="composer-code", reviewer="astra-code"))
        self.call("status", ID + "/0100", "done")
        for step in ("0200", "0300"):
            self.evidence(ID + "/" + step, self.task.parent / "media" / step)
            self.put(self.last, dict(self.review, executor="composer-code", reviewer="astra-code"))
        self.call("status", ID + "/0200", "done")
        self.call("check", ID, ok=False)
        self.call("status", ID + "/0300", "done")
        self.assertTrue(self.call("check", ID)["ok"])
        # Решение TESTS остаётся прежним после закрытия шагов.
        root = self.call("context", ID)
        self.assertEqual(root["testsRevision"], tests)
        self.assertEqual(root["reviews"]["tests"][0]["reviewer"], "astra-tests")
        self.assertEqual(root["status"], "in-progress")
