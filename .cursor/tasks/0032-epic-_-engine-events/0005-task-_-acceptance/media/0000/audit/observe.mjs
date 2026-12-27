/** Separate Node preload. No injected page code, new test cases or altered arguments. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE);
const { chromium } = require("playwright");
const dir = fileURLToPath(new URL("./", import.meta.url));
const sha = data => createHash("sha256").update(data).digest("hex");
const run = process.env.AUDIT_RUN;
assert.match(run ?? "", /^[a-z][a-z0-9-]{0,35}$/);
function save(name, data) {
  mkdirSync(resolve(dir, run), { recursive: true });
  writeFileSync(resolve(dir, run, name), data, { flag: "wx" });
}
const product = url => url.match(/^http:\/\/127\.0\.0\.[12]:\d+\/(?:factorio-ide\/)?(src\/(?:engine\/[^/?]+|application\/event-worker)\.js)$/)?.[1];

// Same browser-level CDP transport as runtime-passive-budget.trackNative.
// Keep the raw V8 counters and separately report exact loaded-source coverage.
async function profile(cdp, target) {
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId: target.targetId, flatten: false });
  let seq = 0;
  const pending = new Map();
  const scripts = new Map();
  function receive(event) {
    if (event.sessionId !== sessionId) return;
    const msg = JSON.parse(event.message);
    if (msg.method === "Debugger.scriptParsed" && product(msg.params.url)) {
      scripts.set(msg.params.scriptId, msg.params.url);
    }
    const item = pending.get(msg.id);
    if (!item) return;
    pending.delete(msg.id);
    clearTimeout(item.timer);
    if (msg.error) item.reject(new Error(JSON.stringify(msg.error)));
    else item.resolve(msg.result);
  }
  cdp.on("Target.receivedMessageFromTarget", receive);
  async function send(method, params = {}) {
    const id = ++seq;
    const item = Promise.withResolvers();
    item.timer = setTimeout(() => item.reject(new Error(method + " timeout")), 6000);
    pending.set(id, item);
    try {
      await cdp.send("Target.sendMessageToTarget", { sessionId, message: JSON.stringify({ id, method, params }) });
      return await item.promise;
    } finally {
      clearTimeout(item.timer);
      pending.delete(id);
    }
  }
  await send("Debugger.enable");
  await send("Profiler.enable");
  await send("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  return async () => {
    const { result, timestamp } = await send("Profiler.takePreciseCoverage");
    await send("Profiler.stopPreciseCoverage");
    const raw = result.filter(s => product(s.url));
    for (const script of raw) scripts.set(script.scriptId, script.url);
    const files = [];
    for (const [scriptId, url] of scripts) {
      const file = product(url);
      const { scriptSource } = await send("Debugger.getScriptSource", { scriptId });
      const local = readFileSync(file, "utf8");
      const record = { file, url, scriptId, loadedHash: sha(scriptSource), localHash: sha(local) };
      if (local !== scriptSource) record.loadedSource = scriptSource;
      const ranges = raw.find(s => s.scriptId === scriptId);
      if (ranges) {
        record.functions = ranges.functions;
        const converter = require("v8-to-istanbul")(resolve(file), 0, { source: scriptSource });
        await converter.load();
        converter.applyCoverage(ranges.functions);
        const [report] = Object.values(converter.toIstanbul());
        record.lines = Object.entries(report.statementMap).map(([i, loc]) => [loc.start.line, report.s[i]]);
        record.calls = Object.entries(report.fnMap).map(([i, fn]) => [fn.name, fn.loc.start.line, report.f[i]]);
        record.blocks = Object.entries(report.branchMap).map(([i, br]) => [br.loc, report.b[i]]);
        converter.destroy?.();
      }
      files.push(record);
    }
    assert.ok(raw.some(s => s.functions.some(f => f.ranges.some(r => r.count > 0))), target.url);
    await send("Debugger.disable");
    cdp.off("Target.receivedMessageFromTarget", receive);
    await cdp.send("Target.detachFromTarget", { sessionId });
    return { targetId: target.targetId, url: target.url, timestamp, files };
  };
}

async function measure(browser, setup, action) {
  assert.equal(setup.observed, false);
  const cdp = await browser.newBrowserCDPSession();
  try {
    const { targetInfos } = await cdp.send("Target.getTargets");
    const urls = [
      setup.appOrigin + setup.prefix + (setup.route === "direct"
        ? "/test/fixtures/engine-events/event-turns-client.mjs" : "/src/application/simulation-worker.js"),
      setup.mediatorOrigin + "/src/application/event-worker.js",
    ];
    const finish = [];
    for (const url of urls) {
      const match = targetInfos.filter(t => t.type === "worker" && t.url === url);
      assert.equal(match.length, 1, "expected one " + url + " in " + targetInfos.map(t => t.url).join(", "));
      finish.push(await profile(cdp, match[0]));
    }
    const result = await action();
    const targets = await Promise.all(finish.map(take => take()));
    return { result, targets };
  } finally {
    await cdp.detach();
  }
}

function observe(browser, page) {
  let setup;
  const journal = [];
  page.on("console", message => {
    if (message.type() !== "debug" || !setup?.testName.startsWith("EF-")) return;
    const match = /^(ef-(?:publication|expiry|event-call|guest-result|mediator-reply|wire-send|wire-receive|fence)|ev-owner-boundary) (.*)$/.exec(message.text());
    if (!match) return;
    const entry = JSON.parse(match[2]);
    // Prepare includes the module source. It precedes all measured transitions.
    if ((entry.packet ?? entry).op === "prepare") return;
    journal.push({ tag: match[1], origin: message.location().url, entry });
  });
  const evaluate = page.evaluate.bind(page);
  page.evaluate = async (fn, arg) => {
    if (arg?.testName && /^(EF-0[12]|EV-07)$/.test(arg.testName)) {
      const { testName, route, mode, variant, observed, prefix, appOrigin, mediatorOrigin, browserProfile } = arg;
      assert.equal(browserProfile, "production");
      setup = { testName, route, mode, variant, observed, prefix, appOrigin, mediatorOrigin, browserProfile,
        browser: browser.version(), node: process.version };
      return evaluate(fn, arg);
    }
    if (!setup) return evaluate(fn, arg);
    const key = [setup.testName, setup.route, setup.mode].join("-");
    if (arg?.op === "runCase" && arg.args.name === "EV-07") {
      const { result, targets } = await measure(browser, setup, () => evaluate(fn, arg));
      save(key + ".json", JSON.stringify({ setup, targets, outcome: result.outcome }) + "\n");
      return result;
    }
    if (setup.testName.startsWith("EF-") && !arg && String(fn).includes("disposePageHost")) {
      assert.ok(journal.some(row => row.tag === "ef-publication"), key);
      save(key + ".jsonl", [{ setup }, ...journal].map(row => JSON.stringify(row)).join("\n") + "\n");
    }
    const result = await evaluate(fn, arg);
    if (setup.testName.startsWith("EF-") && arg?.op && ["open", "step", "observe"].includes(arg.op)) {
      journal.push({ tag: "rpc-" + arg.op, args: arg.args, entry: result });
    }
    return result;
  };
}

// Installed after the runner's own preload. Delegate all options and initialisation unchanged.
const launch = chromium.launch.bind(chromium);
chromium.launch = async (...args) => {
  const browser = await launch(...args);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...options) => {
    const context = await newContext(...options);
    context.on("page", page => observe(browser, page));
    return context;
  };
  return browser;
};
