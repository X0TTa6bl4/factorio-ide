import { preparedTrace } from "./prepared-pair-literals.mjs";
import { checkTrace } from "./runtime-expectations.mjs";

// Условия и остаток не меняем. Единственный дефект — вход в ещё одно тело.
export function checkLoopPair(testId, kind, pair) {
  const options = { testId, kind, observed: true };
  const good = preparedTrace(testId, kind);
  const index = testId === "EW-08" && typeof kind === "number" ? 0 : 1;
  const label = testId + "/" + kind + "/" + index;
  const validate = (trace) => checkTrace(options, trace);
  const work = good[index].work;
  for (const key of Object.keys(work.paid)) {
    pair(validate, good, (rows) => { rows[index].work.paid[key]++; }, label + ".work.paid." + key);
  }
  if (testId === "EW-07" && kind === 2) {
    pair(validate, good, (rows) => { rows[1].work.paid.paidMethod1 = 1; }, label + ".work.paid.paidMethod1");
  }
  for (let i = 0; i < work.budget.length; i++) {
    pair(validate, good, (rows) => { rows[index].work.budget[i][2]++; }, label + ".work.budget." + i + ".2");
  }
}
