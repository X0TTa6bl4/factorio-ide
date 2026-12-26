export const signal = (letter) => ({ type: "virtual", name: "signal-" + letter, quality: "normal" });

// В браузере определение создаёт только отправитель load в фоновом потоке.
export function definition(shape, profile, schemeId) {
  if (typeof document !== "undefined") throw new Error("Definition на странице");
  const networks = [];
  const devices = [];
  const network = (id, color) => networks.push({ id, color });
  function arithmetic(id, from, to, letter, operation, constant, out) {
    const color = networks.find(({ id }) => id === from).color;
    devices.push({
      id, type: "arithmetic", input: [from], output: [to],
      leftOperand: { signal: signal(letter), source: [color] },
      rightOperand: { constant }, operation, outputSignal: signal(out),
    });
  }
  if (shape === "loop") {
    network("R", "red");
    network("G", "green");
    network("H", "green");
    arithmetic("X", "R", "R", "X", "SUM", 1, "X");
    arithmetic("P", "R", "G", "X", "MUL", 1, "Z");
    arithmetic("N", "R", "G", "X", "MUL", -1, "Z");
    arithmetic("Y", "R", "H", "X", "SUM", -1, "Y");
  } else {
    network("n1", "red");
    network("n2", "green");
    devices.push({
      id: "src", type: "constant", input: [], output: ["n1"], enabled: true,
      signals: [{ signal: signal("A"), constant: 10 }],
    });
    arithmetic("mul", "n1", "n2", "A", shape === "SUB" ? "SUB" : "MUL", 2, "B");
    if (shape !== "SUB") {
      network("n3", "red");
      arithmetic("add", "n2", "n3", "B", "SUM", 5, "C");
    }
    if (shape === "reverse") devices.reverse();
    if (shape === "guard") {
      devices.push({ id: "guard", type: "constant", input: [], output: ["n3"], enabled: true, signals: [] });
    }
  }
  return { schemeId, profile, version: "2.1.24", networks, devices };
}

export const id = () => crypto.randomUUID();

export function packet(scope, epoch, op, payload, change, lane = op, seq = 1, generation = 0) {
  return {
    ...scope, protocol: 1, epoch, op, payload, kind: "request", lane, seq, generation,
    requestId: id(), ...(change ? { operationId: id() } : {}),
  };
}
