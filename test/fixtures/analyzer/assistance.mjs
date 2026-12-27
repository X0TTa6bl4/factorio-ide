import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Catalog } from "../../../src/catalog/index.js";
import { ok, openProject, revision, analyze, assertValid, assertFault } from "./helpers.mjs";
import { load, apply, deliver, start } from "./topology.mjs";
import { home } from "./program.mjs";

export const arithmetic = ["SUM", "SUB", "MUL", "DIV", "MOD", "POW", "SHL", "SHR", "AND", "OR", "XOR"];
export const comparisons = ["GT", "LT", "EQ", "GTE", "LTE", "NEQ"];
export const defaults = { formats: {} };
export const count = (path) => "Constant(signals:[{signal:" + path + ",constant:1}])";

export function marked(sample) {
  const position = sample.indexOf("▶");
  assert.ok(position >= 0 && position === sample.lastIndexOf("▶"), sample);
  return { text: sample.replace("▶", ""), position };
}

export function scope({ snapshot: { projectId, sessionId } }, kind = "configuration", sectionId = "s1") {
  return { projectId, sessionId, sectionId, kind };
}

export function documentOf(chain, kind = "configuration", sectionId = "s1") {
  const doc = chain.snapshot.documents.find((d) => d.sectionId === sectionId && d.kind === kind);
  assert.ok(doc);
  return doc;
}

export function cursor(chain, position, localSeq = 0, kind, sectionId) {
  return { ...scope(chain, kind, sectionId), ...documentOf(chain, kind, sectionId),
    position, localSeq, requestId: randomUUID() };
}

export async function accepted(pending, name) {
  assert.equal(ok(await pending, name), null, name);
}

export async function publish(chain) {
  const analysis = await analyze(chain.analyzer, chain, true);
  assertValid(analysis);
  return analysis;
}

export async function index(chain, analysis) {
  const packet = analysis
    ? { ...revision(analysis), analysisId: analysis.analysisId, symbols: structuredClone(analysis.symbols) }
    : { ...revision(chain.snapshot), analysisId: null };
  await accepted(chain.assistant.index(packet), "index");
}

export async function attach(chain, analysis) {
  const api = await import("../../../src/analyzer/index.js");
  assert.equal(typeof api.createAssistant, "function", "Отсутствует createAssistant");
  chain.assistant = ok(api.createAssistant({ catalog: chain.catalog }), "createAssistant");
  await accepted(chain.assistant.snapshot(structuredClone(chain.snapshot)), "snapshot");
  if (analysis) await index(chain, analysis);
  return chain;
}

export async function local(text, kind = "configuration") {
  const section = kind === "events" ? home(text, "") : home("", text);
  return attach(await start([section]));
}

// CP-08 меняет только статусы в свежих копиях настоящих входных файлов.
export async function profileChain(profile, fallback) {
  const chain = await openProject(profile);
  if (fallback) {
    const root = new URL("../../../", import.meta.url);
    chain.catalog = ok(await Catalog.open(profile, async (file) => {
      const data = JSON.parse(await readFile(new URL(file, root), "utf8"));
      if (file.endsWith("/base.json")) {
        const row = data.rows.find((r) => r.prototypeId === "item/iron-plate");
        row.label.ru.status = "unresolved";
        if (fallback === "id") row.label.en.status = "unresolved";
      }
      return data;
    }), "Catalog.open CP-08");
    chain.facts = ok(chain.catalog.getEngineData(), "getEngineData");
  }
  chain.analyzer = await load(chain);
  return chain;
}

export async function input(chain, localSeq, edits, kind, sectionId) {
  await accepted(chain.assistant.input({ ...scope(chain, kind, sectionId), ...documentOf(chain, kind, sectionId),
    localSeq, edits }), "input " + localSeq);
}

export async function complete(chain, at, analysisId = null) {
  const items = ok(await chain.assistant.complete(at, analysisId), "complete");
  assert.ok(Array.isArray(items));
  const keys = new Set();
  for (const item of items) {
    assert.deepEqual(Object.keys(item).sort(), ["caret", "category", "key", "label", "replace"]);
    assert.ok(typeof item.key === "string" && item.key.length > 0);
    assert.equal(typeof item.label, "string");
    assert.ok(Array.isArray(item.category) && item.category.every((id) => typeof id === "string" && id.length));
    assert.ok(!keys.has(item.key), "Повтор " + item.key);
    keys.add(item.key);
  }
  return items;
}

export function one(items, key) {
  const rows = items.filter((s) => s.key === key);
  assert.equal(rows.length, 1, key + " среди " + items.map((s) => s.key).join(", "));
  return rows[0];
}

export function absent(items, ...keys) {
  assert.deepEqual(items.filter((s) => keys.includes(s.key)), []);
}

export function editText(text, edits) {
  assert.ok(Array.isArray(edits));
  let result = "";
  let offset = 0;
  for (const edit of edits) {
    assert.deepEqual(Object.keys(edit).sort(), ["from", "insert", "to"]);
    const { from, to, insert } = edit;
    assert.ok(Number.isSafeInteger(from) && Number.isSafeInteger(to));
    assert.ok(offset <= from && from <= to && to <= text.length);
    assert.ok(text.slice(0, from).isWellFormed() && text.slice(to).isWellFormed());
    assert.equal(typeof insert, "string");
    result += text.slice(offset, from) + insert;
    offset = to;
  }
  return result + text.slice(offset);
}

// Никаких исправлений или дополнений Edit. Проверяется весь результат с кареткой.
export function inserted(text, item, expected) {
  const visible = editText(text, [item.replace]);
  assert.deepEqual({ text: visible, position: item.caret }, marked(expected));
}

export async function highlight(chain, at, text, from = 0, to = text.length) {
  const rows = ok(await chain.assistant.highlight(at, { from, to }), "highlight");
  assert.ok(Array.isArray(rows) && rows.length > 0);
  for (const { range, token } of rows) {
    assert.ok(typeof token === "string" && token.length > 0);
    assert.ok(Number.isSafeInteger(range.from) && Number.isSafeInteger(range.to));
    assert.ok(from <= range.from && range.from < range.to && range.to <= to);
    assert.ok(text.slice(range.from, range.to).isWellFormed());
  }
  return rows;
}

export function tokenAt(rows, from, text) {
  const matches = rows.filter(({ range }) => range.from === from && range.to === from + text.length);
  assert.equal(matches.length, 1, text + " @" + from);
  return matches[0].token;
}

export async function format(chain, text, settings = defaults, kind = "configuration") {
  const at = cursor(chain, text.length, 0, kind);
  const edits = ok(await chain.assistant.format(at, settings), "format");
  const output = editText(text, edits);
  assert.notEqual(output, text);
  const accepted = apply(chain, { type: "text", patch: { ...documentOf(chain, kind), edits } });
  assert.equal(chain.snapshot.content.tree[0][kind], output);
  assert.deepEqual(accepted.documents, [{ sectionId: "s1", kind, documentRevision: 1 }]);
  await deliver(chain, accepted);
  await acceptedChange(chain, accepted);
  assert.deepEqual(ok(await chain.assistant.format(cursor(chain, output.length, 0, kind), settings), "второй format"), []);
  return output;
}

export async function acceptedChange(chain, packet) {
  await accepted(chain.assistant.change(structuredClone(packet)), "change");
}

export async function visibleAB(chain, revisionNumber) {
  const at = cursor(chain, 2, 2);
  assert.equal(at.documentRevision, revisionNumber);
  const rows = await highlight(chain, at, "AB");
  assert.equal(rows.length, 1);
  tokenAt(rows, 0, "AB");
  assertFault(await chain.assistant.highlight(at, { from: 0, to: 3 }), "invalid-input");
  assertFault(await chain.assistant.complete({ ...at, position: 3, requestId: randomUUID() }, null), "invalid-input");
}
