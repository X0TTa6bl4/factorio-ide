import { checkClose, checkNextInputs, checkExchange, checkOutcome, checkForeign } from "./runtime-shared-checks.mjs";
import { checkTrace } from "./runtime-expectations.mjs";
import { checkLoopPair } from "./loop-budget-observer.mjs";
import { isolationPairs } from "./prepared-ew12-expectations.mjs";
import { preparedTrace } from "./prepared-pair-literals.mjs";

export function packetPairs(pair) {
  const projectId = "75599039-01b2-455b-9689-2d1ba0819046";
  const sessionId = "bedd18c1-f2bb-40fe-81f7-36c1fb67e29f";
  const epoch = "4509a137-a445-42c9-bcbc-bcc965c07f6e";
  const operationId = "b5c665f0-3250-47f5-b425-b060b837d71f";
  const requestId = "ee1309ec-b32b-450a-a5ab-c984d02a18f9";
  const header = { projectId, sessionId, epoch, protocol: 1, lane: "event", op: "evaluate",
    seq: 2, generation: 0, requestId };
  const sample = { requests: [{ ...header, operationId }], entered: [{ op: "evaluate", requestId }],
    replies: [{ ...header, ok: true }], acks: [{ ...header, kind: "ack" }] };
  const verify = (row) => checkExchange({ ...header, operationId }, { ok: true }, row);
  for (const key of Object.keys(sample)) {
    pair(verify, sample, (row) => { row[key] = []; }, "exchange." + key);
    pair(verify, sample, (row) => { row[key][0].requestId = epoch; }, "exchange." + key + ".0.requestId");
  }
  pair(verify, sample, (row) => { row.requests[0].operationId = epoch; }, "exchange.requests.0.operationId");
  const turn = { commandId: requestId, runId: projectId, stepId: sessionId, tick: 0 };
  const reply = { ok: true, value: { ...turn, changes: [] } };
  pair((row) => checkOutcome("evaluate", row, turn), reply, (row) => { row.value.stepId = operationId; }, "Turn.stepId");
}

export function scenarioPairs(testId, kind, pair) {
  const options = { testId, kind, observed: true };
  const good = preparedTrace(testId, kind);
  const trace = (bad, index, name) => pair((rows) => checkTrace(options, rows), good, bad,
    testId + "/" + kind + "/" + index + "." + name);
  for (let i = 0; i < good.length; i++) {
    trace((rows) => { rows[i].calls.push("main_sender"); }, i, "calls");
    trace((rows) => { rows[i].output = null; }, i, "output");
  }
  if (good[1]?.calls[0] === "main_sender") {
    trace((rows) => { rows[1].output[0].writes[0].signal.name = "A"; }, 1, "output.0.writes.0.signal.name");
    trace((rows) => { rows[1].output[0].writes.push({ op: "pulse" }); }, 1, "output.0.writes");
    trace((rows) => { rows[1].output[0].messages.push({}); }, 1, "output.0.messages");
    trace((rows) => { delete rows[1].output[1].messages; }, 1, "output.1.messages");
    trace((rows) => { rows[1].calls.reverse(); }, 1, "calls.0");
  }
  if (kind === "syntax") trace((rows) => { rows[1].output[0].state.fields.root = 4; }, 1, "output.0.state.fields.root");
  if (testId === "EW-02") {
    const sample = { base: kind === "next" ? 1 : 0, inbox: [], networks: [{ networkId: "O", signals: [
      { signal: { type: "virtual", name: "signal-A", quality: "normal" }, value: 11 },
    ] }] };
    pair((row) => checkNextInputs(kind, row), sample, (row) => { row.base = 1 - row.base; }, "t1.base");
  }
  if (kind === "next") {
    trace((rows) => { rows[2].output[0].state.fields.obsA_R = 0; }, 2, "output.0.state.fields.obsA_R");
    trace((rows) => { rows[2].output[1].state.fields.seen = 0; }, 2, "output.1.state.fields.seen");
  }
  if (kind === "bad-base") trace((rows) => { rows[2].output = []; }, 2, "output");
  if (testId === "EW-03") {
    trace((rows) => { rows[2].output[0].state.fields.old = 4; }, 2, "output.0.state.fields.old");
    trace((rows) => { rows[2].output[0].state.unset = []; }, 2, "output.0.state.unset");
    trace((rows) => { rows[2].output[0].state.fields.nested.count = 2; }, 2, "output.0.state.fields.nested.count");
  }
  if (testId === "EW-04") {
    const sample = { start: 45, end: 80, revoked: 1, stopped: true, ack: kind, sentAfter: 0,
      accepted: { ok: true, value: null }, commits: 1 };
    const verify = (row) => checkClose(row, kind);
    for (const [key, value] of Object.entries({ end: 10045, revoked: 2, stopped: false, ack: "released",
      accepted: null, commits: 2, sentAfter: 1 })) {
      pair(verify, sample, (row) => { row[key] = value; }, "close." + (key === "end" ? "deadline" : key));
    }
  }
  if (["EW-05", "EW-06", "EW-07", "EW-08"].includes(testId) && kind !== "fresh") {
    checkLoopPair(testId, kind, pair);
  }
  if (testId === "EW-09") {
    trace((rows) => { rows[2].cloneFaults = 1; }, 2, "cloneFaults");
    trace((rows) => { rows[3].output[0].state.fields.snapshot.nested.depth = 99; }, 3, "output.0.state.fields.snapshot.nested.depth");
  }
  if (testId === "EW-10") {
    const i = good.length - 1;
    trace((rows) => { rows[i].accessReturned = 1; }, i, "accessReturned");
  }
  if (kind.startsWith?.("foreign-")) {
    const sample = { rejection: kind === "foreign-origin" ? "origin" : "bound", forwarded: 0,
      connected: 1, additionalPorts: 0 };
    pair((row) => checkForeign(kind, row), sample, (row) => { row.forwarded = 1; }, "foreign.forwarded");
  }
  isolationPairs(testId, kind, pair);
}
