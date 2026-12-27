export function state(deviceId, fields = {}, unset = []) {
  return { deviceId, fields, unset };
}

export function change(device, writes = []) {
  return { state: device, writes, messages: [] };
}

export const stationPrepare = [state("sender", { n: 0 }), state("receiver", { seen: 0 })];
const write = { networkId: "O", op: "set",
  signal: { type: "virtual", name: "signal-A", quality: "normal" }, value: 11 };
export const stationFirst = [
  change(state("sender", { n: 1, obsA_O: 0, obsA_R: 10, obsC_G: 3 }), [write]),
  change(state("receiver", { seen: 0, mail: null })),
];
export const stationNext = [
  change(state("sender", { n: 2, obsA_O: 11, obsA_R: 10, obsC_G: 3 }), [write]),
  change(state("receiver", { seen: 11, mail: null })),
];
