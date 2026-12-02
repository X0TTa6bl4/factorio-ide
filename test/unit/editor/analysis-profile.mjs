/** Профиль 0007: токены, синтаксис, структура, проверка, установка и подсказки.

Пять прогревов и одиннадцать учётов. Медиана — средний элемент упорядоченной
выборки, p95 — последний элемент этой выборки из одиннадцати. Абсолютное время
не является порогом приёмки.
*/

import { Circuit, createConfigurationEditor } from "../../../src/index.js";
import { analyzeBlocks } from "../../../src/config-blocks.js";
import { checkConfiguration, configurationCheckCount, documentIndexCount } from "../../../src/config-check.js";
import { completionContext } from "../../../src/config-completion.js";
import { formatConfiguration } from "../../../src/config-format.js";
import { parseConfiguration, tokenize } from "../../../src/config-grammar.js";
import { constantsSource, environment, summarize } from "./revision-profile.mjs";

export const ANALYSIS_PROFILE = Object.freeze({
  warmup: 5,
  repetitions: 11,
  sizes: Object.freeze([200, 1000]),
  nestedDepths: Object.freeze([32, 128]),
  caretMoves: 40,
  ticks: 40,
});

export function nestedState(depth) {
  let value = "1";
  for (let index = 0; index < depth; index += 1) value = `{ level: ${value} }`;
  return `event clock = new EventCombinator({ state: ${value} })`;
}

function timed(samples, action) {
  const started = performance.now();
  const value = action();
  samples.push(performance.now() - started);
  return value;
}

async function timedAsync(samples, action) {
  const started = performance.now();
  const value = await action();
  samples.push(performance.now() - started);
  return value;
}

function measureCall(action) {
  const samples = [];
  for (let index = 0; index < ANALYSIS_PROFILE.warmup; index += 1) action();
  for (let index = 0; index < ANALYSIS_PROFILE.repetitions; index += 1) timed(samples, action);
  return stageSummary(samples);
}

async function measureAsync(action) {
  const samples = [];
  for (let index = 0; index < ANALYSIS_PROFILE.warmup; index += 1) await action();
  for (let index = 0; index < ANALYSIS_PROFILE.repetitions; index += 1) await timedAsync(samples, action);
  return summarize(samples);
}

function percent(samples) {
  const ordered = [...samples].sort((left, right) => left - right);
  return ordered[ordered.length - 1];
}

function stageSummary(samples) {
  const row = summarize(samples);
  return { ...row, p95: percent(samples) };
}

export function measureText(text, label) {
  const tokens = measureCall(() => tokenize(text));
  const syntax = measureCall(() => parseConfiguration(text));
  const structure = measureCall(() => analyzeBlocks(text));
  const beforeChecks = configurationCheckCount();
  const beforeIndex = documentIndexCount();
  const semantic = measureCall(() => checkConfiguration(text));
  const checks = configurationCheckCount() - beforeChecks;
  const indexes = documentIndexCount() - beforeIndex;
  const formatting = measureCall(() => formatConfiguration(text));
  const caret = Math.max(0, text.length - 2);
  const completion = measureCall(() => completionContext(text, caret));
  return {
    label,
    characters: text.length,
    tokens,
    syntax,
    structure,
    check: semantic,
    format: formatting,
    completion,
    checks,
    indexes,
    indexPerCheck: indexes == null || checks === 0 ? null : indexes / checks,
  };
}

export async function measureEditor(text, label) {
  const circuit = new Circuit();
  const editor = createConfigurationEditor({ text, circuit });
  const input = measureCall(() => {
    const next = `${editor.text}\n`;
    editor.replace(next);
    editor.undo();
  });
  const format = measureCall(() => {
    editor.format({ start: 0, end: 0 });
  });
  const caretSamples = [];
  for (let index = 0; index < ANALYSIS_PROFILE.caretMoves; index += 1) {
    const at = (index * 17) % Math.max(1, editor.text.length);
    timed(caretSamples, () => editor.suggestions({ offset: at, selectionEnd: at, revision: editor.revision }));
  }
  let tick = null;
  if (editor.canLaunch) {
    await editor.launch();
    const samples = [];
    for (let index = 0; index < ANALYSIS_PROFILE.warmup; index += 1) await editor.step();
    for (let index = 0; index < ANALYSIS_PROFILE.repetitions; index += 1) {
      await timedAsync(samples, () => editor.step());
    }
    tick = stageSummary(samples);
  }
  return {
    label,
    characters: text.length,
    input,
    format,
    caret: stageSummary(caretSamples),
    tick,
    revision: editor.revision,
  };
}

function heapUsed() {
  if (typeof global.gc === "function") global.gc();
  return process.memoryUsage().heapUsed;
}

export async function measureRetention(text) {
  const circuit = new Circuit();
  const editor = createConfigurationEditor({ text, circuit });
  const base = heapUsed();
  for (let index = 0; index < ANALYSIS_PROFILE.caretMoves; index += 1) {
    const at = (index * 13) % Math.max(1, text.length);
    editor.suggestions({ offset: at, selectionEnd: at, revision: editor.revision });
    editor.view();
  }
  const afterCaret = heapUsed();
  if (editor.canLaunch) {
    await editor.launch();
    for (let index = 0; index < ANALYSIS_PROFILE.ticks; index += 1) {
      await editor.step();
      editor.view();
    }
  }
  const afterTick = heapUsed();
  return {
    bytes: {
      base,
      afterCaret,
      afterTick,
      caretDelta: afterCaret - base,
      tickDelta: afterTick - afterCaret,
    },
  };
}

function printRow(name, row) {
  if (!row) return;
  const fields = ["tokens", "syntax", "structure", "check", "format", "completion", "input", "caret", "tick"];
  const parts = [`${name}`];
  for (const field of fields) {
    if (!row[field]) continue;
    parts.push(`${field} med ${row[field].median.toFixed(2)} p95 ${row[field].p95.toFixed(2)}`);
  }
  if (row.indexPerCheck != null) parts.push(`index/check ${row.indexPerCheck}`);
  console.log(parts.join(" | "));
}

async function main() {
  const rows = [];
  for (const size of ANALYSIS_PROFILE.sizes) {
    const text = constantsSource(size);
    const textRow = measureText(text, `constants-${size}`);
    const editorRow = await measureEditor(text, `editor-${size}`);
    rows.push({ text: textRow, editor: editorRow });
    printRow(textRow.label, textRow);
    printRow(editorRow.label, editorRow);
  }
  for (const depth of ANALYSIS_PROFILE.nestedDepths) {
    const text = nestedState(depth);
    const textRow = measureText(text, `nested-${depth}`);
    rows.push({ text: textRow });
    printRow(textRow.label, textRow);
  }
  const retention = await measureRetention(constantsSource(200));
  console.log(JSON.stringify({
    phase: process.argv.includes("--after") ? "after" : "before",
    env: environment(),
    gc: typeof global.gc === "function",
    profile: ANALYSIS_PROFILE,
    retention,
    rows,
  }));
}

const ranDirect = process.argv[1] && process.argv[1].endsWith("analysis-profile.mjs");
if (ranDirect) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
