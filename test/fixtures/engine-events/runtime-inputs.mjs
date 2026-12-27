import { SIGNAL_A, SIGNAL_C } from "./station.mjs";

export function channelSignal(signal, value) {
  return { signal: { ...signal }, value };
}

/** Первый evaluate: tick=0, base=0, inbox=[], R=[A:10], O=[], G=[C:3]. */
export function evaluateInputsTick0() {
  return {
    base: 0,
    networks: [
      { networkId: "R", signals: [channelSignal(SIGNAL_A, 10)] },
      { networkId: "O", signals: [] },
      { networkId: "G", signals: [channelSignal(SIGNAL_C, 3)] },
    ],
    inbox: [],
  };
}

/** Второй evaluate после commit(…, 1): base=1, O=[A:11]. */
export function evaluateInputsTick1() {
  return {
    base: 1,
    networks: [
      { networkId: "O", signals: [channelSignal(SIGNAL_A, 11)] },
    ],
    inbox: [],
  };
}

export function turnTick0(runId, commandId, stepId) {
  return { runId, commandId, stepId, tick: 0 };
}

export function turnTick1(runId, commandId, stepId) {
  return { runId, commandId, stepId, tick: 1 };
}