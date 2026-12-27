import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { source } from "./program.mjs";

// Только синтаксис нативного модуля. Node --check не импортирует и не запускает его.
// Для наблюдения за таблицей EW пропускаем комментарии, строки остаются одним токеном.
function tokens(code) {
  return [...code.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n\r]*|\/\*[\s\S]*?\*\/|[\w$]+|=>|\S/g)]
    .filter(([word]) => !word.startsWith("//") && !word.startsWith("/*"));
}

function end(words, start, open, close) {
  assert.equal(words[start], open);
  let depth = 1;
  for (let i = start + 1; i < words.length; ++i) {
    if (words[i] === open) depth++;
    if (words[i] === close && --depth === 0) return i;
  }
  assert.fail("Не закрыт " + open);
}

function literal(word) {
  assert.match(word, /^(?:"[^"]*"|'[^']*')$/);
  return word.slice(1, -1);
}

// Сверяем объявления и прямые ссылки на функции как в EW, без вычисления выражений.
export function inspectNative(program) {
  const input = program.modules.map((m) => m.code).join("\n");
  const check = spawnSync(process.execPath, ["--input-type=module", "--check"], { input, encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
  const words = tokens(input).map(([word]) => word);
  for (const blocked of ["import", "eval", "Function", "globalThis", "async", "await", "yield"]) {
    assert.ok(!words.includes(blocked), blocked);
  }
  const functions = new Map();
  const rows = [];
  let exports = 0;
  for (let i = 0; i < words.length;) {
    if (words[i] === ";") { i++; continue; }
    if (words[i] === "function") {
      const name = words[i + 1];
      const body = end(words, i + 2, "(", ")") + 1;
      const last = end(words, body, "{", "}");
      functions.set(name, { params: words.slice(i + 3, body - 1), body: words.slice(body + 1, last) });
      i = last + 1;
      continue;
    }
    assert.deepEqual(words.slice(i, i + 5), ["export", "const", "events", "=", "["]);
    exports++;
    i += 5;
    while (words[i] !== "]") {
      assert.equal(words[i++], "{");
      const row = {};
      while (words[i] !== "}") {
        const key = words[i++].replace(/^["']|["']$/g, "");
        assert.ok(["entry", "deviceId", "init", "main"].includes(key) && !Object.hasOwn(row, key));
        assert.equal(words[i++], ":");
        const value = words[i++];
        row[key] = key === "entry" || key === "deviceId" ? literal(value) : value;
        if (words[i] !== "}") assert.equal(words[i++], ",");
      }
      rows.push(row);
      i++;
      if (words[i] !== "]") assert.equal(words[i++], ",");
    }
    i++;
  }
  assert.equal(exports, 1);
  assert.deepEqual(rows.map(({ entry, deviceId }) => [entry, deviceId]),
    program.entries.map(({ entry, deviceId }) => [entry, deviceId]));
  const phases = rows.map(({ init, main }) => {
    for (const name of [init, main]) {
      assert.ok(functions.has(name), "Нет синхронной функции " + name);
      assert.deepEqual(functions.get(name).params, ["ctx"]);
    }
    return { init: functions.get(init).body.join(" "), main: functions.get(main).body.join(" ") };
  });
  return { functions, phases };
}

const charge = ["ctx", ".", "charge", "(", ")"];
function paid(words, i) {
  assert.deepEqual(words.slice(i, i + charge.length), charge, "Списание до действия");
}

// Проверяем точку входа в каждое тело, а не суммарное число строк charge.
export function checkBudget({ functions }, loops, handlers) {
  const observed = [];
  let callbacks = 0;
  for (const { body } of functions.values()) {
    paid(body, 0);
    for (const [i, word] of body.entries()) {
      if (word === "=>") {
        assert.equal(body[i + 1], "{");
        paid(body, i + 2);
        paid(body, i + 2 + charge.length + 1); // элемент и вызов обработчика
        callbacks++;
      }
      if (word === "do" || word === "for" || word === "while") {
        const open = word === "do" ? i + 1 : end(body, i + 1, "(", ")") + 1;
        if (word === "while" && body[open] === ";") continue; // конец do…while
        paid(body, open + Number(body[open] === "{"));
        observed.push(word);
      }
    }
  }
  assert.equal(callbacks, handlers);
  for (const loop of loops) assert.ok(observed.includes(loop), loop);
}

function range(text, { from, to }) {
  assert.ok(Number.isSafeInteger(from) && Number.isSafeInteger(to));
  assert.ok(0 <= from && from < to && to <= text.length);
  assert.ok(text.slice(from, to).isWellFormed(), "граница UTF-16");
}

export function checkMap(snapshot, program) {
  assert.deepEqual(program.modules.map((m) => m.sectionId),
    snapshot.content.tree.filter((s) => s.events).map((s) => s.id));
  for (const { code, map } of program.modules) {
    for (const { generated, original } of map) {
      range(code, generated);
      const { sectionId, kind, documentRevision } = original;
      assert.equal(kind, "events");
      const doc = snapshot.documents.find((d) => d.kind === kind && d.sectionId === sectionId);
      assert.deepEqual(doc, { sectionId, kind, documentRevision });
      range(snapshot.content.tree.find((s) => s.id === sectionId).events, original);
    }
  }
}

// Ищем место действия независимо от map. Как у EventWorker, первый покрывающий
// полуинтервал должен вернуть именно исходное выражение, включая закрывающую скобку.
export function mappedWrite(snapshot, program, expression, sectionId) {
  const expected = source(snapshot, expression, 0, sectionId);
  const found = [];
  for (const { code, map } of program.modules) {
    const words = tokens(code);
    for (const [i, match] of words.entries()) {
      if (match[0] !== "set" || words[i - 1]?.[0] !== "." || words[i + 1]?.[0] !== "(") continue;
      const row = map.find(({ generated }) => generated.from <= match.index && match.index < generated.to);
      assert.ok(row, "Нет карты для set");
      assert.deepEqual(row.original, expected);
      const text = snapshot.content.tree.find((s) => s.id === sectionId).events;
      assert.equal(text.slice(row.original.from, row.original.to), expression);
      found.push(row);
    }
  }
  assert.ok(found.length > 0, "Нет записи set в нативном коде");
  return found[0];
}
