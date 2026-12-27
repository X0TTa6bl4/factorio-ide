import { buildEventsModuleSource } from "./native-program-v1.mjs";
import { buildSingleEntryProgram } from "./program-shared.mjs";
import { SIGNAL_A } from "./station.mjs";

const variants = {
  cycle: "const row = [1]; row.push(row); state.bad = row;",
  alias: "const box = { value: 1 }; state.left = box; state.right = box;",
  undefined: "state.bad = [1, undefined, 3];",
  function: "state.bad = function forbiddenValue() {};",
  nan: "state.bad = 0 / 0;",
  infinity: "state.bad = 1 / 0;",
  network: 'state.bad = ctx.network("r.storage");',
};
export const EW09_INVALID_KEYS = Object.freeze(Object.keys(variants));

export function buildEw09StateProgram(kind) {
  if (!Object.hasOwn(variants, kind)) throw new Error(kind);
  return buildSingleEntryProgram({
    entry: "StateProbe", deviceId: "state",
    documentText: "StateProbe { /* " + kind + " */ }",
    networks: [
      { path: "r.storage", networkId: "R", directions: ["in"] },
      { path: "r.output", networkId: "O", directions: ["in"] },
      { path: "g.control", networkId: "G", directions: ["in"] },
    ],
    code: buildEventsModuleSource([{
      entry: "StateProbe", deviceId: "state",
      initBody: ["ctx.charge();"],
      mainBody: [
        "ctx.charge();",
        "const state = ctx.self;",
        "if (state.tick === 0) {",
        '  state.snapshot = { numbers: [1, 2, null], flag: true, label: "ok", nested: { depth: 1 } };',
        '} else if (ctx.network("r.output").get(' + JSON.stringify(SIGNAL_A) + ") === 11) {",
        "  state.snapshot.nested.depth = 99;",
        "  " + variants[kind],
        "} else {",
        "  state.recovered = true;",
        "}",
      ],
    }]),
  });
}
