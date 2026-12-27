import { host } from "../workers/event-port-stand.mjs";
import { check } from "../workers/observe.mjs";
import {
  openTurnsClient,
  runE02Check,
  runE02Worker,
  runRandomPortControl,
} from "./event-turns-session.mjs";
import { runCase } from "./turns-cases.mjs";

let session;
let hostSetup;

async function ensureSession(setup) {
  if (session) return session;
  session = await openTurnsClient(setup);
  return session;
}

self.onmessage = async ({ data }) => {
  try {
    if (data.kind === "host-init") {
      hostSetup = data.setup;
      check(crossOriginIsolated === (data.setup.mode === "atomic") &&
        Boolean(data.cell) === crossOriginIsolated, "режим turns");
      check(self.location.origin === data.setup.appOrigin, "origin клиента");
      check(/\[native code\]/.test(String(self.setTimeout)), "таймер клиента");
      if (data.cell) Atomics.add(data.cell, 0, 1);
      self.postMessage({ kind: "host-ready" });
      return;
    }
    if (data.kind === "rpc") {
      const setup = data.setup ?? hostSetup;
      let result;
      switch (data.op) {
        case "open": {
          const opened = await ensureSession(setup);
          if (opened.unavailable) {
            result = { unavailable: opened.unavailable };
          } else {
            const { route, analysisId, scope } = opened.meta;
            result = { ok: true, meta: { route, analysisId, scope } };
          }
          break;
        }
        case "requireOpen": {
          const opened = await ensureSession(setup);
          if (opened.unavailable) {
            throw new Error("SESSION_UNAVAILABLE:" + opened.unavailable);
          }
          result = { ok: true };
          break;
        }
        case "ef-arm-revocation":
        case "ef-release-revocation":
          result = await host(data.op, data.args);
          break;
        case "ef-release-frame":
          result = await host("dispose", { attempt: data.args.attempt });
          break;
        case "ef-inspect": {
          const { action, fields, attempt } = data.args;
          result = await host("inspect", { attempt: attempt ?? session.attempt(), action, fields: { fields } });
          break;
        }
        case "ef-control":
          result = await session.control(data.args.action, data.args.params);
          break;
        case "ef-attempt":
          result = await session.attempt();
          break;
        case "step":
          result = await session.step(data.args.count ?? 1);
          break;
        case "read":
          result = await session.read(data.args.networkId, data.args.channel);
          break;
        case "getDeviceState":
          result = await session.getDeviceState(data.args.id);
          break;
        case "getContributions":
          result = await session.getContributions(data.args.networkId, data.args.channel);
          break;
        case "getChanges":
          result = await session.getChanges(data.args.base);
          break;
        case "observe":
          result = await session.observe(data.args.base);
          break;
        case "traffic":
          result = await session.traffic();
          break;
        case "runCase":
          await ensureSession(setup);
          if (session.unavailable) throw new Error("SESSION_UNAVAILABLE:" + session.unavailable);
          result = { outcome: await runCase(data.args.name, session, data.args.variant) };
          break;
        case "e02": {
          if (setup.route === "worker") {
            result = { e02: await runE02Worker(setup) };
          } else {
            result = { e02: await runE02Check(setup) };
          }
          break;
        }
        case "random-port-control":
          result = await runRandomPortControl(setup);
          break;
        case "dispose":
          if (session?.close) await session.close();
          session = undefined;
          result = null;
          break;
        default:
          throw new Error("неизвестная rpc " + data.op);
      }
      self.postMessage({ kind: "rpc-reply", id: data.id, result });
      return;
    }
  } catch (error) {
    if (data.kind === "rpc") {
      self.postMessage({ kind: "rpc-reply", id: data.id, error: error.stack ?? String(error) });
    } else {
      self.postMessage({ kind: "host-ready", error: error.stack ?? String(error) });
    }
  }
};
