import { Catalog } from "../catalog/index.js";
import { Engine } from "../engine/index.js";
import { bindWorker, createChannel } from "../workers/index.js";

const ok = (value = null) => ({ ok: true, value });
const fault = (code) => ({ ok: false, error: { code, retryable: code === "busy" } });
const uuid = (value) => typeof value === "string" &&
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const natural = (n) => Number.isSafeInteger(n) && n >= 0;

function fields(input, required, optional = []) {
  return input !== null && typeof input === "object" && !Array.isArray(input) &&
    required.every((key) => Object.hasOwn(input, key)) &&
    Object.keys(input).every((key) => required.includes(key) || optional.includes(key));
}

async function loadFile(path) {
  const response = await fetch(new URL("../../" + path, import.meta.url));
  if (!response.ok) throw new Error("Не удалось загрузить каталог");
  return response.json();
}

let current;
let changing = false;

// Сериализация нужна и между разными портами Analysis и Application.
function change(validate, handle) {
  return {
    type: "change", validate,
    async handle(input, context) {
      if (changing) return fault("busy");
      changing = true;
      try {
        return await handle(input, context);
      } finally {
        changing = false;
      }
    },
  };
}

function analysisOperations(scope, connected) {
  function valid(data) {
    return fields(data, ["projectId", "sessionId", "projectRevision", "analysisId", "schemeId", "definition"]) &&
      data.projectId === scope.projectId && data.sessionId === scope.sessionId && natural(data.projectRevision) &&
      uuid(data.analysisId) && uuid(data.schemeId) && data.definition?.schemeId === data.schemeId;
  }

  async function load({ definition, ...receipt }) {
    if (current && receipt.projectRevision < current.receipt.projectRevision) return fault("stale");
    const catalog = await Catalog.open(definition.profile, loadFile);
    if (!connected()) return fault("stale");
    if (!catalog.ok) return catalog;
    const facts = catalog.value.getEngineData();
    if (!facts.ok) return facts;
    const circuit = Engine.createCircuit(definition, facts.value);
    if (!circuit.ok) return circuit;
    // Эквивалентность нормализованных данных удостоверяет Analysis своим schemeId.
    if (current?.receipt.schemeId === receipt.schemeId) current.receipt = receipt;
    else current = { receipt, circuit: circuit.value, simulation: null, generation: 0 };
    return ok(receipt);
  }

  return { load: change(valid, load) };
}

function withAnalysis(handle) {
  return (input, { header }) => {
    if (!current) return fault("not-ready");
    if (input.analysisId !== current.receipt.analysisId || header.generation < current.generation) {
      return fault("stale");
    }
    return handle(input, header);
  };
}

const forAnalysis = (input) => fields(input, ["analysisId"]) && uuid(input.analysisId);
const forStep = (input) => fields(input, ["analysisId"], ["count"]) && uuid(input.analysisId) &&
  (input.count === undefined || natural(input.count) && input.count > 0);
const signal = (input) => fields(input, ["analysisId", "networkId", "channel"]);

function read(validate, query) {
  return {
    type: "read", validate: (input) => validate(input) && uuid(input.analysisId),
    handle: withAnalysis((input) => current.simulation ? query(current.simulation, input) : fault("not-ready")),
  };
}

const clientOperations = {
  createSimulation: change(forAnalysis, withAnalysis(async (_, header) => {
    const created = await current.circuit.createSimulation();
    if (!created.ok) return created;
    current.simulation = created.value;
    current.generation = header.generation;
    return ok();
  })),
  step: change(forStep, withAnalysis(({ count }) =>
    current.simulation ? current.simulation.step(count) : fault("not-ready"))),
  reset: change(forAnalysis, withAnalysis((_, header) => {
    current.simulation = null;
    current.generation = header.generation + 1;
    return ok();
  })),
  read: read(signal, (simulation, { networkId, channel }) => simulation.read(networkId, channel)),
  getContributions: read(signal, (simulation, { networkId, channel }) =>
    simulation.getContributions(networkId, channel)),
  getDeviceState: read((input) => fields(input, ["analysisId", "id"]),
    (simulation, { id }) => simulation.getDeviceState(id)),
  getChanges: read((input) => fields(input, ["analysisId", "base"]),
    (simulation, { base }) => simulation.getChanges(base)),
};

bindWorker({
  connect({ role, scope, epoch, from, to, port }) {
    if (role !== "Simulation" || to !== role || !["Analysis", "Application"].includes(from)) {
      throw new Error("Неизвестный порт Simulation");
    }
    let connected = true;
    const operations = from === "Analysis" ? analysisOperations(scope, () => connected) : clientOperations;
    const channel = createChannel({ port, scope, epoch, operations });
    return {
      close(reason) {
        connected = false;
        channel.close(reason);
      },
    };
  },
  release() {
    current = null;
  },
});
