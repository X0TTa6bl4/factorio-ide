// Ручные примеры снимков, независимо от проверяющей таблицы и программ.
function row(output, entries, work) {
  return { output, calls: entries ? entries.split(" ") : [], cloneFaults: 0, accessReturned: 0, work };
}
const state = (deviceId, fields = {}, unset = []) => ({ deviceId, fields, unset });
const changed = (s, writes = []) => ({ state: s, messages: [], writes });
const denied = "forbidden-operation";
const over = "budget-exceeded";
function station(n) {
  const seen = n === 1 ? 0 : 11;
  return row([
    changed(state("sender", { n, obsA_O: seen, obsA_R: 10, obsC_G: 3 }),
      [{ op: "set", networkId: "O", signal: { name: "signal-A", quality: "normal", type: "virtual" }, value: 11 }]),
    changed(state("receiver", { seen, mail: null })),
  ], "main_sender main_receiver");
}
const prepared = row([state("sender", { n: 0 }), state("receiver", { seen: 0 })], "init_sender init_receiver");
const probe = (count) => row([changed(state("probe", { nested: { count } }, ["old"]))], "main_probe");
const tree = { numbers: [1, 2, null], nested: { depth: 1 }, flag: true, label: "ok" };
const prepare = (device) => row([state(device)], "init_" + device);
const full = [[100000, 100000, 0]];
const near = [[100000, 99999, 1]];
const double = { budget: [...full, ...full], paid: { paidLoopA: 99999, paidLoopB: 99999 } };
const loop = {
  99998: { paid: { paidLoop: 99998 }, budget: near },
  99999: { paid: { paidLoop: 99999 }, budget: full },
  100000: { paid: { paidLoop: 99999 }, budget: full },
};
export function preparedTrace(testId, kind) {
  switch (testId) {
    case "EW-01": return kind === "syntax" ? [prepare("syntax"),
      row([changed(state("syntax", { values: [4, 6], root: 3, sum: 6, label: "ab" }))], "main_syntax")]
      : [prepared, station(1)];
    case "EW-02": return [prepared, station(1), kind === "bad-base" ? row("base-mismatch") : station(2)];
    case "EW-03": return [row([state("probe", { old: 4, nested: { count: 0 } })], "init_probe"),
      probe(1), probe(1), probe(2)];
    case "EW-04": return [prepared, station(1)];
    case "EW-05": return [prepare("loop"), row(kind === 100000 ? over : [], "main_loop", loop[kind])];
    case "EW-06": return [prepare("method"), row(kind === 99999 ? over : [], "main_method", {
      paid: { paidLoop: kind === 99997 ? 99997 : 99998, spinOnce: 1 }, budget: kind === 99997 ? near : full,
    })];
    case "EW-07": return [
      row([state("map", { data: 49999 })], "init_map"),
      row(kind === 2 ? over : [changed(state("map", { data: 49999, len: 49999, last: 49999 }))],
        "main_map", { paid: { paidElement: 49999, paidHandler: 49999, ...(kind ? { paidMethod0: 1 } : {}) },
          budget: kind ? full : near }),
    ];
    case "EW-08":
      if (kind === "fresh") return [prepared, station(1)];
      if (kind === "dual") return [row([state("dual-a"), state("dual-b")], "init_dual_a init_dual_b", double),
        row([], "main_dual_a main_dual_b", double), row([], "main_dual_a main_dual_b", double)];
      return [row(kind === 100000 ? over : [state("ctor")], "init_ctor", loop[kind])];
    case "EW-09": return [
      prepare("state"), row([changed(state("state", { snapshot: tree }))], "main_state"),
      row("invalid-state", "main_state"),
      row([changed(state("state", { snapshot: tree, recovered: true }))], "main_state"),
    ];
    case "EW-10":
      if (kind.startsWith("init-")) return [row(denied, "init_access")];
      return [row([state("access", { n: 17 }), state("peer", { secret: 42 })], "init_access init_peer"),
        kind === "own" ? row([changed(state("access", { n: 17, readN: 17 }))], "main_access main_peer")
          : row(denied, "main_access")];
    case "EW-11": return [row(denied)];
    case "EW-12": return kind === "station" ? [prepared, station(1)]
      : [row(kind === "blocked" ? "event-isolation-unavailable" : denied)];
    case "EW-13": return kind.startsWith("foreign-") ? [] : [row("event-isolation-unavailable")];
    case "EW-14": return kind === "constructor" ? [row(over, "init_budget")]
      : [prepare("budget"), row(kind === "edge" ? [] : over, "main_budget")];
    default: throw new Error(testId);
  }
}
