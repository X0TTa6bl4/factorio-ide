// Чистые утверждения для контрольных данных Node и фактических наблюдений в Worker.
export function requireFact(ok, label) {
  if (!ok) throw new Error(label);
}

// JSON.stringify пропускает undefined, превращает NaN в null и теряет лишние ключи.
export function exact(actual, expected, path) {
  if (Object.is(actual, expected)) return;
  if (actual && expected && typeof actual === "object" && typeof expected === "object" &&
      Array.isArray(actual) === Array.isArray(expected)) {
    const keys = Reflect.ownKeys(actual);
    for (const name of Reflect.ownKeys(expected)) {
      requireFact(Object.hasOwn(actual, name), path + "." + name + " absent");
      exact(actual[name], expected[name], path + "." + name);
    }
    for (const name of keys) requireFact(Object.hasOwn(expected, name), path + "." + String(name) + " extra");
    return;
  }
  const scalar = (x) => typeof x === "object" && x ? "object" : String(x).slice(0, 75);
  throw new Error(path + " expected " + scalar(expected) + " received " + scalar(actual));
}

export function headerOf({ projectId, sessionId, epoch, requestId, op, seq, protocol, lane, generation }) {
  return { projectId, sessionId, epoch, requestId, op, seq, protocol, lane, generation };
}

export function checkExchange(envelope, reply, observed) {
  const h = headerOf(envelope);
  const ack = { ...h, kind: "ack" };
  exact(observed, {
    requests: [{ ...h, operationId: envelope.operationId }],
    entered: [{ requestId: h.requestId, op: h.op }],
    replies: [{ ...h, ok: reply.ok }],
    acks: [ack],
  }, "exchange");
}

export function checkOutcome(op, result, turn) {
  requireFact(result && typeof result.ok === "boolean", op + " Result");
  if (!result.ok) {
    exact(Object.keys(result).sort(), ["error", "ok"], op + " отказ без значения");
    exact(result.error.retryable, false, op + " retryable");
    requireFact(typeof result.error.code === "string", op + " error.code");
    return result.error.code;
  }
  exact(Object.keys(result).sort(), ["ok", "value"], op + " Result");
  if (op !== "evaluate") return result.value;
  const { changes, ...labels } = result.value;
  exact(labels, turn, "Turn");
  return changes;
}

export function checkClose({ start, end, revoked, stopped, ack, sentAfter, accepted, commits }, mode) {
  requireFact(Number.isFinite(start) && end >= start && end - start < 10000, "close.deadline");
  exact({ revoked, stopped, ack, sentAfter, accepted, commits },
    { revoked: 1, stopped: true, ack: mode, sentAfter: 0, accepted: { ok: true, value: null }, commits: 1 },
    "close");
}

export function checkImport(actual, expected, kind) {
  const rejected = expected === "rejected";
  const blocked = expected === "blocked";
  exact(actual, {
    creates: rejected ? 0 : 1, imports: rejected ? 0 : 1, revokes: rejected ? 0 : 1,
    loaded: !rejected && !blocked, blocked, byteChanged: kind === "byte",
  }, "load");
}

export function checkIsolation(result) {
  exact(result, {
    appIdb: true, appCache: true, guestIdb: false, guestCache: false,
    connectBlocked: true, scriptBlocked: true, externalRequests: 0,
    controlFetch: true, controlImport: true, live: true, revoked: true,
  }, "isolation");
}

export function checkForeign(kind, snapshot) {
  exact(snapshot, { rejection: kind === "foreign-origin" ? "origin" : "bound", forwarded: 0,
    connected: 1, additionalPorts: 0 }, "foreign");
}

export function checkNextInputs(kind, inputs) {
  exact(inputs, {
    base: kind === "bad-base" ? 0 : 1,
    networks: [{ networkId: "O", signals: [
      { signal: { type: "virtual", name: "signal-A", quality: "normal" }, value: 11 },
    ] }],
    inbox: [],
  }, "t1");
}
