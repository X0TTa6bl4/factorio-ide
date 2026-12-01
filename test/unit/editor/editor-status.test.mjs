/** Сводка статуса: список с одной ошибки, без индикатора при успехе и остановке. */

import assert from "node:assert/strict";
import test from "node:test";
import { countLabel, presentDiagnostic, statusView, triggerView } from "../../../pages/editor-status.js";

test("countLabel склоняет число замечаний", () => {
  assert.equal(countLabel(1), "1 ошибка");
  assert.equal(countLabel(2), "2 ошибки");
  assert.equal(countLabel(5), "5 ошибок");
  assert.equal(countLabel(11), "11 ошибок");
  assert.equal(countLabel(21), "21 ошибка");
});

test("statusView открывает список с одной ошибки и молчит без них", () => {
  const ok = statusView({ text: "Constant({})", diagnostics: [] });
  assert.equal(ok.kind, "ok");
  assert.equal(ok.summary, "Код проверен");
  assert.equal(ok.list, false);
  assert.equal(ok.count, 0);
  assert.equal(ok.jump, false);

  const located = presentDiagnostic({
    code: "invalid-constant",
    message: "Значение не целое",
    range: { start: 1, end: 2 },
  }, "ab");
  assert.equal(located.line, 1);
  const one = statusView({
    text: "ab",
    diagnostics: [{ code: "invalid-constant", message: "Значение не целое", range: { start: 1, end: 2 } }],
  });
  assert.equal(one.kind, "error");
  assert.equal(one.list, true);
  assert.equal(one.count, 1);
  assert.equal(one.jump, true);
  assert.match(one.summary, /^Строка 1:/);
  assert.match(one.summary, /целым числом/);
  assert.equal(one.items[0].column, 2);
  assert.match(one.items[0].place, /Код/);
  assert.equal(one.items[0].sentence.includes("Исправьте это значение"), false);

  const bare = statusView({
    text: "ab",
    diagnostics: [{ code: "invalid-constant", message: "Значение не целое" }],
  });
  assert.equal(bare.list, true);
  assert.equal(bare.count, 1);
  assert.equal(bare.jump, false);
  assert.equal(bare.items[0].range, null);
  assert.equal(bare.summary.includes("Строка"), false);

  const many = statusView({
    text: "abcd",
    diagnostics: [
      { code: "invalid-name", message: "синяя сеть", range: { start: 0, end: 1 } },
      { code: "invalid-constant", message: "дробь", range: { start: 2, end: 3 } },
      { code: "unknown-path", message: "нет пути" },
    ],
  });
  assert.equal(many.kind, "errors");
  assert.equal(many.list, true);
  assert.equal(many.count, 3);
  assert.equal(many.summary, "3 ошибки");
  assert.equal(many.jump, true);
  assert.equal(many.items[2].range, null);
  assert.equal(triggerView(one).text, "");
  assert.match(triggerView(one).label, /^1 ошибка\. Строка 1:/);
  assert.equal(triggerView(many).text, "");
  assert.equal(triggerView(many).label, "3 ошибки");
  assert.equal(triggerView(ok).counted, false);
  assert.equal(triggerView(ok).text, "Код проверен");
  assert.equal(triggerView(ok).label, "Замечания");

  const stopped = statusView({ failed: true, playbackError: "Деление на ноль", diagnostics: [] });
  assert.equal(stopped.kind, "stopped");
  assert.equal(stopped.list, false);
  assert.equal(stopped.jump, false);
  assert.equal(stopped.count, 0);
  assert.equal(stopped.summary.includes("Строка"), false);
  assert.match(stopped.summary, /Деление на ноль/);
  assert.match(stopped.summary, /Остановлено/);

  const dirty = statusView({
    dirty: true,
    diagnostics: [{ code: "invalid-name", message: "старая", range: { start: 0, end: 1 } }],
  });
  assert.equal(dirty.kind, "dirty");
  assert.equal(dirty.list, false);
  assert.equal(dirty.count, 0);
  assert.equal(dirty.items.length, 0);
});
