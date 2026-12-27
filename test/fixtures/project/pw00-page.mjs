import { runBackgroundW } from "./pw-w-background-runner.mjs";
import { buildContentWithConfiguration } from "./pw00-pt01.mjs";
import { createPwEnvironment } from "./pw-harness.mjs";
import { applySevenEdits, applyM } from "./pw-w7.mjs";
import { assertExchange, byId, received, sent, reply } from "./pw-delivery.mjs";
import { exact, read, rejectsAt, textEdit, textResult } from "./pw-product-expectations.mjs";
import { openBaseCatalog } from "./pw00-catalog.mjs";
import {
  expectObserveRejects,
  observeClientRead,
  observeMirrorSnapshot,
  tamperAbInsteadOfAc,
  tamperLostDocumentRevision,
  tamperLostOperationId,
  tamperSwapOperationId,
  tamperWrongRecipient,
} from "./pw00-negative.mjs";
import { check, hold, on, wait } from "../workers/observe.mjs";

const roles = ["Project", "Editor", "Analysis", "Simulation"];
const uuid = () => crypto.randomUUID();
const isUuid = (value) => typeof value === "string" &&
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

const value = (result) => {
  check(result?.ok === true, JSON.stringify(result));
  return result.value;
};
const failed = (result, code) => {
  check(result?.ok === false && result.error?.code === code, JSON.stringify(result));
};

function transportScope(s) {
  check(s?.projectId && s?.sessionId, "Scope");
  return { projectId: s.projectId, sessionId: s.sessionId };
}

function validateBootstrapR(r, expectedProjectId) {
  check(isUuid(r.projectId) && isUuid(r.sessionId), "UUID в R");
  if (expectedProjectId) check(r.projectId === expectedProjectId, "projectId в R");
  check(typeof r.projectRevision === "number" && Number.isInteger(r.projectRevision) &&
    r.projectRevision >= 0, "projectRevision в R");
  const keys = Object.keys(r).sort((a, b) => a.localeCompare(b, "en"));
  check(keys.length === 3 && keys[0] === "projectId" && keys[1] === "projectRevision" &&
    keys[2] === "sessionId", "только три поля R");
}

function workerUrl(relativeFromProjectFixture, params = {}) {
  const url = new URL(relativeFromProjectFixture, import.meta.url);
  for (const [key, item] of Object.entries(params)) {
    url.searchParams.set(key, item);
  }
  return url;
}

async function runBackgroundPt01(prefix) {
  const worker = new Worker(workerUrl("./pw00-background-worker.mjs", { prefix }), { type: "module" });
  const id = uuid();
  const response = hold();
  on.call(worker, "message", ({ data }) => {
    if (data.fixture === "pt01-done" && data.id === id) response.resolve(data);
  });
  try {
    const cell = crossOriginIsolated ? new Int32Array(new SharedArrayBuffer(4)) : null;
    worker.postMessage({ fixture: "run-pt01", id, cell });
    const data = await wait(response.promise, "background pt01");
    check(!data.error, data.error);
    exact(data.mode, { isolated: crossOriginIsolated, shared: !!cell }, "режим фонового PT-01");
    if (cell) exact(Atomics.load(cell, 0), 1, "общая ячейка PT-01");
    return { pt01: data.pt01, m: data.m };
  } finally {
    worker.terminate();
  }
}

async function wl01(f) {
  check(f.workers.length === 0, "lazy");
  const [a, b] = await Promise.all([f.acquire("Project"), f.acquire("Project")]);
  check(a.epoch === b.epoch && f.livingProjectCount() === 1, "один Project");
  for (const role of roles) {
    const first = await f.acquire(role);
    const second = await f.acquire(role);
    check(second.epoch === first.epoch, "epoch " + role);
  }
  return { maxProjects: f.maxProjects(), workerCount: f.workers.length };
}

async function wl02(f, sessionScope, projectClient) {
  const ts = transportScope(sessionScope);
  const editorSlot = await f.acquire("Editor", ts);
  const analysisSlot = await f.acquire("Analysis", ts);
  await f.direct("Project", "Editor", ts);
  await f.direct("Project", "Analysis", ts);
  value(await projectClient.send("publish", { to: "Editor" }));
  value(await projectClient.send("publish", { to: "Analysis" }));
  const projectSnap = await f.probe("Project", "published");
  const editor = await f.probe("Editor", "state");
  const analysis = await f.probe("Analysis", "state");
  check(editor.text === "AB" && editor.revision === 7, "Editor snapshot");
  check(analysis.text === "AB" && analysis.revision === 7, "Analysis snapshot");
  check(typeof editor.lastHeader?.operationId === "string", "Editor snapshot operationId");
  check(typeof analysis.lastHeader?.operationId === "string", "Analysis snapshot operationId");
  check(
    editor.lastHeader.operationId === projectSnap.lastPublishOperationId.Editor,
    "Editor operationId совпадает с Request",
  );
  check(
    analysis.lastHeader.operationId === projectSnap.lastPublishOperationId.Analysis,
    "Analysis operationId совпадает с Request",
  );
  check(editor.lastHeader.operationId !== analysis.lastHeader.operationId, "разные operationId sync");
  check(editor.lastEpoch === editorSlot.epoch, "Editor epoch snapshot");
  check(analysis.lastEpoch === analysisSlot.epoch, "Analysis epoch snapshot");
  check(editorSlot.epoch !== analysisSlot.epoch, "разные epoch получателей");
  const editorObserved = {
    actor: "Project",
    recipient: "Editor",
    epoch: editor.lastEpoch,
    text: editor.text,
    documentRevision: editor.revision,
    operationId: editor.lastHeader.operationId,
  };
  const analysisObserved = {
    actor: "Project",
    recipient: "Analysis",
    epoch: analysis.lastEpoch,
    text: analysis.text,
    documentRevision: analysis.revision,
    operationId: analysis.lastHeader.operationId,
  };
  return {
    editor: { text: editor.text, revision: editor.revision, epoch: editor.lastEpoch },
    analysis: { text: analysis.text, revision: analysis.revision, epoch: analysis.lastEpoch },
    editorObserved,
    analysisObserved,
    editorSlotEpoch: editorSlot.epoch,
    analysisSlotEpoch: analysisSlot.epoch,
  };
}

async function wl03(f, sessionScope, projectClient) {
  const ts = transportScope(sessionScope);
  const { port2 } = new MessageChannel();
  failed(
    await f.manager.connect("Project", { from: "Editor", to: "Simulation", scope: ts }, port2),
    "invalid-input",
  );
  const control = value(await projectClient.send("read",
    { sectionId: "s1", kind: "configuration", from: 0, to: 2 }));
  check(control.text === "AB", "контрольный обмен после отказа");
  return { blocked: true };
}

async function wl04Candidate(f, version) {
  const { projectId, manager } = f;
  function contentWith(text) {
    return buildContentWithConfiguration(projectId, "Main", version, text);
  }
  async function prepare(text) {
    return f.bootstrapEnvelope("open", contentWith(text));
  }
  function scopeOf(result) {
    const r = value(result);
    validateBootstrapR(r, projectId);
    return transportScope(r);
  }

  const active = scopeOf(await prepare("AB"));
  await f.decide(active, true);
  const ownerAtStart = f.liveProjectWorker().worker;
  const read = await f.client("Project", active);
  const oldEpoch = (await f.acquire("Project", active)).epoch;
  failed(await f.bootstrapEnvelope("decode", {}), "invalid-input");
  const first = value(await read.send("read",
    { sectionId: "s1", kind: "configuration", from: 0, to: 2 })).text;
  check(first === "AB", "AB до кандидатов");
  const rejected = scopeOf(await prepare("CD"));
  failed(await manager.acquire("Project", rejected), "stale");
  await f.decide(rejected, false);
  const second = value(await read.send("read",
    { sectionId: "s1", kind: "configuration", from: 0, to: 2 })).text;
  check(second === "AB", "AB после отказа CD");
  const accepted = scopeOf(await prepare("EF"));
  check(accepted.sessionId !== rejected.sessionId && accepted.sessionId !== active.sessionId, "повтор Scope");
  failed(await manager.decide(rejected, true), "stale");
  failed(await manager.acquire("Project", accepted), "stale");
  check(value(await read.send("read",
    { sectionId: "s1", kind: "configuration", from: 0, to: 2 })).text === "AB", "ранняя активация");
  await f.decide(accepted, true);
  const revoked = await read.send("read", { sectionId: "s1", kind: "configuration", from: 0, to: 2 });
  check(revoked?.ok === false, "отозвано старое право чтения");
  await f.safeRelease(active);
  const current = await f.client("Project", accepted);
  const newEpoch = (await f.acquire("Project", accepted)).epoch;
  check(newEpoch !== oldEpoch, "смена epoch после decide");
  const third = value(await current.send("read",
    { sectionId: "s1", kind: "configuration", from: 0, to: 2 })).text;
  check(third === "EF", "EF на новом Scope");
  check(f.maxProjects() === 1 && f.livingProjectCount() === 1, "один Project");
  check(f.liveProjectWorker().worker === ownerAtStart, "тот же живой владелец Project");
  await f.safeRelease(accepted);
  return [first, second, third];
}

async function wp03(f, version) {
  const content = buildContentWithConfiguration(uuid(), "WP03", version, "A");
  const opened = await f.openSession(content);
  const started = hold();
  const gate = hold();
  const client = await f.client("Project", opened.scope, {
    async onApply(result, header) {
      if (header.op !== "apply") return;
      started.resolve({ result, header });
      await wait(gate.promise, "обработка Reply");
    },
  });
  const request = client.edit(textEdit(0, "B", "s1", 1, 1));
  const expected = textResult(request, 0, 1);
  const owner = () => f.probe("Project", "client-wire", { requestId: request.requestId });
  const pending = client.request(request);
  let held;
  try {
    const entry = await wait(started.promise, "вход в apply");
    exact(entry.result, expected, "удержанный Reply");
    exact(entry.header.requestId, request.requestId, "удержанный requestId");
    await read(client, 1, "AB", 1);
    await client.tap.fence();
    held = await owner();
    exact(held, [received(request), sent(reply(request, expected))], "до Ack у владельца");
    exact(byId(client.tap.log, request), [sent(request), received(reply(request, expected))], "до Ack клиента");
  } finally {
    gate.resolve();
  }
  exact(await pending, expected, "после обработки Reply");
  await client.tap.fence();
  const completed = await owner();
  const wire = client.tap.log;
  assertExchange(wire, completed, request, expected);
  const lost = completed.filter(({ packet }) => packet.kind !== "ack");
  const early = byId(wire, request);
  [early[2], early[3]] = [early[3], early[2]];
  const lostAck = rejectsAt(() => assertExchange(wire, lost, request, expected), "owner.length");
  const earlyAck = rejectsAt(() => assertExchange(early, completed, request, expected), "client.2.kind");
  const back = await read(client, 1, "AB", 1);
  await f.release(opened.scope);
  const count = (events) => events.filter(({ packet }) => packet.kind === "ack").length;
  return {
    acksBeforeApplyComplete: count(held), acksAfterApplyComplete: count(completed),
    readText: back.text, applyRequestId: request.requestId, lostAck, earlyAck,
  };
}

function negativesFromClientObservation(observed) {
  const expected = {
    actor: "Application",
    recipient: "Project",
    scope: observed.scope,
    text: "AC",
    documentRevision: 8,
    projectRevision: 8,
    previous: 7,
  };
  observeClientRead(observed, expected);
  const wrongRecipient = expectObserveRejects(
    tamperWrongRecipient(observed), expected, "получатель Editor",
  );
  const lostD = expectObserveRejects(
    tamperLostDocumentRevision(observed), expected, "D отсутствует",
  );
  const abInsteadAc = expectObserveRejects(
    tamperAbInsteadOfAc(observed), expected, "текст AB ожидался AC",
  );
  return { wrongRecipient, lostD, abInsteadAc, observed };
}

function negativesFromMirrorObservation(observed) {
  const expected = {
    actor: "Project",
    recipient: observed.recipient,
    epoch: observed.epoch,
    text: "AB",
    documentRevision: 7,
  };
  observeMirrorSnapshot(observed, expected);
  const wrongRecipient = expectObserveRejects(
    tamperWrongRecipient(observed), expected, "получатель", observeMirrorSnapshot,
  );
  const lostD = expectObserveRejects(
    tamperLostDocumentRevision(observed), expected, "D отсутствует", observeMirrorSnapshot,
  );
  const lostOperationId = expectObserveRejects(
    tamperLostOperationId(observed), { ...expected, operationId: observed.operationId }, "operationId отсутствует", observeMirrorSnapshot,
  );
  const swapOperationId = expectObserveRejects(
    tamperSwapOperationId(observed), { ...expected, operationId: observed.operationId }, "operationId", observeMirrorSnapshot,
  );
  return { wrongRecipient, lostD, lostOperationId, swapOperationId, observed };
}

export async function runPw00({ mode, prefix = "" }) {
  const f = createPwEnvironment(mode, prefix, true);
  const cleanupErrors = [];
  try {
    const { version } = await openBaseCatalog(prefix);
    const background = await runBackgroundPt01(prefix);

    const wl01Result = await wl01(f);
    const wp03result = await wp03(f, version);
    const wl04 = await wl04Candidate(f, version);

    const w7Content = await runBackgroundW(prefix, f.projectId);
    const w7Session = await f.openSession(w7Content, f.projectId);
    const w7Client = await f.client("Project", w7Session.scope);
    const steps = await applySevenEdits(f, w7Client);
    const directPorts = await wl02(f, w7Session.scope, w7Client);
    await wl03(f, w7Session.scope, w7Client);
    const { result, after } = await applyM(f, w7Client);
    const observed = {
      scope: transportScope(w7Session.scope), actor: "Application", recipient: "Project",
      text: after.text, documentRevision: after.documentRevision,
      projectRevision: result.value.projectRevision, previous: result.value.previous,
    };
    const negatives = negativesFromClientObservation(observed);
    const mirrorNegatives = {
      editor: negativesFromMirrorObservation(directPorts.editorObserved),
      analysis: negativesFromMirrorObservation(directPorts.analysisObserved),
    };
    const clientPt01 = { steps, m: observed };
    await f.safeRelease(w7Session.scope);

    return {
      mode,
      signaturesVerified: true,
      background,
      wl01: wl01Result,
      wl04,
      directPorts,
      wp03: wp03result,
      clientPt01,
      negatives,
      mirrorNegatives,
    };
  } finally {
    for (const s of [...f.scopesToRelease].reverse()) {
      try {
        await f.safeRelease(s);
      } catch (error) {
        cleanupErrors.push(error);
      }
    }
    try {
      await f.safeRelease(f.scope);
    } catch (error) {
      cleanupErrors.push(error);
    }
    f.cleanup();
    if (cleanupErrors.length) {
      throw cleanupErrors[0];
    }
  }
}
