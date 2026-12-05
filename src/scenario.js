/** Запуск init, before и after. Фазы идут по eventOrder, иначе по порядку запроса. */

import { beginAddressTick } from "./event-addresses.js";
import { declaresPhase, runScript } from "./event.js";

function phaseViews(request) {
  const devices = Array.isArray(request.devices) ? request.devices : [];
  if (request.phase !== "before" && request.phase !== "after") return devices;
  const order = Array.isArray(request.eventOrder) ? request.eventOrder : null;
  if (!order || order.length === 0) return devices;
  const rank = new Map();
  order.forEach((id, index) => {
    if (typeof id === "string" && !rank.has(id)) rank.set(id, index);
  });
  return devices.map((view, index) => ({ view, index })).sort((left, right) => {
    const leftRank = rank.has(left.view.id) ? rank.get(left.view.id) : order.length + left.index;
    const rightRank = rank.has(right.view.id) ? rank.get(right.view.id) : order.length + right.index;
    return leftRank - rightRank || left.index - right.index;
  }).map((item) => item.view);
}

function scheduled(request, view) {
  if (request.phase === "init") return true;
  const run = view.run;
  if (run.every_tick) return true;
  if (run.input_changed && view.inputChanged === true) return true;
  if (view.messages.length > 0) return true;
  if (view.wakes.includes(request.tick)) return true;
  return false;
}

function shouldRun(request, view, device) {
  if (request.phase === "before" || request.phase === "after") {
    return declaresPhase(device, request.phase);
  }
  if (request.phase === "step" && (declaresPhase(device, "before") || declaresPhase(device, "after"))) {
    return false;
  }
  return scheduled(request, view);
}

export function runPrepare(request, byId) {
  beginAddressTick(request);
  const ids = new Map();
  for (const [id, device] of byId) ids.set(device, id);
  const devices = [];
  for (const view of phaseViews(request)) {
    const device = byId.get(view.id);
    if (!device) continue;
    if (!shouldRun(request, view, device)) continue;
    devices.push(runScript(device, {
      id: view.id,
      phase: request.phase,
      tick: request.tick,
      nextTick: request.nextTick,
      profile: request.profile,
      view,
      ids,
      byId,
    }));
  }
  return {
    runId: request.runId,
    revision: request.revision,
    stepId: request.stepId,
    phase: request.phase,
    tick: request.tick,
    devices,
  };
}

export function createScenarioExecutor(records, profile) {
  const byId = new Map();
  for (const record of records) {
    if (record.event) byId.set(record.id, record.device);
  }
  return {
    replayInit: true,
    phases: records.filter((record) => record.event).map((record) => ({
      before: declaresPhase(record.device, "before"),
      after: declaresPhase(record.device, "after"),
    })),
    prepare(request) {
      return runPrepare({ ...request, profile }, byId);
    },
  };
}
