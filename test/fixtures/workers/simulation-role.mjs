import { bindWorker, createChannel } from "../../../src/workers/index.js";
import { check, hold, until, wait } from "./observe.mjs";
import { definition, id, packet } from "./simulation-inputs.mjs";
import { counters, inputs, sum } from "./summation.mjs";

const role = new URL(location.href).searchParams.get("role");
const ok = (value = null) => ({ ok: true, value });
const operation = (type, handle) => ({ type, handle, validate: () => true });
const applied = [];
const resume = hold();
let direct;
let client;
let arrays;
let corruptScope = false;

// Полный load остаётся в Worker и в отрицательной проверке направления.
function sender({ port, scope, epoch }) {
  const post = port.postMessage.bind(port);
  port.postMessage = (data, transfer) => {
    if (corruptScope && data.kind === "request") {
      // Один испорченный пакет уже после валидатора отправителя.
      corruptScope = false;
      data = { ...data, payload: { ...data.payload, sessionId: id() } };
    }
    post(data, transfer);
  };
  const channel = createChannel({
    port, scope, epoch, operations: { load: operation("change") },
    apply: (result, header) => applied.push({ result, header }),
  });
  return { channel, scope, epoch, seq: 0 };
}

async function publish({ shape, profile, change, ...metadata }) {
  const link = change === "client" ? client : direct;
  const input = definition(shape, profile, metadata.schemeId);
  if (change === "schemeId") input.schemeId = id();
  if (change === "output") delete input.devices[2].output;
  if (change === "version") input.version = "0.0.0";
  corruptScope = change === "scope";
  const load = packet(link.scope, link.epoch, "load", {
    ...link.scope, ...metadata, definition: input,
  }, true, "load", ++link.seq);
  const result = await wait(link.channel.request(load), "доставка load");
  check(applied.at(-1)?.header.requestId === load.requestId, "нет подтверждённого ответа load");
  return result;
}

async function calculate({ sample: index }, context) {
  arrays ??= inputs().arrays;
  const meter = counters();
  const result = await sum(arrays[index], {}, context, meter, async (event, count) => {
    if (index === 0 && event === "first") {
      self.postMessage({ fixture: "first", count });
      await wait(resume.promise, "продолжение A");
      await until(context.cancelled, "сигнал отмены внутри A");
      meter.before = meter.reads;
    }
  });
  const { reads, writes, before, observed, stopped } = meter;
  self.postMessage({ fixture: "finished", index, reads, writes, before, observed, stopped });
  return result;
}

self.addEventListener("message", ({ data, ports }) => {
  if (data.fixture === "resume") resume.resolve();
  if (data.fixture === "client") {
    client = sender({ ...data, port: ports[0] });
    self.postMessage({ fixture: "client-ready" });
  }
});

bindWorker({
  connect(link) {
    if (role === "Receiver") {
      // WS-00 проверяет только доставку DTO. Здесь нет запуска или расчёта.
      return createChannel({ ...link, operations: { load: operation("change", () => ok()) } });
    }
    check(link.role === "Analysis", "неверное назначение Worker");
    if (link.from === "Analysis") {
      direct = sender(link);
      return direct.channel;
    }
    return createChannel({ ...link, operations: {
      publish: operation("read", publish),
      calculate: { ...operation("read", calculate), replaceable: true },
      ping: operation("read", () => ok(link.epoch)),
    } });
  },
  release() {
    resume.resolve();
    client?.channel.close();
    return ok();
  },
});
