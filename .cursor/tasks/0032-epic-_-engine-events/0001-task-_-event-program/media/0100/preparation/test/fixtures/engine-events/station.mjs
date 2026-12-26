/** Контрольная станция событий (0100) — свежая Definition с UUID и каналами E02. */

export const STATION_SCHEME_ID = "bb34e36a-19bc-49c9-b57f-22f873fe804c";

function virtual(letter) {
  return Object.freeze({ type: "virtual", name: `signal-${letter}`, quality: "normal" });
}

export const SIGNAL_A = virtual("A");
export const SIGNAL_C = virtual("C");

export const MODULE_SECTION_ID = "s";
export const MODULE_DOCUMENT_REVISION = 7;

/** Метка Program.code, собирается в рантайме (полная строка не в исходнике файла). */
export function programCompileProbe() {
  return ["fl-logic-ep-", "program-", "compile-", "probe-", "0032-", "0100"].join("");
}

/** Исходный текст документа (поставщик). Engine его не получает. */
export const EVENTS_DOCUMENT_TEXT = [
  "// подготовка раздела s, revision 7",
  "Sender {",
  "  main() {",
  "    this.n = this.n + 1;",
  "    this.obsA_O = r.output.get(Signal.A);",
  "    this.obsC_G = g.control.get(Signal.C);",
  "    this.obsA_R = r.storage.get(Signal.A);",
  "    const aOnR = r.storage.get(Signal.A);",
  "    r.output.set(Signal.A, aOnR + 1);",
  "    if (this.tick === 4) {",
  "      this.send(S.Receiver, { type: \"sample\", data: { value: 10 } });",
  "    }",
  "  }",
  "}",
  "Receiver {",
  "  main() {",
  "    this.seen = r.output.get(Signal.A);",
  "    this.mail = this.messages.getNew();",
  "  }",
  "}",
].join("\n");

export const EVENTS_DOCUMENT_LENGTH = EVENTS_DOCUMENT_TEXT.length;

const ORIGINAL_FROM = EVENTS_DOCUMENT_TEXT.indexOf("Sender {");
const ORIGINAL_TO = EVENTS_DOCUMENT_TEXT.length;

export const ORIGINAL_SOURCE = Object.freeze({
  sectionId: MODULE_SECTION_ID,
  kind: "events",
  documentRevision: MODULE_DOCUMENT_REVISION,
  from: ORIGINAL_FROM,
  to: ORIGINAL_TO,
});

function assembleModuleCode() {
  const probeLine = ["// ", programCompileProbe()].join("");
  return [
    probeLine,
    "// \uD800\uDC00 span-probe",
    "Sender {",
    "  main() {",
    "    this.n = this.n + 1;",
    "    this.obsA_O = r.output.get(Signal.A);",
    "    this.obsC_G = g.control.get(Signal.C);",
    "    this.obsA_R = r.storage.get(Signal.A);",
    "    const aOnR = r.storage.get(Signal.A);",
    "    r.output.set(Signal.A, aOnR + 1);",
    "    if (this.tick === 4) {",
    "      this.send(S.Receiver, { type: \"sample\", data: { value: 10 } });",
    "    }",
    "  }",
    "}",
    "Receiver {",
    "  main() {",
    "    this.seen = r.output.get(Signal.A);",
    "    this.mail = this.messages.getNew();",
    "  }",
    "}",
  ].join("\n");
}

let cachedModuleCode;

/** Подготовленный code модуля (не исполняется в тестах 0001). */
export function moduleCode() {
  if (cachedModuleCode === undefined) cachedModuleCode = assembleModuleCode();
  return cachedModuleCode;
}

export function moduleCodeLength() {
  return moduleCode().length;
}

function buildModuleMap() {
  const length = moduleCodeLength();
  return [{
    generated: { from: 0, to: length },
    original: {
      sectionId: ORIGINAL_SOURCE.sectionId,
      kind: ORIGINAL_SOURCE.kind,
      documentRevision: ORIGINAL_SOURCE.documentRevision,
      from: ORIGINAL_SOURCE.from,
      to: ORIGINAL_SOURCE.to,
    },
  }];
}

export function buildProgram() {
  const code = moduleCode();
  return {
    version: 1,
    modules: [{
      sectionId: MODULE_SECTION_ID,
      code,
      map: buildModuleMap(),
    }],
    entries: [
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
        networks: [
          { path: "r.output", networkId: "O", directions: ["in"] },
        ],
        peers: [{ path: "S.Sender", deviceId: "sender" }],
      },
    ],
  };
}

const STATION_NETWORKS = Object.freeze([
  { id: "R", color: "red" },
  { id: "O", color: "red" },
  { id: "G", color: "green" },
]);

function stationDevices() {
  return [
    {
      id: "src",
      type: "constant",
      input: [],
      output: ["R"],
      enabled: true,
      signals: [{ signal: { ...SIGNAL_A }, constant: 10 }],
    },
    {
      id: "anchor",
      type: "constant",
      input: [],
      output: ["O"],
      enabled: true,
      signals: [],
    },
    {
      id: "green",
      type: "constant",
      input: [],
      output: ["G"],
      enabled: true,
      signals: [{ signal: { ...SIGNAL_C }, constant: 3 }],
    },
    {
      id: "sender",
      type: "event",
      entry: "Sender",
      input: ["R", "O", "G"],
      output: ["O"],
    },
    {
      id: "receiver",
      type: "event",
      entry: "Receiver",
      input: ["O"],
      output: [],
    },
  ];
}

/** @param {{ profile: string, version: string }} facts */
export function stationScenario({ profile, version }) {
  return {
    schemeId: STATION_SCHEME_ID,
    profile,
    version,
    networks: structuredClone(STATION_NETWORKS),
    devices: structuredClone(stationDevices()),
    program: structuredClone(buildProgram()),
  };
}

export const expectedConnections = Object.freeze({
  R: Object.freeze([
    { networkId: "R", deviceId: "src", directions: ["out"] },
    { networkId: "R", deviceId: "sender", directions: ["in"] },
  ]),
  O: Object.freeze([
    { networkId: "O", deviceId: "anchor", directions: ["out"] },
    { networkId: "O", deviceId: "sender", directions: ["in", "out"] },
    { networkId: "O", deviceId: "receiver", directions: ["in"] },
  ]),
  G: Object.freeze([
    { networkId: "G", deviceId: "green", directions: ["out"] },
    { networkId: "G", deviceId: "sender", directions: ["in"] },
  ]),
});

export const expectedDeviceIds = Object.freeze(["src", "anchor", "green", "sender", "receiver"]);
export const expectedNetworkIds = Object.freeze(["R", "O", "G"]);