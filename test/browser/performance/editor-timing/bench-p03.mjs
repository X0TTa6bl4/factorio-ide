#!/usr/bin/env node
/** Воспроизводимый P03: чистый formatEventSource на вложенном сценарии. */

import { formatEventSource, inspectEventSource } from "../../../../src/event-editing.js";
import {
  NESTED_EVENT_BENCH_GROUPS,
  eventNestedBenchSource,
  nestedBenchLineCounts,
} from "./nested-event-source.mjs";
import { lineCount } from "./fixtures.mjs";
import { measurePureEvents } from "./pure-timing.mjs";

const REPS = 10;
const CARET_AT = 0;

function benchLabel(groups) {
  const source = eventNestedBenchSource(groups);
  const lines = lineCount(source);
  const result = measurePureEvents(source, REPS);
  return { groups, lines, formatMs: result.format };
}

function idempotencyAndDiagnostics(groups) {
  const source = eventNestedBenchSource(groups);
  const caret = { start: source.length >> 1, end: source.length >> 1 };
  const once = formatEventSource(source, caret);
  const twice = formatEventSource(once.text, { start: once.start, end: once.end });
  const diag = inspectEventSource(once.text);
  return {
    changed: once.text !== source,
    idempotent: twice.text === once.text && twice.start === once.start && twice.end === once.end,
    diagnostics: diag.diagnostics?.length ?? 0,
  };
}

console.log("P03 nested bench line map", JSON.stringify(nestedBenchLineCounts()));
for (const [, groups] of Object.entries(NESTED_EVENT_BENCH_GROUPS)) {
  const row = benchLabel(groups);
  console.log("P03", JSON.stringify({ ...row, formatMs: row.formatMs }));
}
const quality = idempotencyAndDiagnostics(NESTED_EVENT_BENCH_GROUPS.medium);
console.log("P03 quality", JSON.stringify(quality));