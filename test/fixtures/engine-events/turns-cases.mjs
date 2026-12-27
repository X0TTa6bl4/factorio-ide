import { check } from "../workers/observe.mjs";
import { SIGNAL_A, SIGNAL_C } from "./station.mjs";

function v(result) {
  check(result.ok, result.error?.code + " " + result.error?.path);
  return result.value;
}

async function stepDone(client, tick) {
  const reply = v(await client.step(1));
  check(reply.stop === "done", "stop " + reply.stop);
  check(reply.completed === 1 && reply.tick === tick && reply.version === tick, "граница " + tick);
  return reply;
}

async function readA(client, net, letter = "A") {
  const channel = letter === "A" ? SIGNAL_A : letter === "C" ? SIGNAL_C :
    { type: "virtual", name: `signal-${letter}`, quality: "normal" };
  return v(await client.read(net, channel));
}

async function rejectedStep(client, tick) {
  const before = await client.observe();
  const publishedBefore = await publishedState(client, tick);
  const reply = v(await client.step(1));
  check(reply.stop === "error" && reply.completed === 0 && reply.tick === tick && reply.version === tick,
    "отказ сохранил границу " + tick);
  const records = await client.traffic();
  const after = await client.observe();
  const publishedAfter = await publishedState(client, tick);
  return {
    before, after, publishedBefore, publishedAfter,
    accepted: records.slice(-2).map(({ op, accepted }) => [op, accepted]),
    code: reply.fault?.code,
  };
}

async function publishedState(client, tick) {
  const changes = v(await client.getChanges(tick));
  const states = [];
  for (const id of client.meta.eventIds) states.push(v(await client.getDeviceState(id)));
  const contributions = [];
  for (const networkId of client.meta.networkIds) {
    for (const letter of ["A", "B", "C"]) {
      const signal = { ...SIGNAL_A, name: "signal-" + letter };
      contributions.push(v(await client.getContributions(networkId, signal)));
    }
  }
  return { changes, states, contributions };
}

export async function ev01(client) {
  const t0 = {
    rA: await readA(client, "R"),
    cG: await readA(client, "G", "C"),
    oA: await readA(client, "O"),
    n: v(await client.getDeviceState("sender")).fields.n,
    seen: v(await client.getDeviceState("receiver")).fields.seen,
  };
  const first = await stepDone(client, 1);
  const changes = v(await client.getChanges(0));
  check(changes.base === 0 && changes.version === 1 && changes.tick === 1 && changes.runId === first.runId, "getChanges");
  const oA1 = await readA(client, "O");
  const n1 = v(await client.getDeviceState("sender")).fields.n;
  const seen1 = v(await client.getDeviceState("receiver")).fields.seen;
  await stepDone(client, 2);
  const oA2 = await readA(client, "O");
  const n2 = v(await client.getDeviceState("sender")).fields.n;
  const seen2 = v(await client.getDeviceState("receiver")).fields.seen;
  const parts = v(await client.getContributions("O", SIGNAL_A));
  return {
    t0,
    t1: { oA: oA1, n: n1, seen: seen1 },
    t2: { oA: oA2, n: n2, seen: seen2 },
    parts,
    route: client.meta.route,
    traffic: await client.traffic(),
  };
}

export async function ev02(client, variant = "default") {
  await stepDone(client, 1);
  const parent = await client.getDeviceState("parent");
  const child = v(await client.getDeviceState("child"));
  return {
    variant, parent: parent.ok ? parent.value.fields.n : parent.error.code,
    child: child.fields.n, route: client.meta.route, traffic: await client.traffic(),
  };
}

export async function ev03(client, variant = "default") {
  if (variant === "forbidden-peer-write") {
    return rejectedStep(client, 0);
  }
  const pairs = [];
  for (let i = 0; i < 3; i++) {
    await stepDone(client, i + 1);
    const sender = v(await client.getDeviceState("sender")).fields.n;
    const receiver = v(await client.getDeviceState("receiver")).fields.senderN;
    pairs.push([sender, receiver]);
  }
  return { pairs, route: client.meta.route, traffic: await client.traffic() };
}

export async function ev04(client) {
  const oValues = [];
  const receiver = [];
  const parts = [];
  for (let tick = 1; tick <= 5; tick++) {
    await stepDone(client, tick);
    oValues.push(await readA(client, "O"));
    receiver.push(v(await client.getDeviceState("receiver")).fields.seen);
    parts.push(v(await client.getContributions("O", SIGNAL_A)));
  }
  return { oValues, receiver, parts };
}

export async function ev05(client) {
  await stepDone(client, 1);
  const a0 = await readA(client, "O");
  const b0 = await readA(client, "O", "B");
  const c0 = await readA(client, "O", "C");
  const beforeStep2 = await readA(client, "O", "C");
  await stepDone(client, 2);
  const a1 = await readA(client, "O");
  const b1 = await readA(client, "O", "B");
  const c1 = await readA(client, "O", "C");
  await stepDone(client, 3);
  return {
    first: [a0, b0, c0], second: [a1, b1, c1], cBeforeStep2: beforeStep2,
    third: [await readA(client, "O"), await readA(client, "O", "B"), await readA(client, "O", "C")],
  };
}

export async function ev06(client, variant = "default") {
  if (variant === "clear-signal") {
    return rejectedStep(client, 0);
  }
  await stepDone(client, 1);
  const oA1 = await readA(client, "O");
  const oB1 = await readA(client, "O", "B");
  const gA1 = await readA(client, "G");
  const parts1 = v(await client.getContributions("O", SIGNAL_A));
  await stepDone(client, 2);
  const oA2 = await readA(client, "O");
  const oB2 = await readA(client, "O", "B");
  const gA2 = await readA(client, "G");
  const gC2 = await readA(client, "G", "C");
  const parts2 = v(await client.getContributions("O", SIGNAL_A));
  const partsB2 = v(await client.getContributions("O", { ...SIGNAL_A, name: "signal-B" }));
  return {
    after1: { oA: oA1, oB: oB1, gA: gA1, parts: parts1 },
    after2: { oA: oA2, oB: oB2, gA: gA2, gC: gC2, parts: parts2, partsB: partsB2 },
  };
}

export async function ev07(client) {
  const readings = [];
  const boundaries = [await client.observe()];
  for (let step = 0; step < 7; step++) {
    await stepDone(client, step + 1);
    const state = v(await client.getDeviceState("receiver"));
    readings.push(state.fields.readings);
    boundaries.push(await client.observe());
  }
  const traffic = await client.traffic();
  const inbox = traffic.filter(({ op }) => op === "evaluate")
    .map(({ args: [turn, inputs] }) => ({ tick: turn.tick, messages: inputs.inbox }));
  return { readings, boundaries, inbox };
}

export async function ev08(client) {
  await stepDone(client, 1);
  await stepDone(client, 2);
  const t1 = v(await client.getDeviceState("receiver")).fields.inbox;
  await stepDone(client, 3);
  const t2 = v(await client.getDeviceState("receiver")).fields.inbox;
  return { t1, t2 };
}

export async function ev09(client, variant = "default") {
  if (variant === "forbidden-address") return rejectedStep(client, 0);
  await stepDone(client, 1);
  const boundary = variant === "nested-seq" ? await client.observe() : undefined;
  await stepDone(client, 2);
  const request = v(await client.getDeviceState("receiver")).fields.request;
  if (variant === "nested-seq") return { boundary, request };
  const before = v(await client.getDeviceState("sender")).fields.lastReply;
  await stepDone(client, 3);
  const reply = v(await client.getDeviceState("sender")).fields.lastReply;
  return { request, before, reply };
}

export async function ev10(client) {
  const receiver = [];
  for (let tick = 1; tick <= 5; tick++) {
    await stepDone(client, tick);
    receiver.push(v(await client.getDeviceState("receiver")).fields.seen);
  }
  const traffic = await client.traffic();
  return { traffic, receiver };
}

export async function ev11(client, variant = "default") {
  await stepDone(client, 1);
  const first = v(await client.getDeviceState("sender")).fields;
  if (variant === "mutate-read") await stepDone(client, 2);
  return {
    ...first,
    rA: await readA(client, "R"),
    gC: await readA(client, "G", "C"),
  };
}

export async function ev12(client, variant) {
  const accepted = [
    "i32-min", "i32-max", "pulse-i32-min", "pulse-i32-max", "pulse-two-steps", "pulse-max-safe",
  ].includes(variant);
  if (!accepted) {
    const refusal = await rejectedStep(client, 0);
    return { ...refusal, noContribution: v(await client.getContributions("O", SIGNAL_A)) };
  }
  await stepDone(client, 1);
  const t1 = await readA(client, "O");
  await stepDone(client, 2);
  const t2 = await readA(client, "O");
  return { t1, t2 };
}

export async function ev13(client) {
  const rSeries = [await readA(client, "R")];
  for (let i = 0; i < 4; i++) {
    await stepDone(client, i + 1);
    rSeries.push(await readA(client, "R"));
  }
  const clock = v(await client.getDeviceState("clock"));
  return { rSeries, pairs: clock.fields.pairs, route: client.meta.route, traffic: await client.traffic() };
}

export async function ev14(client, variant = "default") {
  const initialRa = v(await client.getDeviceState("ra")).fields.buf;
  await stepDone(client, 1);
  if (variant.startsWith("invalid-")) return rejectedStep(client, 1);
  const ra = v(await client.getDeviceState("ra")).fields.buf;
  const rb = v(await client.getDeviceState("rb")).fields.buf;
  await stepDone(client, 2);
  check(typeof client.randomInputs === "function",
    "TURNS_STAND_BLOCKED: нет наблюдаемого EventWorker SimulationWorker для randomUnit");
  const records = await client.randomInputs();
  const prepare = (await client.traffic()).find(({ op }) => op === "prepare");
  return {
    initialRa, ra, rb, records, seed: prepare.args[2],
    ra2: v(await client.getDeviceState("ra")).fields.buf,
    rb2: v(await client.getDeviceState("rb")).fields.buf,
  };
}

const CASES = {
  "EV-01": (c) => ev01(c),
  "EV-02": (c, v) => ev02(c, v),
  "EV-03": (c, v) => ev03(c, v),
  "EV-04": (c) => ev04(c),
  "EV-05": (c) => ev05(c),
  "EV-06": (c, v) => ev06(c, v),
  "EV-07": (c) => ev07(c),
  "EV-08": (c) => ev08(c),
  "EV-09": (c, v) => ev09(c, v),
  "EV-10": (c) => ev10(c),
  "EV-11": (c, v) => ev11(c, v),
  "EV-12": (c, v) => ev12(c, v),
  "EV-13": (c) => ev13(c),
  "EV-14": (c, v) => ev14(c, v),
};

export function runCase(testName, client, variant) {
  const fn = CASES[testName];
  if (!fn) throw new Error("нет кейса " + testName);
  return fn(client, variant);
}