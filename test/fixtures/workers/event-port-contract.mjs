/** Контрактные значения стенда EventPort (не подмена продукта). */

export const EMPTY_PROGRAM = Object.freeze({ version: 1, modules: [], entries: [] });
export const PROBE_SEED = "7";
export const EXECUTION_PROFILE = Object.freeze({
  constructorBudget: 100000,
  stepBudget: 100000,
  timeoutMs: 1000,
});

export function emptyInputs() {
  return { base: 0, networks: [], inbox: [] };
}

export function makeTurn(runId, commandId, stepId, tick = 0) {
  return { runId, commandId, stepId, tick };
}

export function evaluatePayload(turn) {
  return { ok: true, value: { ...turn, changes: [] } };
}

export function nullPayload() {
  return { ok: true, value: null };
}

export function preparePayload() {
  return { ok: true, value: [] };
}

export const EVENT_OPS = ["prepare", "evaluate", "commit", "discard", "restore", "close"];