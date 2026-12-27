export const SECTION_ID = "s1";
export const BASE_DOCUMENT_ORDER = [
  { sectionId: SECTION_ID, kind: "configuration" },
  { sectionId: SECTION_ID, kind: "events" },
];

export const BASE_CONFIGURATION = `Constant Src(output:[r.a],signals:[{signal:Signal.A,constant:10}])
Arithmetic Calc(input:[r.a],output:[g.b],leftOperand:{signal:Signal.A,source:[r]},operation:MUL,rightOperand:{constant:2},outputSignal:Signal.B)`;

export const ANL007_CONFIGURATION = `// Две локальные константы
const iron = Item.ironPlate /* сигнал */
const multiplier = 2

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
    outputSignal: Signal.A
)`;
