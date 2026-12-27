/**
 * Исполнимая станция EW (Program v1). Метаданные EP — из station.mjs, code — отдельный нативный модуль.
 */

import {
  EVENTS_DOCUMENT_TEXT,
  MODULE_SECTION_ID,
  ORIGINAL_SOURCE,
  SIGNAL_A,
  SIGNAL_C,
  STATION_SCHEME_ID,
} from "./station.mjs";
import {
  assertProgramV1NativeShape,
  buildEventsModuleSource,
  buildProgramV1,
  chargeMainEntry,
} from "./native-program-v1.mjs";

const signalA = JSON.stringify(SIGNAL_A);
const signalC = JSON.stringify(SIGNAL_C);

export const EW_STATION_DOCUMENT_TEXT = EVENTS_DOCUMENT_TEXT;

const SENDER_MAIN = [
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
];

const RECEIVER_MAIN = [
  ...chargeMainEntry(),
  "const self = ctx.self;",
  `self.seen = ctx.network("r.output").get(${signalA});`,
  "self.mail = self.messages.getNew();",
];

export const EW_STATION_NATIVE_CODE = buildEventsModuleSource([
  {
    entry: "Sender",
    deviceId: "sender",
    initBody: ["ctx.charge();", "ctx.self.n = 0;"],
    mainBody: SENDER_MAIN,
  },
  {
    entry: "Receiver",
    deviceId: "receiver",
    initBody: ["ctx.charge();", "ctx.self.seen = 0;"],
    mainBody: RECEIVER_MAIN,
  },
]);

assertProgramV1NativeShape(EW_STATION_NATIVE_CODE, "EW станция");

const STATION_ENTRIES = Object.freeze([
  {
    entry: "Sender",
    deviceId: "sender",
    sectionId: MODULE_SECTION_ID,
    publicFields: ["n"],
    networks: [
      { path: "r.storage", networkId: "R", directions: ["in"] },
      { path: "r.output", networkId: "O", directions: ["in", "out"] },
      { path: "g.control", networkId: "G", directions: ["in"] },
    ],
    peers: [{ path: "S.Receiver", deviceId: "receiver" }],
  },
  {
    entry: "Receiver",
    deviceId: "receiver",
    sectionId: MODULE_SECTION_ID,
    publicFields: ["seen"],
    networks: [{ path: "r.output", networkId: "O", directions: ["in"] }],
    peers: [{ path: "S.Sender", deviceId: "sender" }],
  },
]);

export function buildEwStationProgram() {
  const program = buildProgramV1({
    code: EW_STATION_NATIVE_CODE,
    documentText: EW_STATION_DOCUMENT_TEXT,
    documentFrom: ORIGINAL_SOURCE.from,
    documentTo: ORIGINAL_SOURCE.to,
    entries: structuredClone(STATION_ENTRIES),
  });
  // Второй фрагмент содержит многобайтный текст. Он делает различимыми порядок,
  // пропуск фрагмента, кодировку и наличие ровно одного LF между ними.
  const code = "// станция 🚉";
  program.modules.push({ sectionId: "note", code, map: [{
    generated: { from: 0, to: code.length },
    original: { sectionId: "note", kind: "events", documentRevision: 7, from: 0, to: code.length },
  }] });
  return program;
}

export { STATION_SCHEME_ID, SIGNAL_A };