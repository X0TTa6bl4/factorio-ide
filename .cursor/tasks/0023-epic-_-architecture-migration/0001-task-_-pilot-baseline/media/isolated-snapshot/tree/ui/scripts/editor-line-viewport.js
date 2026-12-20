/** Диапазон логических строк редактора для слоя подсветки и номеров. */

export const EDITOR_LINE_BUFFER = 12;

function finite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

export function lineHeightAt(rows, unit, index) {
  const row = rows?.[index];
  if (row && Number.isFinite(row.height) && row.height > 0) return row.height;
  return unit > 0 ? unit : 20;
}

export function cumulativeLineHeight(rows, unit, from, toExclusive) {
  const end = Math.max(from, toExclusive);
  let sum = 0;
  for (let index = from; index < end; index += 1) sum += lineHeightAt(rows, unit, index);
  return sum;
}

export function lineIndexAtScroll(rows, unit, lineCount, scrollY) {
  const count = Math.max(1, lineCount);
  if (scrollY <= 0) return 0;
  let acc = 0;
  for (let index = 0; index < count; index += 1) {
    const height = lineHeightAt(rows, unit, index);
    if (acc + height > scrollY) return index;
    acc += height;
  }
  return count - 1;
}

export function visibleLogicalLines({
  scrollTop = 0,
  clientHeight = 0,
  lineCount = 1,
  rows = null,
  unit = 20,
  buffer = EDITOR_LINE_BUFFER,
} = {}) {
  const count = Math.max(1, lineCount);
  const total = cumulativeLineHeight(rows, unit, 0, count);
  const view = Math.max(0, finite(clientHeight));
  const maxScroll = Math.max(0, total - view);
  const scroll = Math.max(0, Math.min(finite(scrollTop), maxScroll));
  let from = lineIndexAtScroll(rows, unit, count, scroll);
  let acc = cumulativeLineHeight(rows, unit, 0, from);
  const target = scroll + view;
  let to = from;
  while (to < count - 1 && acc < target) {
    acc += lineHeightAt(rows, unit, to);
    to += 1;
  }
  from = Math.max(0, from - buffer);
  to = Math.min(count - 1, to + buffer);
  return {
    from,
    to,
    topPad: cumulativeLineHeight(rows, unit, 0, from),
    bottomPad: cumulativeLineHeight(rows, unit, to + 1, count),
  };
}

export function unionMeasureSpan(span, visible) {
  if (!visible) return span;
  if (!span) return { from: visible.from, to: visible.to };
  if (span.from > span.to) return { from: visible.from, to: visible.to, lineDelta: span.lineDelta };
  return {
    from: Math.min(span.from, visible.from),
    to: Math.max(span.to, visible.to),
    lineDelta: span.lineDelta,
  };
}

export function lineStartOffsets(text) {
  const source = typeof text === "string" ? text : "";
  const starts = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source.charCodeAt(index) === 10) starts.push(index + 1);
  }
  return starts;
}