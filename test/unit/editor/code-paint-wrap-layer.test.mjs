import assert from "node:assert/strict";
import test from "node:test";

const ARG_LIMIT = 65_535;

function installDomStub() {
  const created = [];
  let seq = 0;
  const makeElement = (kind) => {
    const node = {
      kind,
      id: seq += 1,
      className: "",
      style: {},
      textContent: "",
      childNodes: [],
      replaceChildren(...args) {
        if (args.length > ARG_LIMIT) {
          throw new RangeError(`Слишком много аргументов: ${args.length}`);
        }
        this.childNodes = args.flatMap((arg) => (arg?.childNodes ? [...arg.childNodes] : [arg]));
      },
      append(child) {
        this.childNodes.push(child);
      },
    };
    created.push(node);
    return node;
  };
  globalThis.document = {
    createDocumentFragment() {
      return makeElement("fragment");
    },
    createElement(tag) {
      const node = makeElement(tag);
      node.tagName = String(tag).toUpperCase();
      return node;
    },
    createTextNode(text) {
      const node = makeElement("text");
      node.textContent = text;
      return node;
    },
  };
  return { created };
}

function syntheticLines(count) {
  const lines = [];
  let offset = 0;
  for (let index = 0; index < count; index += 1) {
    const text = `line_${index}`;
    lines.push({
      segments: [{ start: offset, end: offset + text.length }],
      height: 12,
      newline: index < count - 1,
    });
    offset += text.length + 1;
  }
  return lines;
}

function lineText(count) {
  return Array.from({ length: count }, (_, index) => `line_${index}`).join("\n");
}

test("renderWrapped передаёт слою один аргумент на большом числе строк", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const layer = document.createElement("pre");
  let replaceArgCount = -1;
  layer.replaceChildren = (...args) => {
    replaceArgCount = args.length;
    if (args.length > ARG_LIMIT) {
      throw new RangeError(`Слишком много аргументов: ${args.length}`);
    }
  };
  const count = 100_000;
  const text = lineText(count);
  const parts = [{ text, className: "" }];
  const lines = syntheticLines(count);
  const dom = codePaintWrapLayer.renderWrapped(layer, parts, lines, 12);
  assert.equal(replaceArgCount, 1);
  assert.equal(dom.length, count);
});

test("renderWrapped сохраняет порядок рядов и скрытых переводов", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const layer = document.createElement("pre");
  const attached = [];
  layer.replaceChildren = (...args) => {
    const root = args.length === 1 && args[0]?.childNodes ? args[0].childNodes : args;
    attached.push(...root);
  };
  const lines = syntheticLines(4);
  codePaintWrapLayer.renderWrapped(layer, [{ text: lineText(4), className: "" }], lines, 12);
  assert.equal(attached.length, 7);
  for (let index = 0; index < 4; index += 1) {
    assert.equal(attached[index * 2].className, "fl-editor__row");
    if (index < 3) assert.equal(attached[index * 2 + 1].className, "fl-editor__break");
  }
});

test("renderWrapped с окном рисует только видимые логические строки", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const layer = document.createElement("pre");
  let childCount = 0;
  layer.replaceChildren = (...args) => {
    const root = args.length === 1 && args[0]?.childNodes ? args[0].childNodes : args;
    childCount = root.length;
  };
  const count = 500;
  const lines = syntheticLines(count);
  const parts = [{ text: lineText(count), className: "" }];
  const viewport = { from: 40, to: 55, topPad: 480, bottomPad: 5328 };
  const out = codePaintWrapLayer.renderWrapped(layer, parts, lines, 12, null, null, viewport);
  assert.ok(childCount < 40, `ожидалось меньше узлов верхнего уровня, получено ${childCount}`);
  assert.equal(out.liveRows, 16);
  assert.equal(out.paintLines, 16);
  assert.equal(out.dom.length, count);
});

test("renderWrapped переиспользует узлы рядов при неизменной геометрии", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const layer = document.createElement("pre");
  layer.replaceChildren = () => {};
  const lines = syntheticLines(3);
  const parts = [{ text: lineText(3), className: "" }];
  const firstDom = codePaintWrapLayer.renderWrapped(layer, parts, lines, 12);
  const rowRefs = firstDom.map((entry) => entry.rows[0]);
  const secondDom = codePaintWrapLayer.renderWrapped(layer, parts, lines, 12, lines, firstDom);
  assert.deepEqual(secondDom.map((entry) => entry.rows[0]), rowRefs);
});

test("measureSource ограничивает textEnds числом уникальных строк", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = emptyWrapCache();
  for (let revision = 0; revision < 300; revision += 1) {
    codePaintWrapLayer.measureSource(`rev_${revision}`, probe, 12, cache);
    assert.equal(cache.textEnds.size, 1, `одна строка после rev_${revision}`);
  }
  const wide = Array.from({ length: 80 }, (_, index) => `unique_${index}`).join("\n");
  codePaintWrapLayer.measureSource(wide, probe, 12, cache);
  assert.equal(cache.textEnds.size, 80);
  codePaintWrapLayer.measureSource("other\nproject", probe, 12, cache);
  assert.equal(cache.textEnds.size, 2);
  const { WRAP_TEXT_HISTORY_MAX, WRAP_TEXT_HISTORY_WEIGHT_MAX } = await import("../../../pages/code-paint.js");
  assert.ok(cache.textHistory.entries.size <= WRAP_TEXT_HISTORY_MAX);
  assert.ok(cache.textHistory.weight <= WRAP_TEXT_HISTORY_WEIGHT_MAX);
});

test("measureSource мерит повторяющийся текст строки один раз за проход", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = emptyWrapCache();
  const repeated = ["same", "same", "same", "tail"].join("\n");
  codePaintWrapLayer.measureSource(repeated, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 2);
  assert.equal(cache.textEnds.size, 2);
  cache.lastMeasureCalls = 0;
  codePaintWrapLayer.measureSource(repeated, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 0);
});

test("measureSource сдвигает кэш без spread на большом тексте", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const count = 100_000;
  const cache = emptyWrapCache();
  const prior = lineText(count);
  codePaintWrapLayer.measureSource(prior, probe, 12, cache);
  assert.equal(cache.lines.length, count);
  const next = `\n${prior}`;
  codePaintWrapLayer.measureSource(next, probe, 12, cache, { from: 0, to: 0, lineDelta: 1 });
  assert.equal(cache.lines.length, count + 1);
  assert.equal(cache.lines[1].text, "line_0");
});

function emptyWrapCache() {
  return {
    lines: [], text: "", lastMeasureCalls: 0,
    textEnds: new Map(), textHistory: { entries: new Map(), weight: 0 },
  };
}

function sumTextHistoryWeight(archive, entryWeight) {
  let sum = 0;
  for (const [line, ends] of archive.entries) {
    sum += entryWeight(line, ends);
  }
  return sum;
}

function assertArchiveConsistent(archive, weightMax, entryWeight) {
  assert.ok(archive.weight <= weightMax);
  assert.equal(archive.weight, sumTextHistoryWeight(archive, entryWeight));
}

test("measureSource переиспользует историю при чередовании двух документов", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = emptyWrapCache();
  const docA = Array.from({ length: 600 }, (_, index) => `docA_${index}`).join("\n");
  const docB = Array.from({ length: 600 }, (_, index) => `docB_${index}`).join("\n");
  codePaintWrapLayer.measureSource(docA, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 600);
  codePaintWrapLayer.measureSource(docB, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 600);
  codePaintWrapLayer.measureSource(docA, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 0);
  codePaintWrapLayer.measureSource(docB, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 0);
});

test("measureSource переиспользует историю после промежуточной правки", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = emptyWrapCache();
  const docA = ["alpha", "beta", "gamma"].join("\n");
  const docB = ["one", "two", "three"].join("\n");
  const docBEdit = ["one!", "two", "three"].join("\n");
  codePaintWrapLayer.measureSource(docA, probe, 12, cache);
  codePaintWrapLayer.measureSource(docB, probe, 12, cache);
  codePaintWrapLayer.measureSource(docBEdit, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 1);
  codePaintWrapLayer.measureSource(docA, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 0);
  codePaintWrapLayer.measureSource(docB, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 0);
});

test("measureSource вытесняет старые записи истории по лимиту", async () => {
  installDomStub();
  const { WRAP_TEXT_HISTORY_MAX, codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = emptyWrapCache();
  const overflow = 48;
  for (let index = 0; index < WRAP_TEXT_HISTORY_MAX + overflow; index += 1) {
    codePaintWrapLayer.measureSource(`evict_${index}`, probe, 12, cache);
  }
  assert.equal(cache.textEnds.size, 1);
  assert.equal(cache.textHistory.entries.size, WRAP_TEXT_HISTORY_MAX);
  codePaintWrapLayer.measureSource("evict_0", probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 1, "вытеснённая строка измеряется снова");
});

test("measureSource держит вес архива в пределах бюджета после длинных правок", async () => {
  installDomStub();
  const {
    WRAP_TEXT_HISTORY_WEIGHT_MAX,
    textHistoryEntryWeight,
    codePaintWrapLayer,
  } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = emptyWrapCache();
  const chunk = "x".repeat(20_000);
  const revisions = 128;
  for (let index = 0; index < revisions; index += 1) {
    codePaintWrapLayer.measureSource(`${chunk}_${index}`, probe, 12, cache);
  }
  codePaintWrapLayer.measureSource("short", probe, 12, cache);
  assertArchiveConsistent(cache.textHistory, WRAP_TEXT_HISTORY_WEIGHT_MAX, textHistoryEntryWeight);
  assert.ok(!cache.textHistory.entries.has(`${chunk}_0`), "ранняя длинная запись вытеснена");
  assert.ok(cache.textHistory.entries.has(`${chunk}_${revisions - 1}`));
});

test("measureSource не держит запись, превышающую весь бюджет архива", async () => {
  installDomStub();
  const { WRAP_TEXT_HISTORY_WEIGHT_MAX, codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = emptyWrapCache();
  codePaintWrapLayer.measureSource("warm_first", probe, 12, cache);
  codePaintWrapLayer.measureSource("warm_second", probe, 12, cache);
  assert.ok(cache.textHistory.entries.has("warm_first"));
  const huge = "h".repeat(WRAP_TEXT_HISTORY_WEIGHT_MAX + 64);
  codePaintWrapLayer.measureSource(huge, probe, 12, cache);
  codePaintWrapLayer.measureSource("warm_third", probe, 12, cache);
  assert.ok(!cache.textHistory.entries.has(huge));
  assert.ok(cache.textHistory.entries.has("warm_first"), "сверхбюджетная запись не очищает архив");
});

test("clearWrapTextHistory сбрасывает архив и счётчик веса", async () => {
  installDomStub();
  const { clearWrapTextHistory, codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = emptyWrapCache();
  codePaintWrapLayer.measureSource("one\nold", probe, 12, cache);
  codePaintWrapLayer.measureSource("two\nnew", probe, 12, cache);
  assert.ok(cache.textHistory.entries.size > 0);
  assert.ok(cache.textHistory.weight > 0);
  clearWrapTextHistory(cache);
  assert.equal(cache.textHistory.entries.size, 0);
  assert.equal(cache.textHistory.weight, 0);
  assert.equal(cache.textEnds.size, 0);
});

test("раздельное измерение зеркалированных кэшей держит единый бюджет архива", async () => {
  installDomStub();
  const {
    WRAP_TEXT_HISTORY_WEIGHT_MAX,
    textHistoryEntryWeight,
    createWrapTextHistoryState,
    clearWrapTextHistory,
    codePaintWrapLayer,
  } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const wrapCache = emptyWrapCache();
  const valueWrapCache = emptyWrapCache();
  const longLine = "a".repeat(1_100_000);
  const fieldValue = `${longLine}\n${longLine}`;
  codePaintWrapLayer.measureSource(fieldValue, probe, 12, wrapCache);
  codePaintWrapLayer.mirrorWrapLineCache(valueWrapCache, wrapCache);
  assert.equal(valueWrapCache.textHistory, wrapCache.textHistory);
  assertArchiveConsistent(wrapCache.textHistory, WRAP_TEXT_HISTORY_WEIGHT_MAX, textHistoryEntryWeight);
  const shownExtraNl = `${fieldValue}\n`;
  codePaintWrapLayer.measureSource(shownExtraNl, probe, 12, wrapCache);
  assertArchiveConsistent(wrapCache.textHistory, WRAP_TEXT_HISTORY_WEIGHT_MAX, textHistoryEntryWeight);
  codePaintWrapLayer.measureSource(fieldValue, probe, 12, valueWrapCache);
  assertArchiveConsistent(valueWrapCache.textHistory, WRAP_TEXT_HISTORY_WEIGHT_MAX, textHistoryEntryWeight);
  assert.equal(valueWrapCache.textHistory.weight, wrapCache.textHistory.weight);
  codePaintWrapLayer.measureSource(fieldValue, probe, 12, wrapCache);
  assertArchiveConsistent(wrapCache.textHistory, WRAP_TEXT_HISTORY_WEIGHT_MAX, textHistoryEntryWeight);
  clearWrapTextHistory(wrapCache);
  assert.equal(valueWrapCache.textHistory.entries.size, 0);
  assert.equal(valueWrapCache.textHistory.weight, 0);
  wrapCache.textHistory = createWrapTextHistoryState();
  valueWrapCache.textHistory = wrapCache.textHistory;
  const narrow = "short\n";
  const wide = "short\n\n";
  codePaintWrapLayer.measureSource(wide, probe, 12, wrapCache);
  codePaintWrapLayer.measureSource(narrow, probe, 12, valueWrapCache);
  assertArchiveConsistent(wrapCache.textHistory, WRAP_TEXT_HISTORY_WEIGHT_MAX, textHistoryEntryWeight);
});

test("measureSource переиспользует измерения в цикле исходник-формат-правка", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = emptyWrapCache();
  const source = [
    "signal_1 = 1",
    "signal_2 = signal_1 + 1",
    "return signal_2",
  ].join("\n");
  const formatted = [
    "signal_1 = 1",
    "",
    "signal_2 = signal_1 + 1",
    "",
    "return signal_2",
  ].join("\n");
  const edited = formatted.replace("signal_1 + 1", "signal_1 + 2");
  codePaintWrapLayer.measureSource(source, probe, 12, cache);
  const sourceMeasures = cache.lastMeasureCalls;
  assert.ok(sourceMeasures > 0);
  codePaintWrapLayer.measureSource(formatted, probe, 12, cache);
  const formatMeasures = cache.lastMeasureCalls;
  assert.ok(formatMeasures > 0);
  codePaintWrapLayer.measureSource(edited, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 1);
  codePaintWrapLayer.measureSource(source, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 0);
  codePaintWrapLayer.measureSource(formatted, probe, 12, cache);
  assert.equal(cache.lastMeasureCalls, 0);
});