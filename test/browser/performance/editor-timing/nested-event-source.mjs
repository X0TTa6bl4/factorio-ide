/** Вложенный сценарий P03: switch, if, комментарии и Network.set. */

import { lineCount } from "./fixtures.mjs";

/** Одна группа (~9 строк тела main с отступом `\t\t`). */
export function nestedEventGroup(index) {
  return [
    `let local${index} = 0;`,
    `switch (this.nextTick % 3)`,
    "{",
    "case 0:",
    `if (local${index} > 0)`,
    "{",
    `Network.red_1.set(Signal.Signals.signal_A, 1); // nested branch ${index}`,
    "}",
    "break;",
    "case 1:",
    "Network.red_1.set(Signal.Signals.signal_A, 1);",
    "break;",
    "default:",
    `local${index}++; // idle path ${index}`,
    "}",
  ].join("\n");
}

/** @param {number} groups число повторяющихся групп */
export function eventNestedBenchSource(groups) {
  if (!Number.isInteger(groups) || groups < 1) {
    throw new Error("Число групп P03 должно быть целым от 1");
  }
  const body = Array.from({ length: groups }, (_, index) => nestedEventGroup(index)
    .split("\n")
    .map((line) => `\t\t${line}`)
    .join("\n")).join("\n");
  return `export class Bench extends EventCombinator {\n\tmain() {\n${body}\n\t}\n}\n`;
}

/** Калибровка: группы → ~104 / ~1004 / ~4004 строк (см. P03 в 0007). */
export const NESTED_EVENT_BENCH_GROUPS = Object.freeze({
  short: 6,
  medium: 66,
  long: 266,
});

export function nestedBenchLineCounts() {
  return Object.fromEntries(Object.entries(NESTED_EVENT_BENCH_GROUPS).map(([key, groups]) => [
    key,
    { groups, lines: lineCount(eventNestedBenchSource(groups)) },
  ]));
}