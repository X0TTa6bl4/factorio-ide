/** HTTP-клиент стенда в Node: журнал серверов, не fetch со страницы. */

export async function probeStandHttp(appOrigin, mediatorOrigin, prefix) {
  const catalogPrefixed = prefix + "/data/signal-catalog/2.1.24/base.json";
  const catalogBare = "/data/signal-catalog/2.1.24/base.json";
  const pagePrefixed = prefix + "/test/fixtures/workers/event-port-app.html";
  const pageBare = "/test/fixtures/workers/event-port-app.html";
  const paths = [
    { origin: mediatorOrigin, path: "/test/fixtures/workers/event-port-inert-worker.mjs", expect: 200 },
    { origin: mediatorOrigin, path: "/test/fixtures/workers/event-port-contract.mjs", expect: 200 },
    { origin: mediatorOrigin, path: catalogPrefixed, expect: 403 },
    { origin: mediatorOrigin, path: catalogBare, expect: 403 },
    { origin: appOrigin, path: catalogPrefixed, expect: 200 },
    { origin: appOrigin, path: catalogBare, expect: 200 },
    { origin: mediatorOrigin, path: pagePrefixed, expect: 403 },
    { origin: mediatorOrigin, path: pageBare, expect: 403 },
    { origin: appOrigin, path: pagePrefixed, expect: 200 },
    { origin: appOrigin, path: pageBare, expect: 200 },
  ];
  const rows = [];
  for (const item of paths) {
    const url = item.origin + item.path;
    const response = await fetch(url, { redirect: "manual" });
    const body = new Uint8Array(await response.arrayBuffer());
    if (response.status !== item.expect || Boolean(body.length) !== (item.expect === 200)) {
      throw new Error("HTTP " + url + " — " + response.status + " длина " + body.length);
    }
    rows.push({
      origin: item.origin,
      path: item.path,
      status: response.status,
      bodyLength: body.length,
      redirected: response.status >= 300 && response.status < 400,
      coop: response.headers.get("cross-origin-opener-policy"),
      coep: response.headers.get("cross-origin-embedder-policy"),
      corp: response.headers.get("cross-origin-resource-policy"),
      csp: response.headers.get("content-security-policy"),
    });
  }
  return rows;
}

export function assertWe01Http(rows, { isolated, mediatorOrigin, workerScriptCsp }) {
  const allowed = rows.find((row) =>
    row.path.includes("inert-worker") && row.origin === mediatorOrigin);
  if (allowed?.status !== 200) return { ok: false, reason: "разрешённый модуль не 200" };
  if (!allowed.csp?.includes("connect-src 'none'") || !allowed.csp?.includes("script-src 'self'")) {
    return { ok: false, reason: "CSP Worker по HTTP " + (allowed.csp ?? "нет") };
  }
  for (const row of rows) {
    if (row.origin !== mediatorOrigin) continue;
    if (row.path.includes("catalog") || row.path.includes("event-port-app")) {
      if (row.status !== 403 && row.status !== 404) {
        return { ok: false, reason: "чужой файл на посреднике " + row.path + " " + row.status };
      }
      if (row.bodyLength > 0) return { ok: false, reason: "тело при отказе " + row.path };
    }
    if (row.redirected) return { ok: false, reason: "редирект " + row.path };
  }
  if (isolated) {
    if (allowed?.coep !== "require-corp" || allowed?.coop !== "same-origin") {
      return { ok: false, reason: "COOP/COEP atomic" };
    }
    if (allowed?.corp !== "cross-origin") {
      return { ok: false, reason: "CORP посредника" };
    }
  }
  const appPage = rows.find((row) => row.path.includes("event-port-app") && row.origin !== mediatorOrigin);
  if (appPage?.csp !== "frame-src " + mediatorOrigin + "; default-src 'self'") {
    return { ok: false, reason: "CSP frame-src приложения" };
  }
  if (workerScriptCsp && allowed.csp !== workerScriptCsp) {
    return { ok: false, reason: "CSP Worker не совпал с политикой стенда" };
  }
  return { ok: true };
}

export function assertMediatorJournal(journal, { mediatorHost = "127.0.0.2" }) {
  const rows = journal.filter((row) => row.host === mediatorHost);
  const worker = rows.find((row) => row.path?.includes("inert-worker") && row.status === 200);
  if (!worker) return { ok: false, reason: "журнал посредника: нет 200 Worker" };
  if (!worker.csp?.includes("script-src 'self'")) {
    return { ok: false, reason: "журнал: нет CSP Worker" };
  }
  const deniedPaths = [
    "/data/signal-catalog/2.1.24/base.json",
    "/test/fixtures/workers/event-port-app.html",
  ];
  for (const path of deniedPaths) {
    const hit = rows.find((row) => row.path === path);
    if (!hit) return { ok: false, reason: "журнал: нет записи " + path };
    if (hit.status !== 403 && hit.status !== 404) {
      return { ok: false, reason: "журнал: " + path + " " + hit.status };
    }
    if (hit.bodyLength > 0) return { ok: false, reason: "журнал: тело " + path };
  }
  return { ok: true, workerCsp: worker.csp };
}
