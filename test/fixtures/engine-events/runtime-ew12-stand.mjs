import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { checkIsolation } from "./runtime-shared-checks.mjs";
import { externalProbe, importProbe } from "./runtime-ew12-browser.mjs";
import { limit } from "../workers/browser.mjs";

export const controlPath = "/ew-control.mjs";
export async function markApp(page) {
  const id = randomUUID();
  const keys = { idb: "ew-idb-" + id, cache: "ew-cache-" + id, mark: id };
  const result = await page.evaluate(async ({ keys, path }) => {
    const request = (req) => new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const opening = indexedDB.open(keys.idb, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("probe");
    const db = await request(opening);
    try {
      await request(db.transaction("probe", "readwrite").objectStore("probe").put(keys.mark, "value"));
      const stored = await request(db.transaction("probe").objectStore("probe").get("value"));
      const cache = await caches.open(keys.cache);
      await cache.put(path, new Response(keys.mark));
      const cached = await (await cache.match(path)).text();
      const controlFetch = await (await fetch(path)).text();
      const controlImport = (await import(path)).value;
      return {
        appIdb: stored === keys.mark, appCache: cached === keys.mark,
        controlFetch: controlFetch === "export const value = 37;", controlImport: controlImport === 37,
      };
    } finally { db.close(); }
  }, { keys, path: controlPath });
  assert.deepEqual(result, { appIdb: true, appCache: true, controlFetch: true, controlImport: true });
  return { keys, result };
}

export async function cleanApp(page, keys) {
  const left = await page.evaluate(async (keys) => {
    await caches.delete(keys.cache);
    await new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase(keys.idb);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error("очистка IndexedDB"));
    });
    return [(await indexedDB.databases()).some((db) => db.name === keys.idb), await caches.has(keys.cache)];
  }, keys);
  assert.deepEqual(left, [false, false]);
}

// Новые исполнители создаются тем же frame, с той же политикой и тем же разделом хранилища.
// Они не получают port, setup, Program или данных клиента.
export async function freshWorker(page, frame, url, run) {
  const ready = page.waitForEvent("worker", (worker) => worker.url() === url);
  const handle = await frame.evaluateHandle((url) => new Worker(url, { type: "module" }), url);
  const worker = await ready;
  const stopped = new Promise((done) => worker.once("close", done));
  try {
    assert.equal(await worker.evaluate(() => location.href), url);
    return await run(worker);
  } finally {
    await handle.evaluate((worker) => worker.terminate());
    await limit(stopped, 8000, "остановка контрольного Worker");
    await handle.dispose();
  }
}

export async function verifyEnvironment(page, frame, stand, app) {
  const { appOrigin, expectedGuest, journal } = stand;
  const run = (probe) => freshWorker(page, frame, expectedGuest, probe);
  const controls = () => journal.filter((item) => item.origin === appOrigin && item.path === controlPath);
  const initial = controls().length;
  assert.ok(initial >= 2 && controls().every((item) => item.status === 200));
  const sample = await run((worker) => worker.evaluate(externalProbe, {
    control: appOrigin + controlPath, keys: app.keys,
  }));
  assert.equal(sample.url, expectedGuest);
  const denied = (kind, directive) => sample[kind] === "TypeError" && sample.violations.some((row) =>
    row.directive.startsWith(directive) && row.policy === "enforce" && row.origin.startsWith(appOrigin));
  const blob = await frame.evaluate(() =>
    URL.createObjectURL(new Blob(["export const value = 23;"], { type: "text/javascript" })));
  let live;
  try { live = await run((worker) => worker.evaluate(importProbe, blob)); }
  finally { await frame.evaluate((url) => URL.revokeObjectURL(url), blob); }
  const after = await run((worker) => worker.evaluate(importProbe, blob));
  checkIsolation({ ...app.result, guestIdb: sample.guestIdb, guestCache: sample.guestCache,
    connectBlocked: denied("connect", "connect-src"), scriptBlocked: denied("script", "script-src"),
    externalRequests: controls().length - initial, live: live === 23, revoked: after === "TypeError" });
  return sample.violations;
}
