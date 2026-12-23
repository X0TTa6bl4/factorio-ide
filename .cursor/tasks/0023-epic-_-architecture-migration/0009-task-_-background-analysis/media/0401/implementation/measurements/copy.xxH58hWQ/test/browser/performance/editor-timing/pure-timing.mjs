/** Замеры чистых функций без интерфейса редактора. */

import { analyzeBlocks } from "../../../../src/config-blocks.js";
import { checkConfiguration } from "../../../../src/config-check.js";
import { formatConfiguration } from "../../../../src/config-format.js";
import { parseConfiguration, tokenize } from "../../../../src/config-grammar.js";
import { formatEventSource } from "../../../../src/event-editing.js";
import { paintConfiguration, paintJavaScript } from "../../../../pages/code-paint.js";
import { lineCount } from "./fixtures.mjs";
import { timings } from "./stats.mjs";

function span(action) {
  const started = performance.now();
  action();
  return performance.now() - started;
}

export function measurePureCode(source, reps) {
  const caret = { start: source.length >> 1, end: source.length >> 1 };
  const checked = checkConfiguration(source);
  if (checked.diagnostics?.length) {
    throw new Error(`Схема не проходит проверку: ${checked.diagnostics[0].message}`);
  }
  const tasks = {
    tokenize: () => tokenize(source),
    parse: () => parseConfiguration(source, { tokens: checked.tokens }),
    blocks: () => analyzeBlocks(source, { tokens: checked.tokens }),
    check: () => checkConfiguration(source),
    format: () => formatConfiguration(source, caret, checked),
    syntaxColors: () => paintConfiguration(source),
  };
  const all = Object.fromEntries(Object.keys(tasks).map((key) => [key, []]));
  const warm = lineCount(source) >= 4800 ? 5 : 2;
  for (let index = -warm; index < reps; index += 1) {
    for (const [key, job] of Object.entries(tasks)) {
      const ms = span(job);
      if (index >= 0) all[key].push(ms);
    }
  }
  return Object.fromEntries(Object.entries(all).map(([key, values]) => [key, timings(values)]));
}

export function measurePureEvents(source, reps) {
  const caret = { start: source.length >> 1, end: source.length >> 1 };
  const tasks = {
    format: () => formatEventSource(source, caret),
    syntaxColors: () => paintJavaScript(source),
  };
  const all = Object.fromEntries(Object.keys(tasks).map((key) => [key, []]));
  const warm = lineCount(source) >= 4800 ? 5 : 2;
  for (let index = -warm; index < reps; index += 1) {
    for (const [key, job] of Object.entries(tasks)) {
      const ms = span(job);
      if (index >= 0) all[key].push(ms);
    }
  }
  return Object.fromEntries(Object.entries(all).map(([key, values]) => [key, timings(values)]));
}