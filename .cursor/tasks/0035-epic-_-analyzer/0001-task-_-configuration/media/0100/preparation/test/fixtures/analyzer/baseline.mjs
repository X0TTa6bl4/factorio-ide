/** Базовые исходники F для AC — независимы от Analyzer. */

export const SECTION_ID = "s1";
export const SECTION_NAME = "Main";

export const BASE_EVENTS = "";

export const BASE_CONFIGURATION = `Constant Src(output:[r.a],signals:[{signal:Signal.A,constant:10}])
Arithmetic Calc(input:[r.a],output:[g.b],leftOperand:{signal:Signal.A,source:[r]},operation:MUL,rightOperand:{constant:2},outputSignal:Signal.B)`;

export const ANL007_CONFIGURATION = `// комментарий //
const iron = Item.ironPlate /* блок */
const multiplier = 2,

Constant Src_1(
    output: [r.n1],
    signals: [{ signal: iron, constant: 100 }],
)

Arithmetic(
    input: [r.n1, g.control],
    output: [g.result],
    leftOperand: { signal: iron, source: [r] },
    operation: MUL,
    rightOperand: { constant: multiplier },
    outputSignal: Signal.A,
)`;

/** Пустой Constant по ANL-007 / AC-02 — отдельно от ANL-007. */
export const EMPTY_SIGNALS_CONSTANT = "Constant(signals:[])";

export function buildTree(configuration = BASE_CONFIGURATION, events = BASE_EVENTS) {
  return [
    {
      id: SECTION_ID,
      type: "section",
      name: SECTION_NAME,
      scope: "local",
      configuration,
      events,
    },
  ];
}

export const BASE_DOCUMENT_ORDER = [
  { sectionId: SECTION_ID, kind: "configuration" },
  { sectionId: SECTION_ID, kind: "events" },
];

export function withConstPrefix(configuration, prefix) {
  return `${prefix}\n${configuration}`;
}

export function replaceInBaseline(match, replacement) {
  return BASE_CONFIGURATION.replace(match, replacement);
}