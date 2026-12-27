// Устанавливается в самом Worker до bindWorker. Не регистрирует операций Project.
import { check, on } from "../workers/observe.mjs";
import { serveProbe } from "./pw-bootstrap-tools.mjs";
import { modeObservation, watchPort } from "./pw-delivery.mjs";

export const published = {};
const clients = [];
const links = new Map();
const boots = [];
let delayBootstrap = false;

on.call(self, "message", ({ data, ports }) => {
  if (data?.kind === "bootstrap") {
    const tap = watchPort(ports[0]);
    if (delayBootstrap) tap.pause = () => true;
    boots.push(tap);
  }
  if (data?.kind !== "connect") return;
  if (data.from === "Application") clients.push(watchPort(ports[0]));
  if (data.from === "Project") {
    const tap = watchPort(ports[0]);
    tap.port.start();
    links.set(data.to, tap);
  }
});

const gets = [];
const fetchNative = globalThis.fetch.bind(globalThis);
let spoil = null;
globalThis.fetch = async (input, init) => {
  const url = new URL(input?.url ?? input, location.href);
  if (!url.pathname.includes("/signal-catalog/")) return fetchNative(input, init);
  const hit = { path: url.pathname, method: init?.method ?? input?.method ?? "GET" };
  gets.push(hit);
  if (spoil && hit.path.endsWith("/" + spoil.file)) {
    hit.fault = spoil.fault;
    spoil = null;
    if (hit.fault === "missing") return new Response(null, { status: 404 });
    const original = await fetchNative(input, init);
    check(original.ok, "подлинный файл профиля");
    const body = await original.json();
    hit.original = body.profile;
    body.profile = body.profile === "base" ? "space-age" : "base";
    return Response.json(body);
  }
  const response = await fetchNative(input, init);
  hit.status = response.status;
  return response;
};

serveProbe(async (action, args) => {
  const boot = boots.at(-1);
  switch (action) {
    case "published": return { lastPublishOperationId: published };
    case "mode": return modeObservation(args.cell);
    case "catalog": return gets;
    case "spoil": spoil = args; return;
    case "pause-next": delayBootstrap = true; return;
    case "bootstrap-waiting": return boot.delayed[0]?.requestId;
    case "old-bootstrap": {
      const saved = boots.at(-2).log.find((e) => e.kind === "send").packet;
      check(!boot.closed && boot.delayed.length === 1, "открытый bootstrap");
      boot.port.postMessage(saved);
      return saved;
    }
    case "resume-bootstrap":
      delayBootstrap = false;
      boot?.release();
      return;
    case "client-wire": return clients.flatMap(({ log }) =>
      log.filter(({ packet }) => !args?.requestId || packet.requestId === args.requestId));
    case "client-ports": return clients.map((tap) => ({ closed: tap.closed }));
    case "repeat-reply": {
      const tap = clients.find((c) => c.log.some(({ packet }) => packet.requestId === args.requestId));
      const saved = tap.log.find(({ kind, packet }) => kind === "send" && packet.requestId === args.requestId);
      tap.port.postMessage(saved.packet);
      return;
    }
    case "direct-fence":
      for (const link of links.values()) await link.fence();
      return;
    case "direct-wire": {
      const { log } = links.get(args.role);
      // В PW-12 содержание исходного снимка сверяется внутри получателя.
      return log.slice(args.start ?? 0).map((entry) => {
        if (!args.large || entry.packet.op !== "snapshot" || entry.packet.kind !== "request") return entry;
        const { payload, ...packet } = entry.packet;
        return { kind: entry.kind, packet };
      });
    }
    case "repeat-request": {
      const tap = links.get(args.role);
      const saved = tap.log.find(({ packet }) => packet.kind === "request" && packet.op === args.op);
      tap.port.postMessage(saved.packet);
      return;
    }
    default: throw new Error("Неизвестная проба Project " + action);
  }
});

// Необработанное исключение доходит до слушателя error менеджера 0031.
on.call(self, "message", ({ data }) => {
  if (data?.fixture === "pw-crash") throw new Error("PW-13: потеря владельца");
});
