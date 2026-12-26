import { check, until, wait } from "./observe.mjs";
import {
  EMPTY_PROGRAM,
  PROBE_SEED,
  emptyInputs,
  makeTurn,
} from "./event-port-contract.mjs";
import {
  channelFrom,
  configureGuest,
  establishConnect,
  injectClientReply,
  mediatorDiag,
  waitMediatorReady,
  wireRequest,
} from "./event-port-establish.mjs";
import { observePort } from "./event-port-port-log.mjs";

const uuid = () => crypto.randomUUID();

function scopeFrom(bundle) {
  return { projectId: bundle.projectId, sessionId: bundle.sessionId };
}

async function openEventPort(ctx, connectOptions) {
  const bundle = await establishConnect(ctx.mediatorOrigin, ctx.appOrigin, connectOptions);
  const log = observePort(bundle.port);
  const channel = { ...channelFrom(bundle), port: log.port };
  const opened = ctx.createEventPort({
    scope: scopeFrom(bundle),
    channel,
    executionProfile: ctx.profile,
  });
  if (opened?.ok !== true) {
    return { opened, bundle, log };
  }
  return { port: opened.value, bundle, log, opened, wire: bundle.port };
}

function countGuestOp(journal, op) {
  return journal.filter((row) => row.op === op).length;
}

export async function runScenario(testId, ctx) {
  const map = {
    "WE-01": we01, "WE-02": we02, "WE-03": we03, "WE-04": we04, "WE-05": we05,
    "WE-06": we06, "WE-07": we07, "WE-08": we08, "WE-09": we09, "WE-10": we10,
  };
  return map[testId](ctx);
}

async function we01(ctx) {
  const { mediatorOrigin } = ctx;
  document.querySelectorAll("iframe").forEach((node) => node.remove());
  const setup = await openEventPort(ctx);
  check(setup.opened?.ok === true, JSON.stringify(setup.opened));
  const runId = uuid();
  const frameOrigin = new URL(setup.bundle.frame.src).origin;
  const prepared = await wait(setup.port.prepare(runId, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  const diag = await mediatorDiag(setup.bundle.frame, mediatorOrigin);
  setup.bundle.frame.remove();
  setup.log.restore();
  return {
    frameOrigin,
    workerOrigin: new URL(diag.guestWorkerUrl).origin,
    pageOrigin: location.origin,
    pageUrl: location.href,
    isolated: crossOriginIsolated,
    prepared: prepared?.ok === true,
    guestStarts: diag.guestJournal.length,
    guestOp: diag.guestJournal[0]?.op,
    workerUrl: diag.guestWorkerUrl,
  };
}

async function we02(ctx) {
  const setup = await openEventPort(ctx);
  check(setup.opened?.ok === true, JSON.stringify(setup.opened));
  const runId = uuid();
  const commandId = uuid();
  const stepId = uuid();
  const turn = makeTurn(runId, commandId, stepId, 0);
  await wait(setup.port.prepare(runId, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  const evaluated = await wait(setup.port.evaluate(turn, emptyInputs()), "evaluate");
  const committed = await wait(setup.port.commit(turn, 1), "commit");
  await wait(setup.port.close(runId), "close");
  const afterClose = await setup.port.prepare(uuid(), EMPTY_PROGRAM, PROBE_SEED);
  const requests = setup.log.outRequests();
  const seq = requests.map((row) => row.data.seq);
  const operationIds = requests.map((row) => row.data.operationId).filter(Boolean);
  const requestIds = requests.map((row) => row.data.requestId);
  const commitReplyIndex = setup.log.traffic.findIndex((row) =>
    row.dir === "in" && row.data?.kind === "reply" && row.data?.op === "commit" &&
    row.data?.result?.ok === true);
  const commitAckIndex = setup.log.traffic.findIndex((row) =>
    row.dir === "out" && row.data?.kind === "ack" && row.data?.op === "commit");
  const diag = await mediatorDiag(setup.bundle.frame, ctx.mediatorOrigin);
  const payloads = diag.guestJournal.map((row) => row.payload);
  const preparePayload = payloads.find((p) => p?.program);
  const evaluatePayload = payloads.find((p) => p?.turn);
  const commitPayload = payloads.find((p) => p?.turn && p?.version === 1);
  setup.bundle.frame.remove();
  setup.log.restore();
  return {
    seq,
    operationIds,
    requestIds,
    commitAppliedBeforeAck: committed?.ok === true && commitReplyIndex >= 0 && commitAckIndex > commitReplyIndex,
    uniqueRequestIds: requestIds.length === 4 && new Set(requestIds).size === 4,
    uniqueOperationIds: operationIds.length === 4 && new Set(operationIds).size === 4,
    evaluateTurn: evaluated?.value,
    guestOps: diag.guestJournal.map((row) => row.op),
    guestPrepare: preparePayload?.program,
    guestSeed: preparePayload?.seed,
    guestEvaluateTurn: evaluatePayload?.turn,
    guestCommitVersion: commitPayload?.version,
    channelRevoked: afterClose?.ok === false &&
      (afterClose.error?.code === "event-isolation-unavailable" || afterClose.error?.code === "invalid-input"),
  };
}

async function we03(ctx) {
  const setup = await openEventPort(ctx);
  check(setup.opened?.ok === true, JSON.stringify(setup.opened));
  const runId = uuid();
  const turn = makeTurn(runId, uuid(), uuid(), 0);
  await wait(setup.port.prepare(runId, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  await wait(setup.port.evaluate(turn, emptyInputs()), "evaluate");
  const discarded = await wait(setup.port.discard(turn), "discard");
  const restored = await wait(setup.port.restore(runId, 1, [], []), "restore");
  await wait(setup.port.close(runId), "close");
  const first = await mediatorDiag(setup.bundle.frame, ctx.mediatorOrigin);
  setup.bundle.frame.remove();
  setup.log.restore();
  const discardRow = first.guestJournal.find((row) => row.op === "discard");
  const restoreRow = first.guestJournal.find((row) => row.op === "restore");
  const fresh = await openEventPort(ctx);
  check(fresh.opened?.ok === true, JSON.stringify(fresh.opened));
  const noInit = await fresh.port.restore(uuid(), 0, [], []);
  const withInit = await fresh.port.restore(uuid(), 0, [], [], { program: EMPTY_PROGRAM, seed: PROBE_SEED });
  const repeatInit = await fresh.port.restore(uuid(), 1, [], [], { program: EMPTY_PROGRAM, seed: PROBE_SEED });
  const second = await mediatorDiag(fresh.bundle.frame, ctx.mediatorOrigin);
  const restoreWithInit = second.guestJournal.filter((row) => row.op === "restore");
  fresh.bundle.frame.remove();
  fresh.log.restore();
  return {
    turnSeen: discardRow?.payload?.turn?.runId === runId,
    restoreVersion: restoreRow?.payload?.version === 1,
    restoreStates: Array.isArray(restoreRow?.payload?.states) && restoreRow.payload.states.length === 0,
    restoreInbox: Array.isArray(restoreRow?.payload?.inbox) && restoreRow.payload.inbox.length === 0,
    discardNull: discarded?.ok === true && discarded.value === null,
    singleDiscard: countGuestOp(first.guestJournal, "discard") === 1,
    singleRestore: countGuestOp(first.guestJournal, "restore") === 1,
    noInit: noInit?.ok === false ? noInit.error?.code : "ok",
    withInitDelivered: withInit?.ok === true,
    repeatInit: repeatInit?.ok === false ? repeatInit.error?.code : "ok",
    commits: countGuestOp(first.guestJournal, "commit"),
    onlyOneRestoreWithInit: restoreWithInit.length === 1,
  };
}

async function we04(ctx) {
  const { createEventPort, mediatorOrigin, appOrigin, profile, mode } = ctx;
  const variants = [];
  try {
    await establishConnect("http://127.0.0.1:9", appOrigin, { expectAck: false });
    variants.push({ case: "origin", blocked: false });
  } catch {
    variants.push({ case: "origin", blocked: true });
  }

  const host = document.createElement("iframe");
  host.src = mediatorOrigin + "/test/fixtures/workers/event-port-mediator.html?parent=" +
    encodeURIComponent(appOrigin);
  document.body.appendChild(host);
  await waitMediatorReady(host, mediatorOrigin);
  const intruder = document.createElement("iframe");
  intruder.src = "about:blank";
  document.body.appendChild(intruder);
  await until(() => intruder.contentWindow);
  let wrongSource = false;
  const { port1, port2 } = new MessageChannel();
  port1.start();
  try {
    await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), 300);
      window.addEventListener("message", function onAck(event) {
        if (event.origin === mediatorOrigin && event.data?.fixture === "connect-ack") {
          wrongSource = true;
          window.removeEventListener("message", onAck);
          resolve(event.data);
        }
      });
      intruder.contentWindow.postMessage({
        kind: "connect", epoch: uuid(), projectId: uuid(), sessionId: uuid(),
      }, mediatorOrigin, [port2]);
    });
  } catch {
    wrongSource = false;
  }
  variants.push({ case: "source", blocked: !wrongSource });
  intruder.remove();
  host.remove();

  const genuine = await establishConnect(mediatorOrigin, appOrigin);
  const genuineDiag = await mediatorDiag(genuine.frame, mediatorOrigin);
  variants.push({ case: "genuine", connected: true, guestBeforePrepare: genuineDiag.guestJournal.length });
  genuine.frame.remove();
  genuine.port.close();

  const staleBundle = await establishConnect(mediatorOrigin, appOrigin);
  const staleEpoch = staleBundle.epoch;
  staleBundle.port.close();
  staleBundle.frame.remove();
  const fresh = await establishConnect(mediatorOrigin, appOrigin);
  const stalePort = createEventPort({
    scope: scopeFrom(fresh),
    channel: { ...channelFrom(fresh), epoch: staleEpoch },
    executionProfile: profile,
  });
  variants.push({
    case: "stale-epoch",
    ok: stalePort?.ok === false ? stalePort.error?.code : stalePort?.ok,
  });
  fresh.port.close();
  fresh.frame.remove();

  const diagOnly = await establishConnect(mediatorOrigin, appOrigin);
  const beforeChannel = await mediatorDiag(diagOnly.frame, mediatorOrigin);
  const isolatedScope = scopeFrom(diagOnly);
  const noChannel = createEventPort({ scope: isolatedScope, channel: null, executionProfile: profile });
  const afterNoChannel = await mediatorDiag(diagOnly.frame, mediatorOrigin);
  diagOnly.frame.remove();
  const weak = createEventPort({
    scope: isolatedScope,
    channel: { epoch: uuid() },
    executionProfile: profile,
  });
  const pageNoPort = createEventPort({ scope: isolatedScope, channel: null, executionProfile: profile });
  const { run } = await import("./simulation-page.mjs");
  const sim = await run({ test: "WS-02", mode, prefix: ctx.prefix, catalog: "base", shape: "E02", missing: false });
  return {
    variants,
    noChannel: noChannel?.ok === false ? noChannel.error?.code : noChannel?.ok,
    weakChannel: weak?.ok === false ? weak.error?.code : weak?.ok,
    pageNoPort: pageNoPort?.ok === false ? pageNoPort.error?.code : pageNoPort?.ok,
    guestOpsNoChannel: afterNoChannel.guestJournal.length - beforeChannel.guestJournal.length,
    simOutcome: sim.outcome,
  };
}

async function we05(ctx) {
  const bundle = await establishConnect(ctx.mediatorOrigin, ctx.appOrigin);
  const wireLog = observePort(bundle.port);
  const base = {
    scope: scopeFrom(bundle),
    channel: { ...channelFrom(bundle), port: wireLog.port },
    executionProfile: ctx.profile,
  };
  const rejects = [];
  const fields = ["constructorBudget", "stepBudget", "timeoutMs"];
  const badValues = [0, -1, 0.5, "x", Number.MAX_SAFE_INTEGER + 1];
  for (const field of fields) {
    for (const value of [undefined, ...badValues]) {
      const sentBefore = wireLog.outRequests().length;
      const executionProfile = { ...ctx.profile, [field]: value };
      if (value === undefined) delete executionProfile[field];
      const result = ctx.createEventPort({ ...base, executionProfile });
      const sentAfter = wireLog.outRequests().length;
      rejects.push({
        field,
        value,
        code: result?.ok === false ? result.error?.code : "sent",
        beforeSend: result?.ok === false && sentAfter === sentBefore,
      });
    }
  }
  const edgeA = ctx.createEventPort({
    ...base,
    executionProfile: { constructorBudget: 1, stepBudget: 1, timeoutMs: 1 },
  });
  const edgeB = ctx.createEventPort({
    ...base,
    executionProfile: {
      constructorBudget: Number.MAX_SAFE_INTEGER,
      stepBudget: Number.MAX_SAFE_INTEGER,
      timeoutMs: Number.MAX_SAFE_INTEGER,
    },
  });
  const maxIntDiag = await mediatorDiag(bundle.frame, ctx.mediatorOrigin);
  bundle.frame.remove();
  wireLog.restore();
  return {
    rejects,
    edgesOk: [edgeA?.ok === true, edgeB?.ok === true],
    edgesBeforeSend: edgeB?.ok === true,
    maxIntGuestTimerMs: maxIntDiag.evaluateDelayMs,
  };
}

async function we06(ctx) {
  const setup = await openEventPort(ctx);
  check(setup.opened?.ok === true, JSON.stringify(setup.opened));
  const runId = uuid();
  await wait(setup.port.prepare(runId, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  const before = (await mediatorDiag(setup.bundle.frame, ctx.mediatorOrigin)).guestJournal.length;
  const wire = setup.wire;
  for (const op of ["step", "open", "fetch"]) {
    wire.postMessage(wireRequest(setup.bundle, { op, seq: 50, payload: {} }));
  }
  const apiForbidden = [];
  for (const field of ["token", "project", "drive", "executionProfile", "port"]) {
    const badInput = emptyInputs();
    if (field === "port") badInput.port = {};
    else badInput[field] = "leak";
    const outcome = await setup.port.evaluate(makeTurn(runId, uuid(), uuid(), 0), badInput);
    apiForbidden.push(outcome?.ok === false ? outcome.error?.code : "sent");
  }
  const turn = makeTurn(runId, uuid(), uuid(), 0);
  const badOpInput = { ...emptyInputs(), op: "step" };
  const apiOp = await setup.port.evaluate(turn, badOpInput);
  let sabSerializeError = false;
  let sabMediatorRejected = null;
  if (ctx.mode === "atomic") {
    try {
      wire.postMessage(wireRequest(setup.bundle, {
        op: "evaluate", seq: 51, payload: { nested: { sab: new SharedArrayBuffer(8) } },
      }));
    } catch {
      sabSerializeError = true;
    }
    if (!sabSerializeError) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      const midSab = (await mediatorDiag(setup.bundle.frame, ctx.mediatorOrigin)).guestJournal.length;
      sabMediatorRejected = midSab === before;
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 40));
  const mid = (await mediatorDiag(setup.bundle.frame, ctx.mediatorOrigin)).guestJournal.length;
  const positiveRun = uuid();
  setup.bundle.frame.remove();
  setup.log.restore();
  const fresh = await openEventPort(ctx);
  check(fresh.opened?.ok === true, JSON.stringify(fresh.opened));
  const midFresh = (await mediatorDiag(fresh.bundle.frame, ctx.mediatorOrigin)).guestJournal.length;
  await wait(fresh.port.prepare(positiveRun, EMPTY_PROGRAM, PROBE_SEED), "prepare-after");
  const after = (await mediatorDiag(fresh.bundle.frame, ctx.mediatorOrigin)).guestJournal.length;
  fresh.bundle.frame.remove();
  fresh.log.restore();
  return {
    guestCountBefore: before,
    guestCountMid: mid,
    guestCountAfter: after,
    positiveDelivered: after > midFresh,
    sabSerializeError,
    sabMediatorRejected,
    apiForbiddenHeld: apiForbidden.every((code) => code !== "sent") && apiOp?.ok === false,
  };
}

async function we07(ctx) {
  const setup = await openEventPort(ctx);
  check(setup.opened?.ok === true, JSON.stringify(setup.opened));
  const runId = uuid();
  const turn = makeTurn(runId, uuid(), uuid(), 0);
  await wait(setup.port.prepare(runId, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  const pending = setup.port.evaluate(turn, emptyInputs());
  const requestRow = setup.log.outRequests().find((row) => row.data?.op === "evaluate");
  let evaluateSettledEarly = false;
  pending.then(() => { evaluateSettledEarly = true; });
  await injectClientReply(setup.bundle.frame, ctx.mediatorOrigin, {
    protocol: 1, kind: "reply", lane: "event", epoch: setup.bundle.epoch,
    projectId: setup.bundle.projectId, sessionId: setup.bundle.sessionId,
    requestId: requestRow?.data?.requestId ?? uuid(), seq: 2, generation: 0, op: "evaluate",
    operationId: requestRow?.data?.operationId ?? uuid(),
    result: { ok: true, value: { ...turn, tick: 99, changes: [] } },
  });
  await Promise.resolve();
  const repliesBeforeReal = !evaluateSettledEarly;
  const evaluated = await wait(pending, "evaluate");
  const commits = [];
  for (const field of ["runId", "commandId", "stepId", "tick"]) {
    const bad = { ...turn, [field]: field === "tick" ? turn.tick + 1 : uuid() };
    commits.push(await setup.port.commit(bad, 1));
  }
  const badEpochChannel = {
    ...channelFrom(setup.bundle),
    epoch: uuid(),
    port: setup.log.port,
  };
  const badEpochPort = ctx.createEventPort({
    scope: scopeFrom(setup.bundle),
    channel: badEpochChannel,
    executionProfile: ctx.profile,
  });
  const badEpoch = badEpochPort?.ok === true
    ? await badEpochPort.value.commit(turn, 1)
    : badEpochPort;
  const newSessionBundle = await establishConnect(ctx.mediatorOrigin, ctx.appOrigin);
  const badSessionPort = ctx.createEventPort({
    scope: { projectId: newSessionBundle.projectId, sessionId: newSessionBundle.sessionId },
    channel: { ...channelFrom(newSessionBundle), port: newSessionBundle.port },
    executionProfile: ctx.profile,
  });
  const badSession = badSessionPort?.ok === true
    ? await badSessionPort.value.commit(turn, 1)
    : badSessionPort;
  newSessionBundle.frame.remove();
  setup.bundle.frame.remove();
  setup.log.restore();
  return {
    ignoredEarly: evaluated?.value?.tick !== 99,
    repliesBeforeReal,
    evaluateOk: evaluated?.ok === true,
    commits: commits.map((item) => (item?.ok === false ? item.error?.code : "ok")),
    badEpoch: badEpoch?.ok === false ? badEpoch.error?.code : "ok",
    badSession: badSession?.ok === false ? badSession.error?.code : "ok",
  };
}

async function we08(ctx) {
  const results = [];
  async function lossCase(phase, drop) {
    const setup = await openEventPort(ctx);
    check(setup.opened?.ok === true, JSON.stringify(setup.opened));
    const runId = uuid();
    const turn = makeTurn(runId, uuid(), uuid(), 0);
    await wait(setup.port.prepare(runId, EMPTY_PROGRAM, PROBE_SEED), "prepare");
    await wait(setup.port.evaluate(turn, emptyInputs()), "evaluate");
    const beforeLost = setup.log.lostSignals().length;
    if (drop === "ack") setup.log.dropNextAck();
    if (drop === "reply") setup.log.dropNextReply();
    let outcome;
    if (phase === "commit") outcome = await setup.port.commit(turn, 1);
    else if (phase === "discard") outcome = await setup.port.discard(turn);
    else outcome = await setup.port.restore(runId, 1, [], []);
    const afterLost = setup.log.lostSignals().length;
    results.push({
      phase, drop,
      ok: outcome?.ok,
      code: outcome?.ok === false ? outcome.error?.code : null,
      lostSignal: afterLost > beforeLost,
      retried: setup.log.outRequests().filter((row) => row.data?.op === phase).length > 1,
    });
    setup.bundle.frame.remove();
    setup.log.restore();
  }
  await lossCase("commit", "ack");
  await lossCase("commit", "reply");
  await lossCase("discard", "reply");
  await lossCase("restore", "ack");
  const restoreSetup = await openEventPort(ctx);
  const runId = uuid();
  const turn = makeTurn(runId, uuid(), uuid(), 0);
  await wait(restoreSetup.port.prepare(runId, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  await wait(restoreSetup.port.evaluate(turn, emptyInputs()), "evaluate");
  await wait(restoreSetup.port.commit(turn, 1), "commit");
  restoreSetup.log.dropNextReply();
  const beforeLost = restoreSetup.log.lostSignals().length;
  const restoreOutBefore = restoreSetup.log.outRequests().filter((row) => row.data?.op === "restore").length;
  const restored = await restoreSetup.port.restore(runId, 1, [], []);
  results.push({
    phase: "restore", drop: "reply", ok: restored?.ok,
    code: restored?.ok === false ? restored.error?.code : null,
    lostSignal: restoreSetup.log.lostSignals().length > beforeLost,
    retried: restoreSetup.log.outRequests().filter((row) => row.data?.op === "restore").length > restoreOutBefore,
  });
  restoreSetup.bundle.frame.remove();
  restoreSetup.log.restore();
  return { results };
}

async function we09(ctx) {
  const outcomes = [];
  const setup = await openEventPort(ctx);
  check(setup.opened?.ok === true, JSON.stringify(setup.opened));
  const readyDiag = await mediatorDiag(setup.bundle.frame, ctx.mediatorOrigin);
  const runId = uuid();
  const turn = makeTurn(runId, uuid(), uuid(), 0);
  await wait(setup.port.prepare(runId, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  await configureGuest(setup.bundle.frame, ctx.mediatorOrigin, { evaluateDelayMs: 1100 });
  const armedDiag = await mediatorDiag(setup.bundle.frame, ctx.mediatorOrigin);
  const startedAt = Date.now();
  const slow = await setup.port.evaluate(turn, emptyInputs());
  const timeoutDiag = await mediatorDiag(setup.bundle.frame, ctx.mediatorOrigin);
  outcomes.push({
    kind: "timeout",
    code: slow?.ok === false ? slow.error?.code : null,
    lostSignal: setup.log.lostSignals().length > 0,
    guestReady: readyDiag.guestAlive === true,
    guestAliveAfter: timeoutDiag.guestAlive === false,
    timerArmedMs: armedDiag.evaluateDelayMs,
    elapsedMs: Date.now() - startedAt,
  });
  setup.bundle.frame.remove();
  setup.log.restore();

  const broken = await openEventPort(ctx);
  const runId2 = uuid();
  const turn2 = makeTurn(runId2, uuid(), uuid(), 0);
  await wait(broken.port.prepare(runId2, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  await configureGuest(broken.bundle.frame, ctx.mediatorOrigin, { evaluateDelayMs: 5000 });
  const killPending = broken.port.evaluate(turn2, emptyInputs());
  broken.bundle.frame.contentWindow.postMessage({ fixture: "terminate-guest" }, ctx.mediatorOrigin);
  const afterKillDiag = await mediatorDiag(broken.bundle.frame, ctx.mediatorOrigin);
  const afterKill = await killPending;
  const closedApiRetry = await broken.port.prepare(uuid(), EMPTY_PROGRAM, PROBE_SEED);
  outcomes.push({
    kind: "worker-lost",
    code: afterKill?.ok === false ? afterKill.error?.code : null,
    lostSignal: broken.log.lostSignals().length > 0,
    guestDestroyed: afterKillDiag.guestTerminated === true,
  });
  broken.bundle.frame.remove();
  broken.log.restore();

  const stale = await openEventPort(ctx);
  const runId3 = uuid();
  const turn3 = makeTurn(runId3, uuid(), uuid(), 0);
  await wait(stale.port.prepare(runId3, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  await configureGuest(stale.bundle.frame, ctx.mediatorOrigin, { evaluateDelayMs: 5000 });
  const pendingStale = stale.port.evaluate(turn3, emptyInputs());
  stale.bundle.frame.contentWindow.postMessage({ fixture: "terminate-guest" }, ctx.mediatorOrigin);
  await new Promise((resolve) => setTimeout(resolve, 30));
  const staleDiag = await mediatorDiag(stale.bundle.frame, ctx.mediatorOrigin);
  await injectClientReply(stale.bundle.frame, ctx.mediatorOrigin, {
    protocol: 1, kind: "reply", lane: "event", epoch: stale.bundle.epoch,
    projectId: stale.bundle.projectId, sessionId: stale.bundle.sessionId,
    requestId: uuid(), seq: 3, generation: 0, op: "evaluate", operationId: uuid(),
    result: { ok: true, value: { ...turn3, changes: [] } },
  });
  const staleOutcome = await pendingStale;
  stale.bundle.frame.remove();
  stale.log.restore();
  outcomes.push({
    kind: "stale-success",
    guestTerminated: staleDiag.guestTerminated === true,
    staleApplied: staleOutcome?.ok === true && staleOutcome?.value?.runId === runId3,
    lostSignal: stale.log.lostSignals().length > 0,
  });

  return { outcomes, closedRetry: afterKill, closedApiRetry };
}

async function we10(ctx) {
  const lossSetup = await openEventPort(ctx);
  check(lossSetup.opened?.ok === true, JSON.stringify(lossSetup.opened));
  const runLoss = uuid();
  await wait(lossSetup.port.prepare(runLoss, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  const staleReply = structuredClone(lossSetup.log.replies().at(-1)?.data);
  lossSetup.log.dropNextReply();
  const lostOutcome = await lossSetup.port.close(runLoss);
  const lossDiag = await mediatorDiag(lossSetup.bundle.frame, ctx.mediatorOrigin);
  const lossPhase = {
    code: lostOutcome?.ok === false ? lostOutcome.error?.code : "ok",
    lostSignal: lossSetup.log.lostSignals().length > 0,
    guestTerminated: lossDiag.guestTerminated === true,
  };
  lossSetup.bundle.frame.remove();
  lossSetup.log.restore();

  const closeSetup = await openEventPort(ctx);
  const session1 = closeSetup.bundle.sessionId;
  const epoch1 = closeSetup.bundle.epoch;
  const runClose = uuid();
  await wait(closeSetup.port.prepare(runClose, EMPTY_PROGRAM, PROBE_SEED), "prepare");
  await wait(closeSetup.port.close(runClose), "close");
  const afterClose = await closeSetup.port.prepare(uuid(), EMPTY_PROGRAM, PROBE_SEED);
  const closeDiag = await mediatorDiag(closeSetup.bundle.frame, ctx.mediatorOrigin);
  const closePhase = {
    afterClose: afterClose?.ok === false ? afterClose.error?.code : "ok",
    guestTerminated: closeDiag.guestTerminated === true,
    portDead: afterClose?.ok === false,
  };
  closeSetup.bundle.frame.remove();
  closeSetup.log.restore();

  const reset = await openEventPort(ctx);
  const session2 = reset.bundle.sessionId;
  const epoch2 = reset.bundle.epoch;
  const run2 = uuid();
  const only = await wait(reset.port.prepare(run2, EMPTY_PROGRAM, PROBE_SEED), "prepare2");
  const clientBeforeStale = reset.log.replies().length;
  if (staleReply) {
    staleReply.epoch = epoch1;
    staleReply.projectId = reset.bundle.projectId;
    staleReply.sessionId = session1;
    staleReply.op = staleReply.op ?? "prepare";
    staleReply.result = staleReply.result ?? { ok: true, value: { runId: runClose } };
    await injectClientReply(reset.bundle.frame, ctx.mediatorOrigin, staleReply);
  }
  await new Promise((resolve) => setTimeout(resolve, 30));
  const staleDelivered = reset.log.replies().length > clientBeforeStale;
  const diag = await mediatorDiag(reset.bundle.frame, ctx.mediatorOrigin);
  const guestPrepareRunIds = diag.guestJournal
    .filter((row) => row.op === "prepare")
    .map((row) => row.payload?.runId);
  const staleClientApplied = guestPrepareRunIds.includes(runClose);
  reset.bundle.frame.remove();
  reset.log.restore();
  const s2Phase = {
    sessionChanged: session1 !== session2,
    epochChanged: epoch1 !== epoch2,
    run2Ready: only?.ok === true,
    guestOpsAfterReset: diag.guestJournal.map((row) => row.op),
    singlePrepare: countGuestOp(diag.guestJournal, "prepare") === 1,
  };

  return {
    lossPhase,
    closePhase,
    s2Phase,
    afterClose: closePhase.afterClose,
    sessionChanged: s2Phase.sessionChanged,
    epochChanged: s2Phase.epochChanged,
    run2Ready: s2Phase.run2Ready,
    guestOpsAfterReset: s2Phase.guestOpsAfterReset,
    staleDelivered,
    staleIgnored: staleDelivered && !staleClientApplied,
    staleClientApplied,
  };
}