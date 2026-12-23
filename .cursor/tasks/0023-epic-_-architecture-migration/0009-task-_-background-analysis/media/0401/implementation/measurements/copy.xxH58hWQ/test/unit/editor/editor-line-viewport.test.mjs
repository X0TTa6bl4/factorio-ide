import assert from "node:assert/strict";
import test from "node:test";
import {
  EDITOR_LINE_BUFFER,
  cumulativeLineHeight,
  lineIndexAtScroll,
  unionMeasureSpan,
  visibleLogicalLines,
} from "../../../ui/scripts/editor-line-viewport.js";

test("visibleLogicalLines ограничивает диапазон буфером", () => {
  const unit = 20;
  const frame = visibleLogicalLines({
    scrollTop: 200,
    clientHeight: 400,
    lineCount: 200,
    rows: null,
    unit,
    buffer: 4,
  });
  assert.ok(frame.from <= 200 / unit);
  assert.ok(frame.to >= (200 + 400) / unit - 1);
  assert.ok(frame.to - frame.from + 1 <= 400 / unit + 2 * 4 + 4);
  assert.equal(frame.topPad, frame.from * unit);
  assert.equal(frame.bottomPad, (199 - frame.to) * unit);
});

test("lineIndexAtScroll и высоты переноса согласованы", () => {
  const unit = 10;
  const rows = [
    { height: 10, segments: [], newline: true },
    { height: 30, segments: [], newline: true },
    { height: 10, segments: [], newline: false },
  ];
  assert.equal(lineIndexAtScroll(rows, unit, 3, 0), 0);
  assert.equal(lineIndexAtScroll(rows, unit, 3, 25), 1);
  assert.equal(cumulativeLineHeight(rows, unit, 0, 3), 50);
});

test("unionMeasureSpan расширяет правку видимым окном", () => {
  const visible = { from: 20, to: 45 };
  assert.deepEqual(unionMeasureSpan({ from: 30, to: 30 }, visible), { from: 20, to: 45, lineDelta: undefined });
  assert.deepEqual(unionMeasureSpan({ from: 0, to: -1, lineDelta: 1 }, visible), { from: 20, to: 45, lineDelta: 1 });
  assert.deepEqual(unionMeasureSpan(null, visible), { from: 20, to: 45 });
});

test("буфер по умолчанию предсказуем", () => {
  assert.ok(EDITOR_LINE_BUFFER >= 8);
});