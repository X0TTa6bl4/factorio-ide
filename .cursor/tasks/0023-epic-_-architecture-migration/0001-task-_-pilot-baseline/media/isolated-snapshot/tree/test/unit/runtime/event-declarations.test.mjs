/** Именованные объявления блоков: границы, диагностика и строки исходника. */

import assert from "node:assert/strict";
import test from "node:test";
import { parseEventDeclarations } from "../../../src/event-declarations.js";
import { compileBoundSources, compileDeclarationModule, formatDiagnostic } from "../../../src/event-script.js";

const ENGINE = "https://example.test/src/index.js";

test("заголовки читаются по порядку и не режут строки, комментарии и вложенные скобки", () => {
  const source = `Arrivals {
  main() {
    const text = "Departures {";
    const sample = \`Other { }\`;
    const nested = \`\${"}"}\`;
    // Departures {
    /* Gate { } */
    const re = /}/;
    const obj = { a: { b: text.length } };
    this.state.n = obj.a.b;
  }
}

Departures {
  main() { this.state.n = 2; }
}
`;
  const parsed = parseEventDeclarations(source);
  assert.equal(parsed.ok, true, parsed.diagnostics.map((item) => item.message).join("\n"));
  assert.deepEqual(parsed.declarations.map((item) => item.name), ["Arrivals", "Departures"]);
  assert.equal(parsed.declarations[0].startLine, 1);
  assert.equal(parsed.declarations[1].startLine, 14);
  assert.match(source.slice(parsed.declarations[0].range.start, parsed.declarations[0].range.end), /const text = "Departures \{/);
  const compiled = compileDeclarationModule(source, [
    { id: "d1" },
    { id: "d2" },
  ], ENGINE);
  assert.equal(compiled.ok, true, compiled.message);
  assert.match(compiled.moduleSource, /class Arrivals extends EventCombinator \{/);
  assert.match(compiled.moduleSource, /class Departures extends EventCombinator \{/);
  assert.match(compiled.moduleSource, /export const devices = \[Arrivals, Departures\]/);
  const departuresLine = source.split("\n").findIndex((line) => line.includes("this.state.n = 2")) + 1;
  const marked = formatDiagnostic({
    code: "script-error",
    message: "сбой",
    location: `Departures.main (scenario.js:${departuresLine}:5)`,
  }, compiled.blocks);
  assert.equal(marked.deviceId, "d2");
  assert.equal(marked.sourceLine, departuresLine);
});

test("повтор имени, чужое имя, незакрытый блок и посторонний текст дают диагностику", () => {
  const duplicate = "Gate {\n  main() {}\n}\n\nGate {\n  main() {}\n}\n";
  const repeated = parseEventDeclarations(duplicate);
  assert.equal(repeated.ok, false);
  const clash = repeated.diagnostics.find((item) => item.code === "duplicate-name");
  const second = duplicate.lastIndexOf("Gate");
  assert.equal(clash.message.includes("Gate"), true);
  assert.deepEqual(clash.range, { start: second, end: second + 4 });

  const other = parseEventDeclarations("North {\n}\n");
  const south = parseEventDeclarations("North {\n}\n");
  assert.equal(other.ok, true);
  assert.equal(south.ok, true);
  assert.equal(other.declarations[0].name, south.declarations[0].name);

  const broken = parseEventDeclarations("arrivals {\n  main() {}\n}\n");
  assert.equal(broken.diagnostics[0].code, "invalid-block-name");
  assert.equal(broken.diagnostics[0].range.start, 0);

  const foreign = parseEventDeclarations("Прибытие {\n}\n");
  assert.equal(foreign.diagnostics[0].code, "invalid-block-name");

  const open = parseEventDeclarations("Arrivals {\n  main() {\n");
  assert.equal(open.diagnostics[0].code, "unclosed-block");
  assert.deepEqual(open.diagnostics[0].range, { start: 0, end: "Arrivals".length });

  const stray = parseEventDeclarations("Arrivals {\n}\nconst extra = 1;\nDepartures {\n}\n");
  assert.equal(stray.diagnostics.some((item) => item.code === "stray-text"), true);
  assert.equal(parseEventDeclarations("export class Legacy extends EventCombinator {}\n").kind, "plain");
  assert.equal(parseEventDeclarations("const wire = Network.green_1;\n").kind, "plain");
  assert.equal(parseEventDeclarations("   \n").kind, "empty");
});

test("общий модуль сохраняет строку ошибки второго блока", () => {
  const source = "Arrivals {\n  main() { this.state.n = 1; }\n}\n\nDepartures {\n  main() { this.state.bad = true; }\n}\n";
  const compiled = compileBoundSources([
    {
      id: "d1",
      source,
      documentKey: "s1",
      declaration: { name: "Arrivals", startLine: 1, lineCount: 3 },
    },
    {
      id: "d2",
      source,
      documentKey: "s1",
      declaration: { name: "Departures", startLine: 5, lineCount: 3 },
    },
  ], ENGINE);
  assert.equal(compiled.ok, true, compiled.message);
  assert.deepEqual(compiled.blocks.map((block) => block.id), ["d1", "d2"]);
  const editorLine = source.split("\n").findIndex((line) => line.includes("bad")) + 1;
  const moduleLine = compiled.blocks[1].lineBase + editorLine;
  const marked = formatDiagnostic({
    code: "script-error",
    message: "сбой",
    stack: `at Departures.main (scenario.js:${moduleLine}:8)`,
  }, compiled.blocks);
  assert.equal(marked.deviceId, "d2");
  assert.equal(marked.sourceLine, editorLine);
});
