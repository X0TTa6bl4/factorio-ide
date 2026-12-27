import assert from "node:assert/strict";
import test from "node:test";
import { GUARD_BOUNDARIES, GUARD_IDS, SIGNAL_B, guardInput } from "../../fixtures/engine-events/guard.mjs";
import { runEventCase } from "../../fixtures/engine-events/scenarios.mjs";
import {
  assertBoundary, assertDiscard, assertGuestProposal, assertNoChanges, assertPublication, assertSameBoundary,
  assertTraffic, decision, exchange, expectedQueue, failure, observePublic, value,
} from "../../fixtures/engine-events/faults-assertions.mjs";

function guardCase(t, options, exercise) {
  return runEventCase(t, { scenario: "guard", ...options }, async (client, setup, { faults }) => {
    await client.open();
    return exercise(client, faults, setup.variant);
  });
}

async function rows(faults, tag, from) {
  return (await faults.rows(tag, from)).map(({ entry }) => entry);
}

async function requests(faults, from) {
  return (await rows(faults, "wire-send", from)).map(({ packet }) => packet)
    .filter(({ kind }) => kind === "request");
}

async function published(faults, tick, runId, from) {
  return (await faults.next("publication", (row) => row.tick === tick && row.runId === runId, from)).entry;
}

async function verifyAcks(faults, sequence, from) {
  for (const packet of sequence) {
    const matches = ({ epoch, packet: reply }) => epoch === packet.epoch && reply.requestId === packet.requestId;
    const reply = (await faults.next("wire-receive", matches, from)).entry.packet;
    const ack = (await faults.next("wire-send", (entry) => matches(entry) && entry.packet.kind === "ack", from)).entry.packet;
    assertConfirmed(packet, reply, ack);
  }
}

function assertDomainDecision(request, reply) {
  exchange(request, reply);
  if (["commit", "discard"].includes(request.op)) {
    assert.deepEqual(reply.result, { ok: true, value: null }, "успешное доменное решение " + request.op);
  }
}

function assertConfirmed(request, reply, ack) {
  assertDomainDecision(request, reply);
  exchange(request, ack);
  assert.equal(ack.kind, "ack");
}

function assertEvaluateFault(result, expected) {
  const { retryable, code, tick, source, deviceId } = result?.error ?? {};
  assert.deepEqual({ ok: result?.ok, retryable, code, tick, source, deviceId },
    { ok: false, retryable: false, ...expected }, "доменный отказ evaluate");
}

async function budgetAtSecond(faults, evaluate, variant, from) {
  const expected = { code: "budget-exceeded", deviceId: "Guard", tick: 2, source: guardInput(variant).budgetSource };
  const guest = (await faults.next("guest-result", ({ packet }) => packet.requestId === evaluate.requestId, from)).entry;
  const reply = (await faults.next("wire-receive", ({ packet }) => packet.requestId === evaluate.requestId, from)).entry.packet;
  exchange(evaluate, guest.packet);
  exchange(evaluate, reply);
  assertEvaluateFault(guest.result, expected);
  assertEvaluateFault(reply.result, expected);
  const example = { ok: false, error: { ...expected, retryable: false } };
  assertEvaluateFault(example, expected);
  assert.throws(() => assertEvaluateFault({ ok: false, error: { ...example.error, code: "script-error" } }, expected),
    /доменный отказ evaluate/);
  assert.throws(() => assertEvaluateFault({ ok: false, error: { ...example.error, source: { ...expected.source, from: 0 } } },
    expected), /доменный отказ evaluate/);
}

async function prepareFirst(client, faults) {
  const initial = await observePublic(client, 0);
  assertBoundary(initial, 0);
  const result = await client.step();
  decision(result, 1, 1, "done", initial.runId);
  const { seed } = await published(faults, 1, initial.runId);
  const first = await observePublic(client, 1, seed);
  assertBoundary(first, 1);
  return first;
}

function guardedStepResult(tick, stop, fault, runId = "sample-run", completed = 0) {
  return { ok: true, value: { tick, version: tick, stop, runId, completed, ...(fault && { fault }) } };
}

function testDecisionSensitivity(tick, stop, fault, completed) {
  const expected = guardedStepResult(tick, stop, fault, undefined, completed);
  const inspect = (result) => decision(result, tick, completed, stop, "sample-run", fault);
  inspect(expected);
  const wrong = structuredClone(expected);
  wrong.value.version++;
  assert.throws(() => inspect(wrong), /результат относится к точной принятой границе/);
  if (fault) {
    const wrongFault = structuredClone(expected);
    wrongFault.value.fault.code = "busy";
    assert.throws(() => inspect(wrongFault), /Fault принятого шага/);
    if (fault.source) {
      const wrongRange = structuredClone(expected);
      wrongRange.value.fault.source.from++;
      assert.throws(() => inspect(wrongRange), /Fault принятого шага/);
    }
  }
}

test("EF-00", async (t) => {
  await guardCase(t, {}, async (client, faults) => {
    const first = await prepareFirst(client, faults);
    const barrier = await faults.hold(client, "evaluate");
    const from = faults.cursor();
    const command = client.step();
    try {
      const { entry } = await barrier.captured;
      assert.equal(entry.header.payload.turn.tick, 1);
      assert.equal(entry.payload.turn.runId, first.runId);
      assertGuestProposal(entry.result, 2);
      assertSameBoundary(await observePublic(client, 1, first.seed), first);
      assertTraffic(await requests(faults, from), ["evaluate"]);
      assert.deepEqual(await rows(faults, "publication", from), []);
    } finally {
      await barrier.release();
      await command;
    }
    decision(await command, 2, 1, "done", first.runId);
    const next = await observePublic(client, 2, first.seed);
    assertBoundary(next, 2);
    for (const [key, damaged, message] of [
      ["a", 1, /суммы O.A/],
      ["queue", [], /очередь принятой границы/],
      ["seen", 0, /поля принятой границы/],
    ]) {
      assert.throws(() => assertBoundary({ ...next, [key]: damaged }, 2), message);
    }
    return { ticks: [first.tick, next.tick], effect: [next.a, next.seen, next.queue[0].data.n] };
  });
});

async function longRun(client, faults, variant) {
  const fault = variant === "fault";
  const terminal = fault ? 74 : 75;
  const initial = await observePublic(client, 0);
  assertBoundary(initial, 0);
  const expectedFault = fault ? { code: "script-error", deviceId: "Guard", source: guardInput(variant).faultSource } : undefined;
  const from = faults.cursor();
  const actual = await client.step(fault ? 100 : 75);
  testDecisionSensitivity(terminal, fault ? "error" : "done",
    expectedFault && { ...expectedFault, tick: 75, retryable: false }, terminal);
  decision(actual, terminal, terminal, fault ? "error" : "done", initial.runId, expectedFault);
  assertNoChanges(await client.getChanges(terminal), terminal, initial.runId);
  await faults.fence(client);
  const boundaries = await rows(faults, "publication", from);
  const expires = await rows(faults, "expiry", from);
  const evaluations = await rows(faults, "guest-result", from);
  const mediatorReplies = await rows(faults, "mediator-reply", from);
  const calls = await rows(faults, "event-call", from);
  const traffic = await requests(faults, from);
  const seed = boundaries[0]?.seed;

  assert.deepEqual(boundaries.map(({ tick }) => tick), Array.from({ length: terminal }, (_, i) => i + 1));
  assert.equal(expires.length, terminal);
  for (const [i, state] of boundaries.entries()) {
    const tick = i + 1;
    assertPublication(state, tick, initial.runId, seed);
    const pulse = GUARD_BOUNDARIES[tick];
    assert.deepEqual(expires[i], pulse?.expiry ? [pulse.expiry] : [], "срок принятого импульса на границе " + tick);
    if (pulse?.expiry) assert.equal(expires[i][0] - tick, pulse.remaining);
  }
  assert.deepEqual(calls.map(({ deviceId, tick, phase }) => [deviceId, tick, phase]),
    Array.from({ length: 75 }, (_, tick) => GUARD_IDS.map((id) => [id, tick, "step"])).flat());
  assert.ok(calls.every((call) => call.seed === seed));
  const guestProposals = evaluations.filter(({ packet }) => packet.op === "evaluate");
  assert.equal(guestProposals.length, 75);
  for (const [i, { result }] of guestProposals.slice(0, terminal).entries()) {
    const proposed = assertGuestProposal(result, i + 1);
    assert.deepEqual(proposed, boundaries[i].states[0].fields.randomPair, "поля гостя приняты ровно один раз");
  }
  const expectedTraffic = [
    ...Array.from({ length: terminal }, () => ["evaluate", "commit"]).flat(),
    ...(fault ? ["evaluate", "discard"] : []),
  ];
  assertTraffic(traffic, expectedTraffic);
  assertTraffic(evaluations.map(({ packet }) => packet), expectedTraffic);
  assertTraffic(mediatorReplies, expectedTraffic);
  for (const [index, request] of traffic.entries()) {
    const guest = evaluations[index];
    const mediated = mediatorReplies[index];
    exchange(request, guest.packet);
    assertDomainDecision(request, mediated);
    assert.deepEqual(mediated.result, guest.result, "посредник передал исходный ответ гостя");
  }
  await verifyAcks(faults, traffic, from);

  const after = await observePublic(client, terminal, seed);
  assertBoundary(after, terminal);
  assert.deepEqual(after.queue, boundaries.at(-1).queue);
  assert.deepEqual(after.randomPair, boundaries.at(-1).states[0].fields.randomPair);
  if (fault) {
    assertDiscard(traffic.slice(-2), traffic.at(-2).payload.turn);
    assertEvaluateFault(guestProposals.at(-1).result, { ...expectedFault, tick: 75 });
  } else {
    const finalFrom = faults.cursor();
    decision(await client.step(), 76, 1, "done", initial.runId);
    assertBoundary(await observePublic(client, 76, seed), 76);
    await faults.fence(client);
    const lastPublications = await rows(faults, "publication", finalFrom);
    assert.deepEqual(lastPublications.map(({ tick }) => tick), [76], "ровно одна публикация следующего шага");
    assertPublication(lastPublications[0], 76, initial.runId, seed);
    assert.deepEqual(await rows(faults, "expiry", finalFrom), [[]], "срок B снят на новой границе");
    const finalTraffic = await requests(faults, finalFrom);
    assertTraffic(finalTraffic, ["evaluate", "commit"]);
    await verifyAcks(faults, finalTraffic, finalFrom);
  }
  return { terminal, evaluations: guestProposals.length, commits: terminal, discarded: Number(fault) };
}

test("EF-01", async (t) => {
  await guardCase(t, { variants: ["fault"] }, longRun);
});

test("EF-02", async (t) => {
  await guardCase(t, {}, longRun);
});

const badStamp = Object.fromEntries(["stepId", "runId", "commandId", "tick"].map((key) => [
  key, ["invalid-input", (value) => { value[key] = key === "tick" ? value.tick + 1 : crypto.randomUUID(); }],
]));
const sender = (reply) => reply.changes[0];
const lastState = (reply) => reply.changes.at(-1).state;
const badState = {
  copy: ["invalid-input", (reply) => { lastState(reply).deviceId = "copy"; }],
  duplicate: ["duplicate-id", (reply) => { lastState(reply).deviceId = "Sender"; }],
  "unset-and-field": ["invalid-state", (reply) => { lastState(reply).unset.push("calls"); }],
  NaN: ["invalid-state", (reply) => { lastState(reply).fields.calls = NaN; }],
};
const badWrite = {
  "foreign-network": ["forbidden-operation", (reply) => { sender(reply).writes[0].networkId = "G"; }],
  "unknown-signal": ["unknown-id", (reply) => { sender(reply).writes[0].signal.name = "never-in-catalog"; }],
  "above-i32": ["invalid-input", (reply) => { sender(reply).writes[0].value = 2_147_483_648; }],
  "zero-duration": ["invalid-input", (reply) => {
    sender(reply).writes.push({ ...sender(reply).writes[0], signal: SIGNAL_B, op: "pulse", duration: 0 });
  }],
};
const message = (reply) => sender(reply).messages[0];
const badMail = {
  from: ["forbidden-operation", (reply) => { message(reply).from.deviceId = "Receiver"; }],
  to: ["forbidden-operation", (reply) => { message(reply).to.deviceId = "Guard"; }],
  sentTick: ["invalid-input", (reply) => { message(reply).sentTick++; }],
  deliveryTick: ["invalid-input", (reply) => { message(reply).deliveryTick++; }],
  sequence: ["invalid-input", (reply) => { message(reply).sequence++; }],
  type: ["invalid-input", (reply) => { message(reply).type = ""; }],
};

async function corrupted(t, variants) {
  await guardCase(t, { variants: Object.keys(variants) }, async (client, faults, variant) => {
    const first = await prepareFirst(client, faults);
    const primary = await client.attempt();
    const peer = variants === badStamp ? await client.control("open-peer") : null;
    try {
      return await rejectCorrupted(client, faults, variant, variants[variant], first, primary, peer);
    } finally {
      if (peer) await client.control("close-peer");
    }
  });
}

async function rejectCorrupted(client, faults, variant, [code, mutate], first, primary, peer) {
  let injected;
  const hold = await faults.hold(client, "evaluate", (copy) => {
    value(copy, "до подмены принят настоящий Turn");
    mutate(copy.value);
    injected = copy.value;
  });
  const wireHold = peer && await faults.holdWire(client, "evaluate", primary);
  const from = faults.cursor();
  const command = client.step();
  let authentic;
  let isolatedReply;
  try {
    if (peer) {
      isolatedReply = (await wireHold.captured).entry;
      assert.notEqual(peer.attempt, primary, "два независимо подтверждённых порта");
      assert.notEqual(peer.epoch, isolatedReply.epoch, "у отдельного канала своя epoch");
      assertGuestProposal(isolatedReply.result, 2);
      const separate = faults.cursor();
      await client.inspect("ef-replay", { packet: isolatedReply }, peer.attempt);
      const replay = await faults.next("wire-receive", (row) =>
        row.attempt === peer.attempt && row.packet.requestId === isolatedReply.requestId, separate);
      assert.equal(replay.entry.epoch, peer.epoch);
      assert.deepEqual(replay.entry.packet, isolatedReply, "во второй MessagePort отправлены подлинные Header и Reply");
      assertSameBoundary(await observePublic(client, 1, first.seed), first);
      const peerState = await client.inspect("diag", {}, peer.attempt);
      assert.equal(peerState.acks.some(({ requestId }) => requestId === isolatedReply.requestId), false,
        "отдельный посредник не получил Ack чужого Reply");
      assert.equal((await rows(faults, "wire-receive", separate)).some((row) =>
        row.attempt === primary && row.packet.requestId === isolatedReply.requestId), false,
      "исходный порт ещё ждёт подлинный Reply");
      assert.deepEqual(await rows(faults, "held-domain", separate), [], "чужой Reply не дошёл до Engine");
      assert.deepEqual(await rows(faults, "publication", separate), []);
      await wireHold.release();
    }
    const { entry } = await hold.captured;
    authentic = entry.result.value;
    assertGuestProposal(entry.result, 2);
    const wire = (await faults.next("wire-receive",
      (row) => row.attempt === primary && row.packet.requestId === entry.header.requestId, from)).entry.packet;
    exchange(entry.header, wire);
    assert.deepEqual(wire.result, entry.result);
    if (peer) assert.deepEqual(wire, isolatedReply, "только исходный канал передал ответ в путь Engine");
    assertSameBoundary(await observePublic(client, 1, first.seed), first);
  } finally {
    try {
      await wireHold?.release();
    } finally {
      await hold.release();
      await command;
    }
  }
  const actual = await command;
  assert.notDeepEqual(injected, authentic, "изменена доменная копия, принятая EventPort");
  assertNoChanges(await client.getChanges(1), 1, first.runId);
  assertSameBoundary(await observePublic(client, 1, first.seed), first);
  await faults.fence(client, primary);
  const traffic = await requests(faults, from);
  assertDiscard(traffic, traffic[0].payload.turn);
  await verifyAcks(faults, traffic, from);
  const rejection = (await faults.next("wire-receive",
    ({ packet }) => packet.requestId === traffic[1].requestId, from)).entry.packet;
  assert.equal(value(rejection.result, "подтверждённый discard"), null);
  const meta = { code, tick: 2, retryable: false };
  testDecisionSensitivity(1, "error", meta, 0);
  decision(actual, 1, 0, "error", first.runId, { code });
  return { variant, code, tick: 1, discard: true };
}

test("EF-03", async (t) => {
  await corrupted(t, badStamp);
});

test("EF-04", async (t) => {
  await corrupted(t, badState);
});

test("EF-05", async (t) => {
  await corrupted(t, badWrite);
});

test("EF-06", async (t) => {
  await corrupted(t, badMail);
});

test("EF-07", async (t) => {
  await guardCase(t, { variants: ["budget"] }, async (client, faults, variant) => {
    const first = await prepareFirst(client, faults);
    const from = faults.cursor();
    const actual = await client.step();
    const expectedFault = { code: "budget-exceeded", deviceId: "Guard", source: guardInput(variant).budgetSource };
    await faults.fence(client);
    const traffic = await requests(faults, from);
    assertDiscard(traffic, traffic[0].payload.turn);
    await verifyAcks(faults, traffic, from);
    await budgetAtSecond(faults, traffic[0], variant, from);
    assertSameBoundary(await observePublic(client, 1, first.seed), first);
    assert.equal((await client.inspect("diag")).guestAlive, true);
    assert.deepEqual(await rows(faults, "watchdog", from), []);
    testDecisionSensitivity(1, "error", { ...expectedFault, retryable: false, tick: 2 }, 0);
    decision(actual, 1, 0, "error", first.runId, expectedFault);
    return { code: expectedFault.code, tick: 1, discard: true };
  });
});

function assertCancelledTraffic(traffic, late) {
  assertTraffic(traffic, late ? ["evaluate", "commit"] : ["evaluate", "discard"]);
  if (!late) assertDiscard(traffic, traffic[0].payload.turn);
}

function assertCancelledPublications(publications, late) {
  assert.deepEqual(publications.map(({ tick }) => tick), late ? [2] : [], "публикации отменённого пакета");
}

function assertRetry(actual, previousTurn, acceptedTurn, discardedPair) {
  assert.deepEqual(actual.randomPair, discardedPair, "повтор использует обе прежние дроби");
  assert.notEqual(acceptedTurn.commandId, previousTurn.commandId, "новая команда повтора");
  assert.notEqual(acceptedTurn.stepId, previousTurn.stepId, "новый шаг повтора");
}

function controlCancellation(late) {
  const op = late ? "commit" : "discard";
  const turn = { runId: "sample-run", commandId: "sample-command", stepId: "sample-step", tick: 1 };
  const header = { projectId: "p", sessionId: "s", epoch: "e", protocol: 1, lane: "event", generation: 0 };
  const traffic = [
    { ...header, seq: 1, requestId: "sample-evaluate", op: "evaluate", payload: { turn } },
    { ...header, seq: 2, requestId: "sample-decision", op, payload: { turn } },
  ];
  assertCancelledTraffic(traffic, late);
  assert.throws(() => assertCancelledTraffic([...traffic, { op: "commit" }], late), /порядок и количество операций/);
  if (!late) {
    const wrong = [traffic[0], { ...traffic[1], payload: { turn: { ...turn, stepId: "other-attempt" } } }];
    assert.throws(() => assertCancelledTraffic(wrong, late), /отзывается исходный Turn/);
  }

  const { payload, ...deciding } = traffic[1];
  const ack = { ...deciding, kind: "ack" };
  const reply = { ...deciding, kind: "reply", result: { ok: true, value: null } };
  assertConfirmed(deciding, reply, ack);
  const wrong = { ...reply, result: { ok: false, error: { code: "stale", retryable: false } } };
  assert.throws(() => assertConfirmed(deciding, wrong, ack), /успешное доменное решение/);

  const publications = late ? [{ tick: 2 }] : [];
  assertCancelledPublications(publications, late);
  assert.throws(() => assertCancelledPublications([...publications, { tick: late ? 3 : 2 }], late),
    /публикации отменённого пакета/);

  if (!late) {
    const pair = [0.2, 0.7];
    const next = { ...turn, commandId: "sample-retry", stepId: "sample-retry-step" };
    assertRetry({ randomPair: [...pair] }, turn, next, pair);
    assert.throws(() => assertRetry({ randomPair: [0.3, 0.7] }, turn, next, pair), /обе прежние дроби/);
    assert.throws(() => assertRetry({ randomPair: [0.2, 0.8] }, turn, next, pair), /обе прежние дроби/);
    assert.throws(() => assertRetry({ randomPair: pair }, turn, { ...next, stepId: turn.stepId }, pair),
      /новый шаг повтора/);
  }
  return op;
}

test("EF-08", async (t) => {
  for (const late of [false, true]) {
    const op = controlCancellation(late);
    t.diagnostic("EF-08 контроль " + op +
      ": верные наблюдения приняты, лишний commit, ошибка решения с тем же Ack и лишняя публикация отклонены" +
      (late ? "" : ", другой Turn и изменения каждой дроби отклонены"));
  }
  await guardCase(t, { route: "worker", variants: ["before-commit", "after-commit"] }, async (client, faults, variant) => {
    const late = variant === "after-commit";
    const first = await prepareFirst(client, faults);
    const from = faults.cursor();
    const barrier = late ? await faults.holdWire(client, "commit") : await faults.hold(client, "evaluate");
    const command = client.step(2);
    let discardedPair;
    try {
      const { entry } = await barrier.captured;
      assertSameBoundary(await observePublic(client, 1, first.seed), first);
      assertTraffic(await requests(faults, from), late ? ["evaluate", "commit"] : ["evaluate"]);
      if (!late) discardedPair = assertGuestProposal(entry.result, 2);
      const header = await client.control("cancel");
      const signal = await faults.next("cancel", (data) => data.requestId === header.requestId, from);
      exchange(header, signal.entry);
      assertSameBoundary(await observePublic(client, 1, first.seed), first);
    } finally {
      await barrier.release();
      await command;
    }
    const actual = await command;
    const expectedTick = late ? 2 : 1;
    testDecisionSensitivity(expectedTick, "cancelled", undefined, Number(late));
    decision(actual, expectedTick, Number(late), "cancelled", first.runId);
    await faults.fence(client);
    const traffic = await requests(faults, from);
    assertCancelledTraffic(traffic, late);
    await verifyAcks(faults, traffic, from);
    assertBoundary(await observePublic(client, expectedTick, first.seed), expectedTick);
    assertCancelledPublications(await rows(faults, "publication", from), late);
    if (!late) {
      decision(await client.step(), 2, 1, "done", first.runId);
      const second = await observePublic(client, 2, first.seed);
      assertBoundary(second, 2);
      await faults.fence(client);
      const accepted = (await requests(faults, from)).findLast(({ op }) => op === "evaluate");
      assertRetry(second, traffic[0].payload.turn, accepted.payload.turn, discardedPair);
    }
    return { variant, expectedTick, cancelled: true };
  });
});

function assertOnce(calls, tick) {
  assert.deepEqual(calls.map(({ deviceId, tick: at }) => [deviceId, at]),
    GUARD_IDS.map((id) => [id, tick]), "каждый main вызван ровно один раз");
}

function repeatRequest(request, repeat, same) {
  exchange(request, repeat);
  assert.equal(request.operationId, repeat.operationId, "operationId повтора");
  if (same) assert.deepEqual(repeat, request, "тот же пакет повтора");
  else {
    const changed = structuredClone(request);
    changed.payload.inputs.base++;
    assert.deepEqual(repeat, changed, "изменён только вход");
  }
}

test("EF-09", async (t) => {
  const variants = ["running-duplicate", "stored-decision", "different-input"];
  await guardCase(t, { route: "worker", variants }, async (client, faults, variant) => {
    const first = await prepareFirst(client, faults);
    const mode = { "running-duplicate": "running", "stored-decision": "stored", "different-input": "conflict" }[variant];
    const conflict = mode === "conflict";
    const stored = mode === "stored";
    const from = faults.cursor();
    await client.control("duplicate", { op: "evaluate", mode });
    if (!conflict) await client.control("duplicate", { op: "commit", mode });
    const actual = await client.step();
    await faults.fence(client);

    const expected = conflict ? ["evaluate", "evaluate", "commit"] : ["evaluate", "evaluate", "commit", "commit"];
    const trace = await faults.rows("wire-send", from);
    const traffic = await requests(faults, from);
    assertTraffic(traffic, expected);
    const duplicates = await rows(faults, "duplicate", from);
    const pairs = conflict ? [[traffic[0], traffic[1]]] : [[traffic[0], traffic[1]], [traffic[2], traffic[3]]];
    assert.deepEqual(duplicates, pairs.map(([req]) => ({ requestId: req.requestId, stored, same: !conflict })),
      "повтор обработан при незавершённом вызове или при сохранённом решении до Ack");
    for (const [req, repeat] of pairs) {
      repeatRequest(req, repeat, !conflict);
      const broken = { ...repeat, operationId: crypto.randomUUID() };
      assert.throws(() => repeatRequest(req, broken, !conflict), /operationId повтора/);
      const replies = (await rows(faults, "wire-receive", from)).map(({ packet }) => packet)
        .filter(({ requestId }) => requestId === req.requestId);
      assert.equal(replies.length, mode === "running" ? 1 : 2);
      for (const reply of replies) exchange(req, reply);
      if (conflict) failure(replies[1].result, "invalid-input");
      if (stored) assert.deepEqual(replies[0], replies[1], "сохранён тот же ранний Reply");
      if (req.op === "commit") assert.equal(value(replies[0].result, "реальный commit"), null);
      else assertGuestProposal(replies[0].result, 2);
    }
    const earlierAck = trace.findIndex(({ entry: { packet } }) =>
      packet.kind === "ack" && packet.requestId === traffic[0].requestId);
    const firstCommit = trace.findIndex(({ entry: { packet } }) => packet.kind === "request" && packet.op === "commit");
    assert.ok(earlierAck >= 0 && earlierAck < firstCommit, "первый штатный commit отправлен после Ack evaluate");
    assertOnce(await rows(faults, "event-call", from), 1);
    assert.deepEqual((await rows(faults, "publication", from)).map(({ tick }) => tick), [2]);
    assertBoundary(await observePublic(client, 2, first.seed), 2);
    decision(actual, 2, 1, "done", first.runId);
    testDecisionSensitivity(2, "done", undefined, 1);
    return { variant, requestPairs: pairs.length, boundaries: [2] };
  });
});

test("EF-10", async (t) => {
  await guardCase(t, { route: "worker" }, async (client, faults) => {
    const first = await prepareFirst(client, faults);
    const from = faults.cursor();
    await client.control("duplicate", { op: "commit", mode: "reply" });
    const result = await client.step();
    await faults.fence(client);
    const commit = (await requests(faults, from)).find(({ op }) => op === "commit");
    const recorded = (record) => record.entry.packet.requestId === commit.requestId;
    const entries = await faults.until(async () => {
      const replies = (await faults.rows("wire-receive", from)).filter(recorded);
      const acks = (await faults.rows("wire-send", from)).filter(recorded)
        .filter(({ entry }) => entry.packet.kind === "ack");
      return replies.length === 2 && acks.length >= 1 ? { replies, acks } : null;
    }, "повтор Reply и Ack commit");
    assert.deepEqual(entries.replies[0].entry.packet, entries.replies[1].entry.packet);
    for (const confirmation of [...entries.replies, ...entries.acks]) exchange(commit, confirmation.entry.packet);
    assert.ok(entries.acks.every(({ at }) => at >= entries.replies[1].at), "Ack вышел после повторного Reply");
    assertTraffic(await requests(faults, from), ["evaluate", "commit"]);
    assertOnce(await rows(faults, "event-call", from), 1);
    assert.deepEqual((await rows(faults, "publication", from)).map(({ tick }) => tick), [2]);
    assertBoundary(await observePublic(client, 2, first.seed), 2);
    decision(result, 2, 1, "done", first.runId);
    testDecisionSensitivity(2, "done", undefined, 1);
    decision(await client.step(), 3, 1, "done", first.runId);
    assertBoundary(await observePublic(client, 3, first.seed), 3);
    return { commits: 1, repeatedReply: true, tick: 3 };
  });
});

async function saveOld(client, faults) {
  const first = await prepareFirst(client, faults);
  const attempt = await client.attempt();
  const state = await client.inspect("ef-saved", {}, attempt);
  const packet = state.savedReply;
  assertGuestProposal(packet?.result, 1);
  await faults.fence(client, attempt);
  const calls = await rows(faults, "event-call");
  assertOnce(calls.filter(({ phase }) => phase === "step"), 0);
  assert.deepEqual(calls.filter(({ phase }) => phase === "constructor").map(({ deviceId }) => deviceId), GUARD_IDS);
  assert.equal(first.seen, 0, "неизменённое поле Receiver читается с принятой границы");
  assert.equal(packet.result.value.runId, first.runId);
  const role = await client.control("role-state");
  const observed = (await faults.next("simulation-receive", ({ header }) =>
    header.op === "step" && header.epoch === role.epoch)).entry;
  assertRoleGeneration(observed, role, 0, 0);
  return { first, attempt, packet, role, observed };
}

function assertRoleGeneration(observation, role, incoming, current) {
  const { header, requestedAnalysis, stateGeneration, stateAnalysis } = observation;
  assert.deepEqual([header.projectId, header.sessionId, header.epoch, requestedAnalysis, stateAnalysis],
    [role.scope.projectId, role.scope.sessionId, role.epoch, role.analysisId, role.analysisId],
    "команда принята действующей ролью и анализом");
  assert.deepEqual([header.generation, stateGeneration], [incoming, current],
    "поколения Header и состояния принимающей роли");
}

function assertStartedRole(observation, role, generation) {
  assert.equal(observation.header.op, "createSimulation");
  assertRoleGeneration({ ...observation, requestedAnalysis: observation.stateAnalysis }, role, generation, generation);
}

async function freshRun(client, old) {
  const attempt = await client.attempt();
  const initial = await observePublic(client, 0);
  function checkRestart(runId, port) {
    assert.notEqual(runId, old.first.runId, "новый runId");
    assert.notEqual(port, old.attempt, "новый порт");
  }
  checkRestart(initial.runId, attempt);
  assert.throws(() => checkRestart(old.first.runId, attempt), /новый runId/);
  assert.throws(() => checkRestart(initial.runId, old.attempt), /новый порт/);
  assertBoundary(initial, 0);
  await assertReadyBoundary(client, initial.runId);
  return { attempt, initial };
}

async function assertReadyBoundary(client, runId) {
  const owner = await client.observe(0);
  assert.deepEqual([owner.runId, owner.error, owner.lost], [runId, null, false], "новый прогон без ошибки и потери");
}

async function rejectOldReply(client, faults, old, { attempt, initial }, cursor) {
  await client.inspect("ef-replay", { packet: old.packet }, attempt);
  const replay = await faults.next("wire-receive", ({ packet }) => packet.requestId === old.packet.requestId, cursor);
  assert.equal(replay.entry.attempt, attempt);
  assert.notEqual(replay.entry.epoch, old.packet.epoch);
  assert.deepEqual(replay.entry.packet, old.packet, "старый Reply доставлен на новый порт без подмены Header");
  assertSameBoundary(await observePublic(client, 0), initial);
  await assertReadyBoundary(client, initial.runId);
  await faults.fence(client, attempt);
  assert.deepEqual(await rows(faults, "publication", cursor), []);
  assert.equal((await rows(faults, "wire-send", cursor)).some(({ packet }) => packet.requestId === old.packet.requestId), false);
}

async function confirmFirstStep(client, faults, role, { attempt, initial }, cursor, generation, staleHeader) {
  decision(await client.step(), 1, 1, "done", initial.runId);
  const accepted = (await faults.next("simulation-receive", ({ header }) =>
    header.op === "step" && header.requestId !== staleHeader?.requestId, cursor)).entry;
  assertRoleGeneration(accepted, role, generation, generation);
  if (staleHeader) {
    assert.equal(accepted.header.seq, staleHeader.seq + 1, "проверка поколения сохранена на том же канале команд");
  }
  const { seed } = await published(faults, 1, initial.runId, cursor);
  assertBoundary(await observePublic(client, 1, seed), 1);
  await faults.fence(client, attempt);
  assert.deepEqual((await rows(faults, "publication", cursor)).map(({ tick }) => tick), [1]);
  return accepted.header.generation;
}

async function recover(client, faults, old, lostRole = false, alreadyProbed = false) {
  const from = faults.cursor();
  if (!alreadyProbed) {
    failure(await client.step(), "not-ready");
    assert.deepEqual(await requests(faults, from), [], "через потерянного владельца новый evaluate отсутствует");
  }
  let role;
  let firstAfterReplacement;
  if (lostRole) {
    const observedLoss = await client.control("role-state");
    assert.deepEqual(observedLoss.fault, { role: "Simulation", scope: old.role.scope,
      epoch: old.role.epoch, error: { code: "worker-lost", retryable: false } });
    const reset = await client.control("recover-role");
    assert.deepEqual(reset.blocked.map(({ reset, acquire }) => [reset.error?.code, acquire.error?.code]),
      Array.from({ length: 3 }, () => ["stale", "not-ready"]));
    assert.equal(value(reset.reset, "resetSimulation сохранённой роли"), null);
    failure(reset.repeated, "stale");
    failure(reset.beforeLoad, "not-ready");
    role = await client.control("role-state");
    assert.notEqual(role.epoch, old.role.epoch, "новая роль");
    const loaded = (await faults.next("simulation-started", ({ header }) => header.epoch === role.epoch, from)).entry;
    assertStartedRole(loaded, role, 0);
    firstAfterReplacement = await freshRun(client, old);
    const firstFrom = faults.cursor();
    await rejectOldReply(client, faults, old, firstAfterReplacement, firstFrom);
    await confirmFirstStep(client, faults, role, firstAfterReplacement, firstFrom, 0);
    const setup = (await rows(faults, "simulation-receive", from)).map(({ header }) => header)
      .filter(({ epoch, op }) => epoch === role.epoch && ["createSimulation", "reset"].includes(op));
    assertTraffic(setup, ["createSimulation"]);
  } else {
    role = await client.control("role-state");
    assert.equal(role.epoch, old.role.epoch, "EventWorker сброшен в прежней роли Simulation");
  }

  const resetFrom = faults.cursor();
  assert.equal(await client.control("reset"), null);
  const started = (await faults.next("simulation-started", ({ header }) => header.epoch === role.epoch, resetFrom)).entry;
  assertStartedRole(started, role, 1);
  const observedReset = (await faults.next("simulation-receive", ({ header }) =>
    header.op === "reset" && header.epoch === role.epoch, resetFrom)).entry;
  assertRoleGeneration(observedReset, role, 0, 0);
  assert.throws(() => assertStartedRole({ ...started, stateGeneration: 0 }, role, 1), /поколения Header/);
  assert.throws(() => assertStartedRole({ ...started, header: { ...started.header, epoch: crypto.randomUUID() } },
    role, 1), /команда принята действующей ролью/);

  const probe = await freshRun(client, old);
  if (firstAfterReplacement) {
    assert.notEqual(probe.initial.runId, firstAfterReplacement.initial.runId, "reset создал отдельный прогон поколения 1");
    assert.notEqual(probe.attempt, firstAfterReplacement.attempt, "у отдельного прогона свой EventPort");
  }
  const cursor = faults.cursor();
  const stale = await client.control("stale-generation-step", { generation: observedReset.header.generation });
  const staleAtOwner = (await faults.next("simulation-receive", ({ header }) => header.requestId === stale.requestId,
    cursor)).entry;
  assertRoleGeneration(staleAtOwner, role, 0, 1);
  failure(stale.result, "stale");
  assertSameBoundary(await observePublic(client, 0), probe.initial);
  await faults.fence(client, probe.attempt);
  assert.deepEqual(await requests(faults, cursor), [], "предыдущее поколение не привело к evaluate");
  if (!firstAfterReplacement) await rejectOldReply(client, faults, old, probe, cursor);
  const generation = await confirmFirstStep(client, faults, role, probe, cursor, 1, staleAtOwner.header);

  const recovered = firstAfterReplacement ?? probe;
  return {
    old: old.first.runId, recovered: recovered.initial.runId, recoveredPort: recovered.attempt,
    generation: [staleAtOwner.header.generation, generation], ticks: [0, 1],
    generationProbe: { runId: probe.initial.runId, port: probe.attempt },
  };
}

async function checkGuestClosed(faults, attempt, from) {
  await faults.next("port-closed", (entry) => entry.attempt === attempt, from);
  await faults.until(() => faults.workers.some(({ url, closed }) => url.endsWith("/event-worker.js") && closed),
    "CDP подтвердил завершение EventWorker");
}

async function lostReply(client, faults, variant) {
  const old = await saveOld(client, faults);
  const op = variant.startsWith("budget") ? "discard" : "commit";
  const from = faults.cursor();
  const barrier = await faults.holdWire(client, op);
  const command = client.step();
  try {
    const reply = (await barrier.captured).entry;
    const [evaluate, pending] = await requests(faults, from);
    assertDomainDecision(pending, reply);
    const guest = (await faults.next("guest-result", ({ packet }) => packet.requestId === pending.requestId, from)).entry;
    assertDomainDecision(guest.packet, reply);
    assert.deepEqual(guest.result, reply.result, "посредник удержал подлинное доменное решение EventWorker");
    assert.throws(() => assertDomainDecision(pending, { ...reply,
      result: { ok: false, error: { code: "stale", retryable: false } } }), /успешное доменное решение/);
    if (op === "discard") {
      assertDiscard([evaluate, pending], evaluate.payload.turn);
      await budgetAtSecond(faults, evaluate, variant, from);
    }
    assertSameBoundary(await observePublic(client, 1, old.first.seed), old.first);
    const watchdog = await faults.next("watchdog", (entry) => entry.requestId === reply.requestId, from);
    assert.equal(watchdog.entry.timeoutMs, 1000);
    await checkGuestClosed(faults, old.attempt, from);
  } finally {
    await barrier.release();
  }
  assertTraffic(await requests(faults, from), ["evaluate", op]);
  assertOnce(await rows(faults, "event-call", from), 1);
  assert.deepEqual(await rows(faults, "publication", from), []);
  return { old, result: await command, code: "outcome-unknown" };
}

test("EF-11", async (t) => {
  await guardCase(t, { route: "worker", variants: ["lost-commit", "budget-lost-discard"] }, async (client, faults, variant) => {
    return finishLoss(client, faults, await lostReply(client, faults, variant));
  });
});

async function stalled(client, faults, variant) {
  const old = await saveOld(client, faults);
  const mode = variant === "stall-revoke-hang" ? "hang" : variant === "stall-revoke-failure" ? "failure" : "normal";
  await client.armRevocation(old.attempt, mode);
  const from = faults.cursor();
  const command = client.step();
  let trigger;
  let result;
  try {
    const started = await faults.next("guest-enter", (packet) => packet.op === "evaluate" && packet.payload.turn.tick === 1, from);
    trigger = started.entry.requestId;
    await faults.next("handler-held", ({ requestId }) => requestId === trigger, from);
    assertSameBoundary(await observePublic(client, 1, old.first.seed), old.first);
    const sent = await faults.next("wire-send", ({ packet }) => packet.requestId === trigger, from);
    const limit = await faults.next("watchdog", (entry) => entry.requestId === trigger, from);
    assert.equal(limit.entry.timeoutMs, 1000);
    assert.ok(limit.at - sent.at >= 850 && limit.at - sent.at < 2500, "внешний watchdog EventPort истёк");
    assert.ok(started.at < limit.at, "вход обработчика до истечения watchdog");
    result = await command;
    assert.ok(performance.now() - sent.at < 3000, "конечный ответ при удержанном обработчике");
    await checkGuestClosed(faults, old.attempt, from);
    const revocation = await faults.next("revocation", (entry) => entry.attempt === old.attempt, from);
    assert.deepEqual(revocation.entry, { attempt: old.attempt, mode, stopped: true });
    assert.deepEqual(await rows(faults, "guest-result", from), [], "гость не вышел из заблокированного обработчика");
    assertTraffic(await requests(faults, from), ["evaluate"]);
    assert.deepEqual(await rows(faults, "publication", from), []);
  } finally {
    await client.releaseRevocation(old.attempt);
    if (trigger) await client.inspect("ef-release-handler", { requestId: trigger }, old.attempt);
  }
  return { old, result, code: "timeout" };
}

test("EF-12", async (t) => {
  await guardCase(t, { route: "worker", variants: ["stall", "stall-revoke-failure", "stall-revoke-hang"] },
    async (client, faults, variant) => {
      return finishLoss(client, faults, await stalled(client, faults, variant));
    });
});

async function crashed(client, faults, variant) {
  const old = await saveOld(client, faults);
  const simulation = variant === "simulation-crash";
  const from = faults.cursor();
  const barrier = simulation ? await faults.hold(client, "evaluate") : undefined;
  const command = client.step();
  let trigger;
  try {
    if (simulation) {
      await barrier.captured;
      assertSameBoundary(await observePublic(client, 1, old.first.seed), old.first);
      await client.control("crash");
      await faults.until(() => faults.workers.some(({ url, closed }) => url.endsWith("/simulation-worker.js") && closed),
        "CDP подтвердил завершение SimulationWorker");
      const shutdown = await client.inspect("revoke", {}, old.attempt);
      assert.equal(shutdown.verifiedStop, true);
      await client.releaseFrame(old.attempt);
    } else {
      const began = (await faults.next("guest-enter", (packet) => packet.op === "evaluate" &&
        packet.payload.turn.tick === 1, from)).entry;
      trigger = began.requestId;
      await faults.next("handler-held", ({ requestId }) => requestId === trigger, from);
      await client.inspect("ef-crash", { requestId: trigger }, old.attempt);
      const observed = await faults.next("guest-error-event", (entry) => entry.attempt === old.attempt, from);
      assert.equal(observed.entry.trusted, true, "посредник получил нативный Worker ErrorEvent");
      assert.match(observed.entry.reason, new RegExp("EF EventWorker crash " + trigger),
        "ошибка произошла внутри начатого evaluate");
      await faults.next("event-worker-lost-signal", (entry) => entry.attempt === old.attempt, from);
      await checkGuestClosed(faults, old.attempt, from);
    }
    const result = await command;
    assertTraffic(await requests(faults, from), ["evaluate"]);
    assert.deepEqual(await rows(faults, "publication", from), []);
    if (!simulation) {
      assert.deepEqual(await rows(faults, "watchdog", from), [], "потеря обработана до watchdog");
      assert.deepEqual(await rows(faults, "guest-result", from), [], "аварийный evaluate не вернул Reply");
    }
    return { old, result, code: "worker-lost", lostRole: simulation };
  } finally {
    if (simulation && !faults.workers.some(({ url, closed }) => url.endsWith("/simulation-worker.js") && closed)) {
      await barrier.release();
    }
    if (trigger) await client.inspect("ef-release-handler", { requestId: trigger }, old.attempt);
  }
}

async function crashedBetweenCommands(client, faults) {
  const old = await saveOld(client, faults);
  const from = faults.cursor();
  const id = crypto.randomUUID();
  await client.inspect("ef-idle-crash", { id }, old.attempt);
  const observed = await faults.next("guest-error-event", (entry) => entry.attempt === old.attempt, from);
  assert.equal(observed.entry.trusted, true, "посредник получил нативный Worker ErrorEvent");
  assert.match(observed.entry.reason, new RegExp("EF idle EventWorker crash " + id));
  await faults.next("event-worker-lost-signal", (entry) => entry.attempt === old.attempt, from);
  await checkGuestClosed(faults, old.attempt, from);
  assertSameBoundary(await observePublic(client, 1, old.first.seed), old.first);
  assert.deepEqual(await rows(faults, "evaluate-enter", from), [], "в момент потери не было evaluate");
  assert.deepEqual(await requests(faults, from), [], "до первой пробы новая команда на EventPort не отправлялась");
  assert.deepEqual((await rows(faults, "simulation-receive", from)).filter(({ header }) => header.op === "step"), []);

  const probeFrom = faults.cursor();
  const result = await client.step();
  const received = (await faults.next("simulation-receive", ({ header }) => header.op === "step", probeFrom)).entry;
  assertRoleGeneration(received, old.role, 0, 0);
  assertSameBoundary(await observePublic(client, 1, old.first.seed), old.first);
  assert.deepEqual(await rows(faults, "watchdog", from), []);
  assert.deepEqual(await requests(faults, from), [], "после потери нет новой операции EventPort");
  assert.deepEqual(await rows(faults, "guest-enter", from), [], "после потери нет вызова EventWorker");
  assert.deepEqual(await rows(faults, "publication", from), [], "после потери нет новой границы");
  const evaluations = await rows(faults, "evaluate-enter", probeFrom);
  return { old, result, code: "not-ready", betweenCommands: true, evaluations };
}

async function finishLoss(client, faults, loss, report) {
  const resumed = await recover(client, faults, loss.old, loss.lostRole, loss.betweenCommands);
  if (loss.lostRole && report) {
    report("После замены SimulationWorker: первый прогон " + resumed.recovered + ", порт " + resumed.recoveredPort +
      ", границы 0→1 в поколении 0; после отдельного reset: прогон " + resumed.generationProbe.runId +
      ", порт " + resumed.generationProbe.port + ", поколения " + resumed.generation.join("→"));
  }
  const expected = { ok: false, error: { code: loss.code, retryable: false } };
  failure(expected, loss.code);
  assert.throws(() => failure({ ...expected, error: { ...expected.error, retryable: true } }, loss.code),
    /внешний отказ/);
  assert.throws(() => failure(guardedStepResult(1, "error", expected.error), loss.code), /внешний отказ/);
  failure(loss.result, loss.code);
  if (loss.betweenCommands) {
    assert.deepEqual(loss.evaluations, [], "первая команда отклонена до входа в evaluate");
  }
  return resumed;
}

test("EF-13", async (t) => {
  await guardCase(t, { route: "worker", variants: ["event-crash", "event-idle-crash", "simulation-crash"] }, async (client, faults, variant) => {
    const cause = variant === "event-idle-crash" ? crashedBetweenCommands : crashed;
    return finishLoss(client, faults, await cause(client, faults, variant), (line) => t.diagnostic(line));
  });
});

test("EF-14", async (t) => {
  await guardCase(t, { route: "worker",
    variants: ["lost-commit", "budget-lost-discard", "stall", "stall-revoke-failure", "stall-revoke-hang",
      "event-crash", "event-idle-crash", "simulation-crash"] }, async (client, faults, variant) => {
    const cause = variant === "event-idle-crash" ? crashedBetweenCommands
      : variant.startsWith("stall") ? stalled : variant.endsWith("crash") ? crashed : lostReply;
    return finishLoss(client, faults, await cause(client, faults, variant), (line) => t.diagnostic(line));
  });
});
