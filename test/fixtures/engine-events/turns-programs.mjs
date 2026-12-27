import { MODULE_SECTION_ID, ORIGINAL_SOURCE, SIGNAL_A, SIGNAL_C, EVENTS_DOCUMENT_TEXT } from "./station.mjs";
import {
  assertProgramV1NativeShape,
  buildEventsModuleSource,
  buildProgramV1,
  chargeMainEntry,
} from "./native-program-v1.mjs";
import { buildSingleEntryProgram } from "./program-shared.mjs";
import { buildEwStationProgram, EW_STATION_NATIVE_CODE, EW_STATION_DOCUMENT_TEXT } from "./ew-station-program.mjs";

import { guardInput } from "./guard.mjs";

const signalA = JSON.stringify(SIGNAL_A);
const signalC = JSON.stringify(SIGNAL_C);
const signalB = JSON.stringify({ type: "virtual", name: "signal-B", quality: "normal" });

function stationSenderMain(extra = []) {
  return [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "self.n = self.n + 1;",
    "const rStorage = ctx.network(\"r.storage\");",
    "const rOutput = ctx.network(\"r.output\");",
    "const gControl = ctx.network(\"g.control\");",
    `self.obsA_O = rOutput.get(${signalA});`,
    `self.obsC_G = gControl.get(${signalC});`,
    `self.obsA_R = rStorage.get(${signalA});`,
    `const aOnR = rStorage.get(${signalA});`,
    `rOutput.set(${signalA}, aOnR + 1);`,
    "if (self.tick === 4) {",
    "  self.send(ctx.peer(\"S.Receiver\"), { type: \"sample\", data: { value: 10 } });",
    "}",
    ...extra,
  ];
}

function stationReceiverMain(extra = [], readMail = true) {
  return [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    `self.seen = ctx.network("r.output").get(${signalA});`,
    ...(readMail ? ["self.mail = self.messages.getNew();"] : []),
    ...extra,
  ];
}

function buildStationProgram(receiverExtra = [], senderExtra = [], readMail = true) {
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();", "ctx.self.n = 0;"],
      mainBody: stationSenderMain(senderExtra) },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();", "ctx.self.seen = 0;"],
      mainBody: stationReceiverMain(receiverExtra, readMail) },
  ]);
  assertProgramV1NativeShape(code, "station");
  return buildProgramV1({
    code,
    documentText: EW_STATION_DOCUMENT_TEXT,
    documentFrom: ORIGINAL_SOURCE.from,
    documentTo: ORIGINAL_SOURCE.to,
    entries: buildEwStationProgram().entries,
  });
}

function buildEv07Program() {
  const readingsCapture = [
    "const all1 = self.messages.getAll();",
    "const new1 = self.messages.getNew();",
    "const last1 = self.messages.getLast();",
    "const all2 = self.messages.getAll();",
    "const new2 = self.messages.getNew();",
    "const last2 = self.messages.getLast();",
    "self.readings = [",
    "  { all: all1, new: new1, last: last1 },",
    "  { all: all2, new: new2, last: last2 },",
    "];",
  ];
  const program = buildStationProgram(readingsCapture, [], false);
  program.entries[1].publicFields = ["seen", "readings"];
  return program;
}

function buildEv03Program(variant) {
  const receiverExtra = ['self.senderN = ctx.public("S.Sender", "n");'];
  const program = buildStationProgram(receiverExtra);
  program.entries[1].publicFields.push("senderN");
  if (variant === "reverse") {
    program.entries.reverse();
    program.modules[0].code = buildEventsModuleSource([
      { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();", "ctx.self.seen = 0;"],
        mainBody: stationReceiverMain(receiverExtra) },
      { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();", "ctx.self.n = 0;"],
        mainBody: stationSenderMain() },
    ]);
    program.modules[0].map[0].generated.to = program.modules[0].code.length;
  }
  return program;
}

function buildEv03ForbiddenProgram() {
  const senderExtra = ['const peer = ctx.peer("S.Receiver");', 'peer[ctx.key(peer, "n")] = 9;'];
  return buildStationProgram([], senderExtra);
}

function buildEv04Program() {
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const rOutput = ctx.network(\"r.output\");",
    "if (self.tick === 0) {",
    `  rOutput.set(${signalA}, 50);`,
    `  rOutput.pulse(${signalA}, 100, 3);`,
    "}",
  ];
  const receiverMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    `self.seen = ctx.network("r.output").get(${signalA});`,
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();"],
      mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();", "ctx.self.seen = 0;"],
      mainBody: receiverMain },
  ]);
  assertProgramV1NativeShape(code, "ev04");
  return buildProgramV1({
    code, documentText: "// ev04 hold pulse",
    documentFrom: 0, documentTo: 18,
    entries: buildEwStationProgram().entries,
  });
}

function buildEv05Program() {
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const rOutput = ctx.network(\"r.output\");",
    "if (self.tick === 0) {",
    `  rOutput.set(${signalA}, 100);`,
    `  rOutput.set(${signalA}, 200);`,
    `  rOutput.pulse(${signalA}, 7, 2);`,
    `  rOutput.set(${signalB}, 1);`,
    `  rOutput.pulse(${signalC}, 4);`,
    "} else if (self.tick === 1) {",
    `  rOutput.set(${signalA}, 0);`,
    "}",
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();"], mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();"],
      mainBody: stationReceiverMain() },
  ]);
  return buildProgramV1({
    code, documentText: "// ev05 outputs",
    documentFrom: 0, documentTo: 16,
    entries: buildEwStationProgram().entries,
  });
}

function buildEv06Program() {
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const rOutput = ctx.network(\"r.output\");",
    "const gControl = ctx.network(\"g.control\");",
    "if (self.tick === 0) {",
    `  rOutput.set(${signalA}, 5);`,
    `  rOutput.pulse(${signalB}, 9, 4);`,
    `  gControl.set(${signalA}, 8);`,
    "} else if (self.tick === 1) {",
    "  rOutput.clear();",
    "}",
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();"], mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();", "ctx.self.seen = 0;"],
      mainBody: stationReceiverMain() },
  ]);
  const program = buildProgramV1({
    code, documentText: "// ev06 clear",
    documentFrom: 0, documentTo: 14,
    entries: buildEwStationProgram().entries,
  });
  program.entries[0].networks.find(({ path }) => path === "g.control").directions.push("out");
  return program;
}

function buildEv06ClearSignalProgram() {
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const rOutput = ctx.network(\"r.output\");",
    `rOutput.clear(${signalA});`,
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();"], mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();"],
      mainBody: stationReceiverMain() },
  ]);
  return buildProgramV1({
    code, documentText: "// ev06 clear signal",
    documentFrom: 0, documentTo: 22,
    entries: buildEwStationProgram().entries,
  });
}

function buildEv08Program() {
  const zMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    'if (self.tick === 0) self.send(ctx.peer("S.Receiver"), { type: "z0" });',
  ];
  const aMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    'if (self.tick === 0) {',
    '  self.send(ctx.peer("S.Receiver"), { type: "a0" });',
    '  self.send(ctx.peer("S.Receiver"), { type: "a1" });',
    "} else if (self.tick === 1) {",
    '  self.send(ctx.peer("S.Receiver"), { type: "a2" });',
    "}",
  ];
  const code = buildEventsModuleSource([
    { entry: "ZSender", deviceId: "z", initBody: ["ctx.charge();"], mainBody: zMain },
    { entry: "ASender", deviceId: "a", initBody: ["ctx.charge();"], mainBody: aMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();", "ctx.self.seen = 0;"],
      mainBody: stationReceiverMain([
        "self.inbox = { all: self.messages.getAll(), new: self.messages.getNew(), last: self.messages.getLast() };",
      ]) },
  ]);
  const entries = [
    { entry: "ZSender", deviceId: "z", sectionId: MODULE_SECTION_ID, publicFields: [],
      networks: [], peers: [{ path: "S.Receiver", deviceId: "receiver" }] },
    { entry: "ASender", deviceId: "a", sectionId: MODULE_SECTION_ID, publicFields: [],
      networks: [], peers: [{ path: "S.Receiver", deviceId: "receiver" }] },
    { ...buildEwStationProgram().entries[1], peers: [], publicFields: ["inbox"] },
  ];
  return buildProgramV1({ code, documentText: "// ev08 mail order", documentFrom: 0, entries });
}

function buildEv09Program(variant) {
  const nestedSeq = variant === "nested-seq";
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "if (self.tick === 0) {",
    nestedSeq
      ? '  const envelope = { type: "q", data: { box: [{ seq: 0 }] } };'
      : '  const envelope = { type: "q", data: { box: [2] } };',
    '  self.send(ctx.peer("S.Receiver"), envelope);',
    nestedSeq ? "  envelope.data.box[0].seq = 9;" : "  envelope.data.box[0] = 9;",
    "}",
  ];
  senderMain.push("self.lastReply = self.messages.getLast();");
  const receiverMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const news = self.messages.getNew();",
    "self.request = news;",
    "if (news && news.type === \"q\" && self.tick === 1) {",
    nestedSeq ? "  const n = news.data.box[0].seq;" : "  const n = news.data.box[0];",
    "  self.send(news.from, { type: \"reply\", data: { value: n } });",
    "}",
    "self.lastReply = self.messages.getLast();",
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();"], mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();"],
      mainBody: receiverMain },
  ]);
  const entries = buildEwStationProgram().entries;
  entries[0].publicFields = ["lastReply"];
  entries[1].publicFields = ["request"];
  entries[1].peers = [];
  return buildProgramV1({ code, documentText: "// ev09 reply", documentFrom: 0, entries });

}

function buildEv09ForbiddenProgram() {
  const senderMain = [
    ...chargeMainEntry(),
    'ctx.self.send({ deviceId: "nobody" }, { type: "x" });',
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();"], mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();"],
      mainBody: stationReceiverMain() },
  ]);
  return buildProgramV1({
    code, documentText: "// ev09 forbidden send",
    documentFrom: 0, documentTo: 24,
    entries: buildEwStationProgram().entries,
  });
}

function buildEv10Program() {
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const rOutput = ctx.network(\"r.output\");",
    "if (self.tick === 0) rOutput.set(" + signalA + ", 11);",
    "else if (self.tick === 2) rOutput.clear();",
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();"], mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();", "ctx.self.seen = 0;"],
      mainBody: stationReceiverMain() },
  ]);
  return buildProgramV1({
    code, documentText: EW_STATION_DOCUMENT_TEXT,
    documentFrom: ORIGINAL_SOURCE.from, documentTo: ORIGINAL_SOURCE.to,
    entries: buildEwStationProgram().entries,
  });
}

function buildEv11ReadProgram() {
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const rStorage = ctx.network(\"r.storage\");",
    "const gControl = ctx.network(\"g.control\");",
    "self.listR = rStorage.read();",
    "self.listG = gControl.read();",
    "self.missBR = rStorage.get(" + signalB + ");",
    "self.missBG = gControl.get(" + signalB + ");",
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();", "ctx.self.n = 0;"],
      mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();", "ctx.self.seen = 0;"],
      mainBody: stationReceiverMain() },
  ]);
  const entries = buildEwStationProgram().entries;
  entries[0].publicFields = ["listR", "listG", "missBR", "missBG"];
  return buildProgramV1({
    code, documentText: EW_STATION_DOCUMENT_TEXT,
    documentFrom: ORIGINAL_SOURCE.from, documentTo: ORIGINAL_SOURCE.to, entries,
  });
}

function buildEv11MutateProgram() {
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const rStorage = ctx.network(\"r.storage\");",
    "const list = rStorage.read();",
    "const blocked = [false, false, false];",
    "try { list[0] = null; } catch { blocked[0] = true; }",
    "try { list[0].value = 99; } catch { blocked[1] = true; }",
    "try { list[0].signal.name = 'wrong'; } catch { blocked[2] = true; }",
    "self.listR = list;",
    "self.blocked = blocked;",
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();"], mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();"],
      mainBody: stationReceiverMain() },
  ]);
  const entries = buildEwStationProgram().entries;
  entries[0].publicFields = ["listR", "blocked"];
  return buildProgramV1({ code, documentText: "// ev11 mutate read", documentFrom: 0, entries });
}

const ev12Actions = {
  "i32-min": `rOutput.set(${signalA}, -2147483648);`,
  "i32-max": `rOutput.set(${signalA}, 2147483647);`,
  "pulse-i32-min": `rOutput.pulse(${signalA}, -2147483648, 1);`,
  "pulse-i32-max": `rOutput.pulse(${signalA}, 2147483647, 1);`,
  "over-max": `rOutput.set(${signalA}, 2147483648);`,
  "under-min": `rOutput.set(${signalA}, -2147483649);`,
  "float": `rOutput.set(${signalA}, 0.5);`,
  "string": `rOutput.set(${signalA}, "x");`,
  "pulse-over-max": `rOutput.pulse(${signalA}, 2147483648, 1);`,
  "pulse-under-min": `rOutput.pulse(${signalA}, -2147483649, 1);`,
  "pulse-float": `rOutput.pulse(${signalA}, 0.5, 1);`,
  "pulse-string": `rOutput.pulse(${signalA}, "x", 1);`,
  "pulse-dur-0": `rOutput.pulse(${signalA}, 1, 0);`,
  "pulse-dur-neg": `rOutput.pulse(${signalA}, 1, -1);`,
  "pulse-dur-float": `rOutput.pulse(${signalA}, 1, 1.5);`,
  "pulse-max-safe": `rOutput.pulse(${signalA}, 1, Number.MAX_SAFE_INTEGER);`,
  "pulse-over-safe": `rOutput.pulse(${signalA}, 1, Number.MAX_SAFE_INTEGER + 1);`,
  "pulse-two-steps": `rOutput.pulse(${signalA}, 1, 1);`,
};

export const EV12_VARIANTS = Object.freeze(Object.keys(ev12Actions));

function buildEv12Program(variant) {
  const body = ev12Actions[variant];
  if (!body) throw new Error("неизвестный вариант EV-12 " + variant);
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const rOutput = ctx.network(\"r.output\");",
    "if (self.tick === 0) { " + body + " }",
  ];
  const code = buildEventsModuleSource([
    { entry: "Sender", deviceId: "sender", initBody: ["ctx.charge();"], mainBody: senderMain },
    { entry: "Receiver", deviceId: "receiver", initBody: ["ctx.charge();"],
      mainBody: stationReceiverMain() },
  ]);
  return buildProgramV1({
    code, documentText: "// ev12 " + variant,
    documentFrom: 0,
    entries: buildEwStationProgram().entries,
  });
}

function buildEv13Program() {
  const clockMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "const r = ctx.network(\"r.output\");",
    `const a = r.get(${signalA});`,
    "self.pairs = self.pairs || [];",
    "self.pairs.push([self.tick, a]);",
    "if (self.tick === 1) r.pulse(" + signalA + ", 10, 1);",
  ];
  const code = buildEventsModuleSource([
    { entry: "Clock", deviceId: "clock", initBody: ["ctx.charge();", "ctx.self.pairs = [];"],
      mainBody: clockMain },
  ]);
  return buildSingleEntryProgram({
    entry: "Clock",
    deviceId: "clock",
    code,
    documentText: "Clock {\n}",
    publicFields: ["pairs"],
    networks: [{ path: "r.output", networkId: "R", directions: ["in", "out"] }],
    peers: [],
  });
}

function buildEv14Program(variant) {
  const randBody = (id) => [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "if (self.tick === 0) {",
    "  self.buf.push(self.random());",
    "  self.buf.push(self.random());",
    "} else if (self.tick === 1) {",
    "  self.buf.push(self.randomInt(-2147483648, -2147483648));",
    "  self.buf.push(self.randomInt(2147483647, 2147483647));",
    "  self.buf.push(self.randomInt(-2147483648, 2147483647));",
    "}",
    "self._id = " + JSON.stringify(id) + ";",
  ];
  const initRand = [
    "ctx.charge();",
    "const self = ctx.self;",
    "self.buf = [];",
    "self.buf.push(self.random());",
    "self.buf.push(self.random());",
  ];
  const rows = [
    { entry: "Ra", deviceId: "ra", initBody: initRand, mainBody: randBody("ra") },
    { entry: "Rb", deviceId: "rb", initBody: initRand, mainBody: randBody("rb") },
  ];
  if (variant === "swapped") rows.reverse();
  const code = buildEventsModuleSource(rows);
  const entries = rows.map(({ entry, deviceId }) => ({
    entry, deviceId, sectionId: MODULE_SECTION_ID, publicFields: ["buf"], networks: [], peers: [],
  }));
  return buildProgramV1({
    code, documentText: "// ev14 random",
    documentFrom: 0, documentTo: 16,
    entries,
  });
}

function buildEv14InvalidProgram(variant) {
  const checks = {
    "min-max-swap": "self.randomInt(1, 0);",
    "min-under": "self.randomInt(-2147483649, 0);",
    "max-over": "self.randomInt(0, 2147483648);",
    "random-float-arg": "self.randomInt(0.5, 1);",
  };
  const senderMain = [
    ...chargeMainEntry(),
    "const self = ctx.self;",
    "if (self.tick === 1) { " + checks[variant] + " }",
  ];
  const code = buildEventsModuleSource([
    { entry: "Ra", deviceId: "ra", initBody: ["ctx.charge();"], mainBody: senderMain },
  ]);
  return buildSingleEntryProgram({
    entry: "Ra", deviceId: "ra", code, documentText: "Ra {\n}",
    publicFields: [], networks: [], peers: [],
  });
}

function buildEv02Program(variant) {
  const parentMain = [
    ...chargeMainEntry(),
    'const r = ctx.network("r.storage");',
    `ctx.self.n = r.get(${signalA});`,
  ];
  const concreteParent = variant !== "abstract";
  const code = buildEventsModuleSource([
    { entry: "Parent", deviceId: "parent", initBody: ["ctx.charge();"], mainBody: parentMain },
    { entry: "Child", deviceId: "child",
      initBody: ["init_parent(ctx);", "ctx.charge();", "ctx.self.n = 0;"],
      mainBody: variant === "super-plus"
        ? ["ctx.charge();", "main_parent(ctx);", "ctx.self.n += 1;"]
        : ["main_parent(ctx);"] },
  ]);
  const childStart = code.indexOf("function init_child");
  const tableStart = code.indexOf("export const events");
  const childRowStart = code.indexOf('  {\n    entry: "Child",', tableStart);
  const parentDeclaration = concreteParent ? "Parent" : "abstract Parent";
  const source1 = parentDeclaration + " {\n  main() { this.n = r.storage.get(A) }\n}";
  const source2 = "Child extends Parent {\n  constructor() { super(); this.n = 0 }\n" +
    (variant === "super-plus" ? "  main() { super.main(); this.n += 1 }\n" : "") + "}";
  const table = concreteParent ? code.slice(tableStart) : code.slice(tableStart, tableStart + "export const events = [\n".length) +
    code.slice(childRowStart);
  const entries = [{
    entry: "Child", deviceId: "child", sectionId: "s2", publicFields: ["n"],
    networks: [{ path: "r.storage", networkId: "R2", directions: ["in"] }], peers: [],
  }];
  if (concreteParent) entries.unshift({
    entry: "Parent", deviceId: "parent", sectionId: "s1", publicFields: ["n"],
    networks: [{ path: "r.storage", networkId: "R1", directions: ["in"] }], peers: [],
  });
  const part = (sectionId, code, source) => ({ sectionId, code, map: [{
    generated: { from: 0, to: code.length },
    original: { sectionId, kind: "events", documentRevision: 7, from: 0, to: source.length },
  }] });
  return { version: 1, entries, modules: [
    part("s1", code.slice(0, childStart), source1),
    part("s2", code.slice(childStart, tableStart) + table, source2),
  ] };
}

export function programForScenario(scenario, variant = "default") {
  switch (scenario) {
    case "guard":
      return guardInput(variant).program;
    case "station":
      return buildEv07Program();
    case "ev01":
      return buildEwStationProgram();
    case "ev03":
      if (variant === "forbidden-peer-write") return buildEv03ForbiddenProgram();
      return buildEv03Program(variant);
    case "ev04":
      return buildEv04Program();
    case "ev05":
      return buildEv05Program();
    case "ev06":
      if (variant === "clear-signal") return buildEv06ClearSignalProgram();
      return buildEv06Program();
    case "ev07":
      return buildEv07Program();
    case "ev08":
      return buildEv08Program();
    case "ev09":
      if (variant === "forbidden-address") return buildEv09ForbiddenProgram();
      return buildEv09Program(variant);
    case "ev10":
      return buildEv10Program();
    case "ev11":
      if (variant === "mutate-read") return buildEv11MutateProgram();
      return buildEv11ReadProgram();
    case "ev12":
      return buildEv12Program(variant);
    case "ev13":
      return buildEv13Program();
    case "ev14":
      if (variant.startsWith("invalid-")) return buildEv14InvalidProgram(variant.slice("invalid-".length));
      return buildEv14Program(variant);
    case "ev02":
      return buildEv02Program(variant);
    default:
      throw new Error("program " + scenario + "/" + variant);
  }
}

export { EW_STATION_NATIVE_CODE, EVENTS_DOCUMENT_TEXT };
