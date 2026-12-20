/** Запуск init и main. На шаге блоки идут по eventOrder, иначе по порядку запроса. */

import { beginAddressTick } from "./event-addresses.js";
import { declaresOwn, runScript } from "./event.js";

function orderedViews(request) {
  const devices = Array.isArray(request.devices) ? request.devices : [];
  if (request.phase === "init") return devices;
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

function shouldRun(request, view, device) {
  void view;
  if (request.phase === "init") return true;
  return request.phase === "step" && declaresOwn(device, "main");
}

export function runPrepare(request, byId) {
  beginAddressTick(request);
  const ids = new Map();
  for (const [id, device] of byId) ids.set(device, id);
  const devices = [];
  for (const view of orderedViews(request)) {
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
    prepare(request) {
      return runPrepare({ ...request, profile }, byId);
    },
  };
}
