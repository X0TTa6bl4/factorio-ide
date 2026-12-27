import { Catalog } from "../../../src/catalog/index.js";
import { Engine } from "../../../src/engine/index.js";
import { stationScenario, SIGNAL_A, SIGNAL_C } from "./station.mjs";
import { EW11_MUTATIONS, tamper } from "./program-ew11-tamper.mjs";
import { programFor, seal } from "./trusted-variant-publication.mjs";
import { check } from "../workers/observe.mjs";

function value(result) {
  check(result.ok === true, "реальный base / Engine " + result.error?.code + " " + result.error?.path);
  return result.value;
}

const B = { type: "virtual", name: "signal-B", quality: "normal" };

export async function sessionInputs({ testId, kind, labels, expectedSeal, prefix }) {
  const catalog = value(await Catalog.open("base", async (path) => {
    const response = await fetch(prefix + "/" + path);
    check(response.ok, "Catalog " + path);
    return response.json();
  }));
  const facts = value(catalog.getEngineData());
  for (const channel of [SIGNAL_A, B, SIGNAL_C]) value(catalog.validateSignal(channel));

  const program = programFor(testId, kind);
  const independent = await seal({ ...labels, program });
  check(independent === expectedSeal, "Program или метки до подмены отличаются от доверенной выдачи");
  if (testId === "EW-11" && EW11_MUTATIONS.includes(kind)) {
    const definition = stationScenario(facts);
    definition.program = program;
    value(Engine.createCircuit(structuredClone(definition), facts));
    tamper(definition, kind);
    value(Engine.createCircuit(definition, facts));
    check(await seal({ ...labels, program }) !== independent, "подмена не изменила Program");
  }
  return { program, facts };
}

// Контроль независимого пути E02 в том же SimulationWorker после запрета исполнения.
export async function ordinaryChain(facts) {
  const definition = {
    profile: facts.profile, version: facts.version, schemeId: crypto.randomUUID(),
    networks: [{ id: "n1", color: "red" }, { id: "n2", color: "green" }, { id: "n3", color: "red" }],
    devices: [
      { id: "src", type: "constant", input: [], output: ["n1"], enabled: true,
        signals: [{ signal: SIGNAL_A, constant: 10 }] },
      { id: "mul", type: "arithmetic", input: ["n1"], output: ["n2"],
        leftOperand: { signal: SIGNAL_A, source: ["red"] },
        rightOperand: { constant: 2 }, operation: "MUL", outputSignal: B },
      { id: "add", type: "arithmetic", input: ["n2"], output: ["n3"],
        leftOperand: { signal: B, source: ["green"] },
        rightOperand: { constant: 5 }, operation: "SUM", outputSignal: SIGNAL_C },
    ],
  };
  const circuit = value(Engine.createCircuit(definition, facts));
  const simulation = value(await circuit.createSimulation());
  const first = value(await simulation.step());
  return [first.tick, value(simulation.read("n1", SIGNAL_A)), value(simulation.read("n2", B)),
    value(simulation.read("n3", SIGNAL_C))];
}
