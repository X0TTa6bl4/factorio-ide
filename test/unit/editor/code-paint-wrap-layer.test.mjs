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
  const cache = { lines: [], text: "", lastMeasureCalls: 0, textEnds: new Map() };
  for (let revision = 0; revision < 300; revision += 1) {
    codePaintWrapLayer.measureSource(`rev_${revision}`, probe, 12, cache);
    assert.equal(cache.textEnds.size, 1, `одна строка после rev_${revision}`);
  }
  const wide = Array.from({ length: 80 }, (_, index) => `unique_${index}`).join("\n");
  codePaintWrapLayer.measureSource(wide, probe, 12, cache);
  assert.equal(cache.textEnds.size, 80);
  codePaintWrapLayer.measureSource("other\nproject", probe, 12, cache);
  assert.equal(cache.textEnds.size, 2);
});

test("measureSource мерит повторяющийся текст строки один раз за проход", async () => {
  installDomStub();
  const { codePaintWrapLayer } = await import("../../../pages/code-paint.js");
  const probe = document.createElement("div");
  probe.textContent = "";
  const cache = { lines: [], text: "", lastMeasureCalls: 0, textEnds: new Map() };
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
  const cache = { lines: [], text: "", lastMeasureCalls: 0, textEnds: new Map() };
  const prior = lineText(count);
  codePaintWrapLayer.measureSource(prior, probe, 12, cache);
  assert.equal(cache.lines.length, count);
  const next = `\n${prior}`;
  codePaintWrapLayer.measureSource(next, probe, 12, cache, { from: 0, to: 0, lineDelta: 1 });
  assert.equal(cache.lines.length, count + 1);
  assert.equal(cache.lines[1].text, "line_0");
});