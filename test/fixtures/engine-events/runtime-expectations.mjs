import { state, change, stationPrepare, stationFirst, stationNext } from "./prepared-station-changes.mjs";
import { prepareDiscard, firstDiscard, nextDiscard } from "./prepared-ew03-changes.mjs";
import { simple, method, dual } from "./prepared-ew05-budget.mjs";
import { map } from "./prepared-ew07-budget.mjs";
import { exact, requireFact } from "./runtime-shared-checks.mjs";

const over = "budget-exceeded";
const forbidden = "forbidden-operation";
const unavailable = "event-isolation-unavailable";
const init = ["init_sender", "init_receiver"];
const main = ["main_sender", "main_receiver"];
const prepare = [stationPrepare, init];
const first = [stationFirst, main];

const snapshot = { numbers: [1, 2, null], flag: true, label: "ok", nested: { depth: 1 } };
const valid = [change(state("state", { snapshot }))];
const recovered = [change(state("state", { snapshot, recovered: true }))];

// Только наблюдаемые результаты (никаких значений для ответа EventPort).
function expectations(id, kind) {
  switch (id) {
    case "EW-01":
      return kind === "station" ? [prepare, first] : [
        [[state("syntax")], ["init_syntax"]],
        [[change(state("syntax", { sum: 6, label: "ab", values: [4, 6], root: 3 }))], ["main_syntax"]],
      ];
    case "EW-02":
      return [prepare, first, kind === "next" ? [stationNext, main] : ["base-mismatch", []]];
    case "EW-03": return [[prepareDiscard, ["init_probe"]], [firstDiscard, ["main_probe"]],
      [firstDiscard, ["main_probe"]], [nextDiscard, ["main_probe"]]];
    case "EW-04": return [prepare, first];
    case "EW-05": return [[[state("loop")], ["init_loop"]], [kind === 100000 ? over : [], ["main_loop"], simple[kind]]];
    case "EW-06": return [[[state("method")], ["init_method"]],
      [kind === 99999 ? over : [], ["main_method"], method[kind]]];
    case "EW-07": return [
      [[state("map", { data: 49999 })], ["init_map"]],
      [kind === 2 ? over : [change(state("map", { data: 49999, len: 49999, last: 49999 }))], ["main_map"], map[kind]],
    ];
    case "EW-08":
      if (kind === "fresh") return [prepare, first];
      if (kind === "dual") return [
        [[state("dual-a"), state("dual-b")], ["init_dual_a", "init_dual_b"], dual],
        [[], ["main_dual_a", "main_dual_b"], dual], [[], ["main_dual_a", "main_dual_b"], dual],
      ];
      return [[kind === 100000 ? over : [state("ctor")], ["init_ctor"], simple[kind]]];
    case "EW-09": return [[[state("state")], ["init_state"]], [valid, ["main_state"]],
      ["invalid-state", ["main_state"]], [recovered, ["main_state"]]];
    case "EW-10":
      if (kind.startsWith("init-")) return [[forbidden, ["init_access"]]];
      return [
        [[state("access", { n: 17 }), state("peer", { secret: 42 })], ["init_access", "init_peer"]],
        kind === "own" ? [[change(state("access", { n: 17, readN: 17 }))], ["main_access", "main_peer"]]
          : [forbidden, ["main_access"]],
      ];
    case "EW-11": return [[forbidden, []]];
    case "EW-12":
      if (kind === "station") return [prepare, first];
      return [[kind === "byte" ? forbidden : unavailable, []]];
    case "EW-13": return kind.startsWith("foreign-") ? [] : [[unavailable, []]];
    case "EW-14":
      if (kind === "constructor") return [[over, ["init_budget"]]];
      return [[[state("budget")], ["init_budget"]], [kind === "main" ? over : [], ["main_budget"]]];
    default: throw new Error(id);
  }
}

export function checkTrace({ testId, kind, observed }, actual) {
  const expected = expectations(testId, kind);
  exact(actual.length, expected.length, "phase.count");
  for (const [i, [output, calls, measured]] of expected.entries()) {
    const row = actual[i];
    const path = testId + "/" + kind + "/" + i;
    exact(row.output, output, path + ".output");
    if (observed) {
      exact(row.calls, calls, path + ".calls");
      exact(row.cloneFaults, 0, path + ".cloneFaults");
      exact(row.accessReturned, 0, path + ".accessReturned");
      if (measured) exact(row.work, measured, path + ".work");
    }
  }
}

export function checkMapData(result, phase) {
  if (typeof result === "string") return result;
  // Не передаём длинный массив из Worker. Его полное содержимое проверяем до сокращения.
  const copy = structuredClone(result);
  const fields = (phase === 0 ? copy[0] : copy[0].state).fields;
  requireFact(Array.isArray(fields.data) && fields.data.length === 49999, "map.length");
  for (let i = 0; i < 49999; i++) exact(fields.data[i], i, "map.data." + i);
  fields.data = fields.data.length;
  return copy;
}
