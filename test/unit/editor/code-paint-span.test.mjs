import assert from "node:assert/strict";
import test from "node:test";
import {
  changedLineSpan,
  gutterNumberWidth,
  normalizePaintSpan,
  paintConfiguration,
  paintConfigurationSpan,
} from "../../../pages/code-paint.js";

test("gutterNumberWidth растёт с длиной документа", () => {
  assert.equal(gutterNumberWidth(80), 2);
  assert.equal(gutterNumberWidth(500), 3);
  assert.equal(gutterNumberWidth(4800), 4);
});

test("paintConfigurationSpan перекрашивает только изменённую строку", () => {
  const prior = ["alpha", "beta", "gamma"].join("\n");
  const baseParts = paintConfiguration(prior, []);
  const next = ["alpha", "beta!", "gamma"].join("\n");
  const span = { from: 1, to: 1, lineDelta: 0 };
  const merged = paintConfigurationSpan(next, [], span, baseParts, prior, { globalNames: [] });
  assert.ok(merged);
  assert.equal(merged.map((part) => part.text).join(""), next);
  assert.deepEqual(
    merged.filter((part) => part.text.includes("alpha") && part.className),
    baseParts.filter((part) => part.text.includes("alpha") && part.className),
  );
});

test("paintConfigurationSpan учитывает вставку строки в начале", () => {
  const prior = ["line_0", "line_1"].join("\n");
  const baseParts = paintConfiguration(prior, []);
  const next = ["new", "line_0", "line_1"].join("\n");
  const span = { from: 0, to: 0, lineDelta: 1 };
  const merged = paintConfigurationSpan(next, [], span, baseParts, prior, { globalNames: [] });
  assert.ok(merged);
  assert.equal(merged.map((part) => part.text).join(""), next);
});

test("normalizePaintSpan разворачивает to: -1 при удалении строк", () => {
  const raw = changedLineSpan("a\nb\nx\nc", "a\nb\nc");
  assert.deepEqual(raw, { from: 0, to: -1, lineDelta: -1 });
  assert.deepEqual(normalizePaintSpan(raw, 2), { from: 0, to: 2, lineDelta: -1 });
  const prior = "a\nb\nx\nc";
  const next = "a\nb\nc";
  const baseParts = paintConfiguration(prior, []);
  const merged = paintConfigurationSpan(next, [], raw, baseParts, prior, { globalNames: [] });
  assert.ok(merged);
  assert.equal(merged.map((part) => part.text).join(""), next);
});