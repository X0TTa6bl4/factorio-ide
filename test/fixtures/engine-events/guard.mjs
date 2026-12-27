import { buildEventsModuleSource, loopWithCharges } from "./native-program-v1.mjs";
import { SIGNAL_A, SIGNAL_C, STATION_SCHEME_ID } from "./station.mjs";

export const SIGNAL_B = Object.freeze({ type: "virtual", name: "signal-B", quality: "normal" });
export const GUARD_IDS = Object.freeze(["Sender", "Receiver", "Guard"]);
export const GUARD_BOUNDARIES = Object.freeze({
  73: Object.freeze({ a: 73, b: 100, c: 144, count: 73, seen: 72, calls: 73, n: 73, remaining: 2, expiry: 75 }),
  74: Object.freeze({ a: 74, b: 100, c: 146, count: 74, seen: 73, calls: 74, n: 74, remaining: 1, expiry: 75 }),
  75: Object.freeze({ a: 75, b: 9, c: 148, count: 75, seen: 74, calls: 75, n: 75, remaining: 0, expiry: 75 }),
  76: Object.freeze({ a: 76, b: 0, c: 150, count: 76, seen: 75, calls: 76, n: 76, remaining: null, expiry: null }),
});

const FAULT_EXPRESSION = 'broken.value';
const BUDGET_LOOP = loopWithCharges({ limitVar: "limit" });
const DOCUMENT = [
  "// Guard, ревизия 7",
  "Guard {",
  "  main() {",
  "    const broken = null;",
  `    ${FAULT_EXPRESSION};`,
  ...BUDGET_LOOP.map((line) => "    " + line),
  "  }",
  "}",
].join("\n");

function source(text) {
  const from = DOCUMENT.indexOf(text);
  return { sectionId: "s", kind: "events", documentRevision: 7, from, to: from + text.length };
}

export function guardScenario({ fault = false, budget = false } = {}) {
  const code = buildEventsModuleSource([
    {
      deviceId: "Sender", entry: "Sender",
      initBody: ["ctx.charge();", "ctx.self.box = { count: 0 };"],
      mainBody: [
        "ctx.charge();",
        "const self = ctx.self;",
        'self.box[ctx.key(self.box, "count")]++;',
        "self.randomPair = [self.random(), self.random()];",
        'const o = ctx.network("r.output");',
        "if (self.tick === 74) o.clear();",
        `o.set(${JSON.stringify(SIGNAL_A)}, self.tick + 1);`,
        `if (self.tick === 72) o.pulse(${JSON.stringify(SIGNAL_B)}, 100, 3);`,
        `if (self.tick === 74) o.pulse(${JSON.stringify(SIGNAL_B)}, 9, 1);`,
        'self.send(ctx.peer("S.Receiver"), { type: "n", data: { n: self.tick + 1 } });',
      ],
    },
    {
      deviceId: "Receiver", entry: "Receiver",
      initBody: ["ctx.charge();", "ctx.self.seen = 0;"],
      mainBody: [
        "ctx.charge();",
        "const mail = ctx.self.messages.getNew();",
        'ctx.self.seen = mail === null ? 0 : mail.data[ctx.key(mail.data, "n")];',
      ],
    },
    {
      deviceId: "Guard", entry: "Guard",
      initBody: ["ctx.charge();", "ctx.self.calls = 0;"],
      mainBody: [
        "ctx.charge();",
        "ctx.self.calls++;",
        `if (${Number(fault)} && ctx.self.tick === 74) {`,
        "  const broken = null;",
        `  ${FAULT_EXPRESSION};`,
        "}",
        `if (${Number(budget)} && ctx.self.tick === 1) {`,
        "  const limit = 100000;",
        ...BUDGET_LOOP.map((line) => "  " + line),
        "}",
      ],
    },
  ]);
  const faultSource = source(FAULT_EXPRESSION);
  const budgetSource = source(BUDGET_LOOP.map((line) => "    " + line).join("\n").trimStart());
  const generated = (text) => {
    const from = code.indexOf(text);
    return { from, to: from + text.length };
  };
  const budgetFrom = code.indexOf(BUDGET_LOOP[0]);
  const budgetTo = code.indexOf("/* paidLoop */", budgetFrom) + "/* paidLoop */".length;
  const entries = [
    { entry: "Sender", deviceId: "Sender", sectionId: "s", publicFields: ["box", "randomPair"],
      networks: [{ path: "r.output", networkId: "O", directions: ["out"] }],
      peers: [{ path: "S.Receiver", deviceId: "Receiver" }] },
    ...["Receiver", "Guard"].map((deviceId) => ({
      entry: deviceId, deviceId, sectionId: "s", publicFields: [deviceId === "Guard" ? "calls" : "seen"],
      networks: [], peers: [],
    })),
  ];
  const program = {
    version: 1,
    modules: [{ sectionId: "s", code, map: [
      { generated: generated(FAULT_EXPRESSION), original: faultSource },
      { generated: { from: budgetFrom, to: budgetTo }, original: budgetSource },
    ] }],
    entries,
  };

  function definition(facts) {
    return {
      schemeId: STATION_SCHEME_ID, profile: facts.profile, version: facts.version, program,
      networks: [{ id: "O", color: "red" }, { id: "G", color: "green" }],
      devices: [
        { id: "anchor", type: "constant", input: [], output: ["O"], enabled: true, signals: [] },
        { id: "copy", type: "arithmetic", input: ["O"], output: ["G"], operation: "MUL",
          leftOperand: { signal: SIGNAL_A, source: ["red"] }, rightOperand: { constant: 2 }, outputSignal: SIGNAL_C },
        ...GUARD_IDS.map((id) => ({ id, entry: id, type: "event", input: [], output: id === "Sender" ? ["O"] : [] })),
      ],
    };
  }
  return { program, definition, document: DOCUMENT, boundaries: GUARD_BOUNDARIES, faultSource, budgetSource };
}

export function guardInput(variant) {
  return guardScenario({ fault: variant === "fault", budget: variant.startsWith("budget") });
}
