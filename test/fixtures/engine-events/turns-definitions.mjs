import {
  SIGNAL_A,
  SIGNAL_C,
  STATION_SCHEME_ID,
  stationScenario,
} from "./station.mjs";
import { buildEwStationProgram } from "./ew-station-program.mjs";
import { programForScenario } from "./turns-programs.mjs";

import { guardInput } from "./guard.mjs";

const B = { type: "virtual", name: "signal-B", quality: "normal" };
const C = SIGNAL_C;
const D = { type: "virtual", name: "signal-D", quality: "normal" };
const H_NET = "H";

function e02Devices() {
  return [
    { id: "src", type: "constant", input: [], output: ["n1"], enabled: true,
      signals: [{ signal: { ...SIGNAL_A }, constant: 10 }] },
    { id: "mul", type: "arithmetic", input: ["n1"], output: ["n2"],
      leftOperand: { signal: { ...SIGNAL_A }, source: ["red"] },
      rightOperand: { constant: 2 }, operation: "MUL", outputSignal: { ...B } },
    { id: "add", type: "arithmetic", input: ["n2"], output: ["n3"],
      leftOperand: { signal: { ...B }, source: ["green"] },
      rightOperand: { constant: 5 }, operation: "SUM", outputSignal: { ...C } },
  ];
}

export function e02Definition(facts) {
  return {
    schemeId: STATION_SCHEME_ID,
    profile: facts.profile,
    version: facts.version,
    networks: [
      { id: "n1", color: "red" },
      { id: "n2", color: "green" },
      { id: "n3", color: "red" },
    ],
    devices: e02Devices(),
  };
}

/** @param {{ scenario: string, variant?: string, facts: object }} input */
export function definitionForScenario({ scenario, variant = "default", facts }) {
  switch (scenario) {
    case "guard":
      return guardInput(variant).definition(facts);
    case "e02":
      return e02Definition(facts);
    case "station":
    case "ev01":
    case "ev03":
    case "ev04":
    case "ev05":
    case "ev06":
    case "ev07":
    case "ev08":
    case "ev09":
    case "ev10":
    case "ev11":
    case "ev12":
    case "ev13":
    case "ev14":
      return stationDefinition(facts, scenario, variant);
    case "ev02":
      return buildEv02Definition(facts, variant);
    default:
      throw new Error("неизвестный сценарий " + scenario);
  }
}

function stationDefinition(facts, scenario, variant) {
  const definition = stationScenario(facts);
  const { devices, networks } = definition;
  definition.program = programForScenario(scenario, variant);
  if (scenario === "ev03" && variant === "reverse") {
    const [sender, receiver] = devices.splice(-2);
    devices.push(receiver, sender);
  }
  if (scenario === "ev06" && variant === "default") {
    devices.find((device) => device.id === "sender").output.push("G");
    devices.find((device) => device.id === "anchor").signals.push({ signal: SIGNAL_A, constant: 3 });
  }
  if (scenario === "ev08") {
    devices.splice(-2, 1,
      { id: "z", type: "event", entry: "ZSender", input: [], output: [] },
      { id: "a", type: "event", entry: "ASender", input: [], output: [] });
  }
  if (scenario === "ev10") {
    networks.push({ id: H_NET, color: "red" });
    devices.push({
      id: "hub", type: "constant", input: [], output: [H_NET], enabled: true,
      signals: [{ signal: D, constant: 7 }],
    });
  }
  if (scenario === "ev13") {
    definition.devices = buildEv13Devices();
    definition.networks = networks.filter(({ id }) => id === "R");
  }
  if (scenario === "ev14") {
    const randomDevices = [
      { id: "ra", type: "event", entry: "Ra", input: [], output: [] },
      { id: "rb", type: "event", entry: "Rb", input: [], output: [] },
    ];
    if (variant.startsWith("invalid-")) randomDevices.pop();
    if (variant === "swapped") randomDevices.reverse();
    devices.splice(-2, 2, ...randomDevices);
  }
  return definition;
}

function buildEv13Devices() {
  return [
    { id: "src", type: "constant", input: [], output: ["R"], enabled: true,
      signals: [{ signal: { ...SIGNAL_A }, constant: 1 }] },
    { id: "grow", type: "decider", input: ["R"], output: ["R"],
      conditions: [{ leftOperand: { signal: { ...SIGNAL_A }, source: ["red"] },
        operation: "LT", rightOperand: { constant: 60 } }],
      whenTrue: [{ signal: { ...SIGNAL_A }, source: ["red"] }],
      whenFalse: [] },
    { id: "clock", type: "event", entry: "Clock", input: ["R"], output: ["R"] },
  ];
}

function buildEv02Definition(facts, variant) {
  const schemeId = STATION_SCHEME_ID;
  const networks = [
    { id: "R1", color: "red" },
    { id: "R2", color: "red" },
  ];
  const devices = [
    { id: "src1", type: "constant", input: [], output: ["R1"], enabled: true,
      signals: [{ signal: { ...SIGNAL_A }, constant: 2 }] },
    { id: "src2", type: "constant", input: [], output: ["R2"], enabled: true,
      signals: [{ signal: { ...SIGNAL_A }, constant: 5 }] },
    { id: "parent", type: "event", entry: "Parent",
      input: ["R1"], output: [] },
    { id: "child", type: "event", entry: "Child", input: ["R2"], output: [] },
  ];
  if (variant === "abstract") devices.splice(2, 1);
  return {
    schemeId,
    profile: facts.profile,
    version: facts.version,
    networks,
    program: programForScenario("ev02", variant),
    devices,
  };
}

export function tamperClientCopy(copy, kind) {
  if (kind === "ep10-peer") {
    copy.program.entries[0].peers[0].deviceId = "missing";
    return copy;
  }
  if (kind === "ep10-program") {
    copy.program.modules[0].code = copy.program.modules[0].code.replace("main_sender", "main_broken");
    return copy;
  }
  return copy;
}

export function ew01StationProgram() {
  return buildEwStationProgram();
}
