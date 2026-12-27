import assert from "node:assert/strict";

export async function createFaultsControl(page) {
  const journal = [];
  const alterations = new Map();
  const fences = new Map();
  const workers = [];
  page.on("worker", (worker) => {
    const entry = { url: worker.url(), closed: false };
    workers.push(entry);
    worker.once("close", () => { entry.closed = true; });
  });
  page.on("console", (message) => {
    if (message.type() !== "debug") return;
    const line = message.text();
    const match = /^(ef-[\w-]+) (.*)$/.exec(line);
    if (!match) return;
    const tag = match[1];
    const entry = JSON.parse(match[2]);
    journal.push({ tag, entry, at: performance.now(), origin: message.location().url });
    if (tag === "ef-fence") {
      const fence = fences.get(entry.id);
      if (!fence || (entry.source !== "owner" && entry.attempt !== fence.attempt)) return;
      fence.pending.delete(entry.source);
      if (fence.pending.size === 0) fence.finish();
    }
  });
  await page.exposeFunction("faultsDomain", (id, result) => {
    const mutate = alterations.get(id);
    alterations.delete(id);
    if (mutate) mutate(result);
    return result;
  });

  async function rows(tag, from = 0) {
    return journal.slice(from).filter((row) => row.tag === "ef-" + tag);
  }

  async function until(find, label) {
    const deadline = performance.now() + 5500;
    do {
      const found = await find();
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 10));
    } while (performance.now() < deadline);
    assert.fail("EF_STAND: " + label);
  }

  async function next(tag, predicate, from) {
    return until(async () => (await rows(tag, from)).find(({ entry }) => predicate(entry)), tag);
  }

  async function hold(client, op, mutate) {
    const id = crypto.randomUUID();
    if (mutate) alterations.set(id, mutate);
    const from = journal.length;
    await client.control("arm", { id, op });
    return {
      captured: next("held-domain", (entry) => entry.id === id, from),
      async release() {
        await client.control("release", { id, op });
      },
    };
  }

  async function holdWire(client, op, attempt = undefined) {
    const id = crypto.randomUUID();
    attempt ??= await client.attempt();
    const from = journal.length;
    await client.inspect("ef-hold-wire", { op, id }, attempt);
    return {
      captured: next("mediator-reply", (entry) => entry.op === op, from),
      release: () => client.inspect("ef-release-wire", { id }, attempt),
    };
  }

  async function fence(client, attempt) {
    attempt ??= await client.attempt();
    assert.ok(attempt, "EF_STAND: барьер требует активную попытку EventPort");
    const id = crypto.randomUUID();
    const pending = new Set(["owner", "mediator", "guest"]);
    const reached = Promise.withResolvers();
    fences.set(id, { attempt, pending, finish: reached.resolve });
    const timeout = setTimeout(() => {
      reached.reject(new Error("EF_STAND: не доставлен барьер телеметрии: " + [...pending].join(", ")));
    }, 5500);
    try {
      await Promise.all([
        reached.promise,
        client.control("telemetry-fence", { id }),
        client.inspect("ef-telemetry-fence", { id }, attempt),
      ]);
    } finally {
      clearTimeout(timeout);
      fences.delete(id);
    }
  }

  return { rows, next, until, hold, holdWire, fence, cursor: () => journal.length, workers };
}
