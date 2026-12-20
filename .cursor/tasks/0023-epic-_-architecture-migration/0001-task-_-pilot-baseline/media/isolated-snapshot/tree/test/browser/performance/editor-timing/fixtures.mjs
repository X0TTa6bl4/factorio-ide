/** Детерминированные документы для матрицы замеров редактора. */

export const SCHEME_COMBINATORS = Object.freeze([10, 50, 200, 800]);

/** Число шестистрочных групп внутри `before()`; итог — 12, 30, 60, … строк. */
export const EVENT_GROUPS = Object.freeze([2, 5, 10, 20, 50, 200, 800]);

export function lineCount(text) {
  return text.trimEnd().split("\n").length;
}

/** Одна логическая строка на элемент; для замера ~4800 строк без 6× раздувания. */
export function schemeLogicalLines(count) {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("Число строк должно быть целым от 1");
  }
  return `${Array.from({ length: count }, (_, index) => `// synthetic line ${index}`).join("\n")}\n`;
}

export function schemeCombinators(count) {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("Число комбинаторов должно быть целым от 1");
  }
  return Array.from({ length: count }, (_, index) => [
    `arithmetic node_${index} = new Arithmetic({`,
    `  return: Signal.Signals.signal_A, // output ${index}`,
    `  right_operand: {constant:${index + 1}},`,
    "  operation: Arithmetic.Operation.SUM,",
    "  left_operand: {constant:20}",
    "})",
  ].join("\n")).join("\n") + "\n";
}

export function eventSource(groups) {
  if (!Number.isInteger(groups) || groups < 1) {
    throw new Error("Число групп сценария должно быть целым от 1");
  }
  let source = "Bench {\n before() {\n  let total = 0;\n";
  for (let index = 0; index < groups * 6 - 5; index += 1) {
    source += index % 9 === 0
      ? `  if(total > ${index}) { total += 2; } // branch with a long explanation to exercise visual wrapping on small screens\n`
      : `  total += ${index}; // ordinary statement with a long explanation to exercise visual wrapping on small screens\n`;
  }
  return `${source} }\n}\n`;
}