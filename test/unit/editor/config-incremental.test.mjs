import assert from "node:assert/strict";
import test from "node:test";

import {
  adoptCheckedTextEdit,
  checkedShape,
  editBetweenTokens,
  pureTextDelta,
  shiftCheckedRanges,
} from "../../../src/config-incremental.js";
import { checkConfiguration, configurationCheckCount } from "../../../src/config-check.js";
import { createConfigurationEditor } from "../../../src/config-editor.js";
import {
  inspectSections,
  inspectSectionsWorkCount,
  resetInspectSectionsMemo,
  resetSectionBundleCache,
} from "../../../src/section-compile.js";

const sample = `Constant(
\tenabled: true,
\tred_output: red_1,
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: 1 }]
)
`;

const twoBlocks = `${sample}\n\nConstant(
\tenabled: true,
\tred_output: red_2,
\tsignals: []
)
`;

function assertEquivalent(adopted, full) {
  assert.deepEqual(checkedShape(adopted), checkedShape(full));
}

test("pureTextDelta распознаёт вставку в начале документа", () => {
  const delta = pureTextDelta(sample, `\n${sample}`);
  assert.equal(delta?.at, 0);
  assert.equal(delta?.delta, 1);
});

test("editBetweenTokens отклоняет правку внутри идентификатора", () => {
  const checked = checkConfiguration(sample);
  const tokens = checked.tokens;
  const inside = sample.indexOf("enabled");
  assert.equal(editBetweenTokens(tokens, inside + 2, 0), false);
  assert.equal(editBetweenTokens(tokens, 0, 0), true);
});

test("adoptCheckedTextEdit эквивалентен полному разбору для пробельных вставок", () => {
  const cases = [
    [sample, `\n${sample}`],
    [sample, `${sample}\n`],
    [twoBlocks, ` \n${twoBlocks}`],
  ];
  for (const [base, next] of cases) {
    const checked = checkConfiguration(base);
    const adopted = adoptCheckedTextEdit(
      { revision: 1, profile: "base", text: base, result: checked },
      base,
      next,
      "base",
    );
    const full = checkConfiguration(next);
    assert.ok(adopted);
    assertEquivalent(adopted, full);
  }
});

test("adoptCheckedTextEdit возвращает null при правке внутри токена", () => {
  const checked = checkConfiguration(sample);
  const at = sample.indexOf("enabled") + 3;
  const next = `${sample.slice(0, at)} ${sample.slice(at)}`;
  assert.equal(adoptCheckedTextEdit(
    { revision: 1, profile: "base", text: sample, result: checked },
    sample,
    next,
    "base",
  ), null);
});

test("удаление скобки и восстановление через полный разбор", () => {
  const text = `Constant({
\tenabled: true,
\tred_output: red_1,
\tsignals: []
})`;
  const broken = text.replace("})", "");
  const brokenCheck = checkConfiguration(broken);
  assert.ok(brokenCheck.diagnostics.length > 0);
  const restored = checkConfiguration(text);
  assert.equal(restored.diagnostics.length, 0);
  assertEquivalent(restored, checkConfiguration(text));
});

test("launch после пробельной правки не использует adopted validatedCheck", async () => {
  const editor = createConfigurationEditor({ text: sample });
  await editor.launch();
  const before = configurationCheckCount();
  editor.replace(`\n${sample}`);
  assert.equal(editor.diagnostics.length, 0);
  await editor.launch();
  assert.ok(configurationCheckCount() - before >= 1);
});

test("inspectSections мемоизирует одну ревизию и кэширует неизменные разделы", () => {
  const scheme = sample;
  const snap = {
    active: "s1",
    scheme,
    tree: [
      { id: "s1", type: "section", name: "A", scheme, children: [] },
      { id: "s2", type: "section", name: "B", scheme: "Constant({ enabled: true, red_output: red_2, signals: [] })\n", children: [] },
    ],
  };
  resetInspectSectionsMemo();
  resetSectionBundleCache();
  const workBefore = inspectSectionsWorkCount();
  const checksBefore = configurationCheckCount();
  inspectSections(snap, {});
  inspectSections(snap, {});
  assert.equal(inspectSectionsWorkCount() - workBefore, 1);
  const edited = { ...snap, scheme: `\n${scheme}` };
  resetInspectSectionsMemo();
  inspectSections(edited, {});
  assert.equal(configurationCheckCount() - checksBefore, 3);
});

test("sectionBundleCache учитывает сценарий без смены scheme", () => {
  const scheme = sample;
  const base = {
    active: "s1",
    scheme,
    tree: [{ id: "s1", type: "section", name: "A", scheme, children: [] }],
  };
  const withScenarioA = {
    ...base,
    scenario: { source: "function step() { return 1; }\n", stateText: "" },
  };
  const withScenarioB = {
    ...base,
    scenario: { source: "function step() { return 2; }\n", stateText: "" },
  };
  resetInspectSectionsMemo();
  resetSectionBundleCache();
  const checksBefore = configurationCheckCount();
  inspectSections(withScenarioA, {});
  resetInspectSectionsMemo();
  inspectSections(withScenarioB, {});
  assert.equal(configurationCheckCount() - checksBefore, 2);
});

test("сдвиг диапазонов statements", () => {
  const checked = checkConfiguration(sample);
  const shifted = shiftCheckedRanges(checked, `\n${sample}`, 1, 0);
  const statement = shifted.statements.find((item) => item.type === "device");
  assert.equal(statement.range.start, checked.statements[0].range.start + 1);
});