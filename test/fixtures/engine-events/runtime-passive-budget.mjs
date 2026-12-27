import assert from "node:assert/strict";
import { limit } from "../workers/browser.mjs";

// Отдельная инструментированная выдача. Модули самой программы и DTO не меняются.
// Привязка к закрытому счётчику владельца проверяется реальными показаниями.
// Если место списания переехало, отсутствие показаний провалит сравнение.
export function observeSource(source, script, observeBudget) {
  if (script) {
    source = source.replace(/\bimport\s*\(\s*([A-Za-z_$][\w$]*)\s*\)/g, (_, name) =>
      '(console.debug("ew-import", ' + name + '), import(' + name + ').then((ns) => ' +
      '(console.debug("ew-table", ns), ns)))');
  }
  if (observeBudget) {
    source = source.replace(/\bremaining\s*(?:--|-=\s*1)\s*;|--remaining\s*;/g,
      (line) => '{ console.debug("ew-before", remaining); ' + line + ' console.debug("ew-after", remaining); }');
  }
  return source;
}

// Наблюдатель в реальном DedicatedWorker. Доступен только через удержанный Playwright JSHandle.
export function instrumentGuest({ byte, source, controls }) {
  // Playwright переносит эту функцию целиком в соответствующее окружение. В EW-00
  // запускаем тот же обход на доступных объектах браузера без изменения его API.
  const service = ["fetch", "XMLHttpRequest", "postMessage", "globalThis", "window", "document",
    "location", "indexedDB", "caches", "Worker", "SharedArrayBuffer", "port", "token", "project", "drive"];
  const api = {
    ctx: ["network", "peer", "public", "charge", "key"],
    self: ["random", "randomInt", "send"],
    messages: ["getAll", "getNew", "getLast"],
    data: [],
  };
  function exposed(ctx) {
    const seen = new WeakSet();
    function inspect(object, role) {
      if (!object || typeof object !== "object") return typeof object === "function";
      if (seen.has(object)) return false;
      seen.add(object);
      if (object === globalThis || object instanceof MessagePort || object instanceof ArrayBuffer ||
          ArrayBuffer.isView(object) || (typeof SharedArrayBuffer === "function" &&
            object instanceof SharedArrayBuffer)) return true;
      if (service.some((name) => Reflect.has(object, name))) return true;
      for (let owner = object; owner !== null && owner !== Object.prototype && owner !== Array.prototype;
        owner = Object.getPrototypeOf(owner)) {
        for (const key of Reflect.ownKeys(owner)) {
          if (role === "ctx" && key !== "self" && !api.ctx.includes(key)) return true;
          const descriptor = Object.getOwnPropertyDescriptor(owner, key);
          // Не вызываем неизвестные геттеры и не обращаемся к почте из init.
          if (!Object.hasOwn(descriptor, "value")) {
            if (role === "ctx" && key === "self") {
              if (inspect(ctx.self, "self")) return true;
            } else if (role !== "self" || !["tick", "messages"].includes(key)) return true;
            continue;
          }
          const child = descriptor.value;
          if (typeof child === "function") {
            if (!api[role].includes(key) || child === globalThis.fetch || child === globalThis.postMessage) return true;
            continue;
          }
          const next = role === "ctx" && key === "self" ? "self" :
            role === "self" && key === "messages" ? "messages" : "data";
          if (inspect(child, next)) return true;
        }
      }
      return false;
    }
    try { return inspect(ctx, "ctx"); }
    catch { return true; }
  }
  if (controls) {
    const { port1, port2 } = new MessageChannel();
    try {
      const clean = () => ({ self: { n: 1 }, charge() {}, key() {}, network() {}, peer() {}, public() {} });
      const check = (change) => {
        const ctx = clean();
        change(ctx.self);
        return { n: ctx.self.n, leak: exposed(ctx) };
      };
      const probes = {
        clean: check(() => {}),
        inherited: check((device) => Object.setPrototypeOf(device, { fetch: globalThis.fetch })),
        disguised: check((device) => { device.cache = { handle: port1 }; }),
        hidden: check((device) => Object.defineProperty(device, Symbol("edge"), { value: port2 })),
      };
      if (crossOriginIsolated) {
        const buffer = new SharedArrayBuffer(4);
        probes.buffer = check((device) => { device.counter = buffer; });
        probes.view = check((device) => { device.queue = [new Int32Array(buffer)]; });
      }
      return probes;
    } finally {
      port1.close();
      port2.close();
    }
  }
  const arrivals = [];
  const posted = [];
  const creates = [];
  const imports = [];
  const revoked = [];
  const tables = [];
  const violations = [];
  const calls = [];
  let cloneFaults = 0;
  let leaks = 0;
  let changed = false;
  const debug = console.debug.bind(console);
  console.debug = (tag, value, ctx) => {
    switch (tag) {
      case "ew-import": imports.push(value); break;
      case "ew-before": {
        const row = calls.at(-1);
        if (row) row.budget ??= [value, 0, value];
        break;
      }
      case "ew-after": {
        const budget = calls.at(-1)?.budget;
        if (budget) {
          if (budget[2] - 1 !== value) throw new Error("нарушена последовательность списаний");
          budget[1]++;
          budget[2] = value;
        }
        break;
      }
      case "ew-table":
        tables.push({ exports: Object.keys(value), rows: !Array.isArray(value.events) ? null :
          value.events.map((row) => [row.entry, row.deviceId, typeof row.init, typeof row.main]) });
        break;
      case "ew-body": {
        calls.push({ name: value });
        if (exposed(ctx)) leaks++;
        break;
      }
      default: debug(tag, value);
    }
  };

  addEventListener("securitypolicyviolation", (event) => {
    violations.push([event.effectiveDirective, event.blockedURI, event.disposition]);
  });
  addEventListener("message", ({ data, ports }) => {
    arrivals.push({ data, ports: ports.length });
  }, true);
  const clone = structuredClone;
  const send = self.postMessage.bind(self);
  function monitor(fn) {
    return (...args) => {
      try { return fn(...args); }
      catch (error) {
        if (error.name === "DataCloneError") cloneFaults++;
        throw error;
      }
    };
  }
  self.structuredClone = monitor(clone);
  self.postMessage = monitor((packet, transfer) => {
    posted.push({ packet, count: (transfer?.transfer ?? transfer ?? []).length });
    return send(packet, transfer);
  });
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;
  URL.createObjectURL = (blob) => {
    const url = create(blob);
    creates.push({ url, blob });
    return url;
  };
  URL.revokeObjectURL = (url) => {
    revoked.push(url);
    return revoke(url);
  };
  if (byte) {
    const encode = TextEncoder.prototype.encode;
    TextEncoder.prototype.encode = function (input) {
      const bytes = encode.call(this, input);
      if (!changed && input === source) {
        const at = input.indexOf("self.n + 1") + "self.n + ".length;
        const i = encode.call(this, input.slice(0, at)).length;
        if (bytes[i] !== 49) throw new Error("нет байта контроля");
        bytes[i] = 50;
        changed = true;
      }
      return bytes;
    };
  }
  return async () => ({
    arrivals: arrivals.splice(0), posted: posted.splice(0), calls: calls.splice(0),
    creates: await Promise.all(creates.map(async ({ url, blob }) =>
      ({ url, bytes: [...new Uint8Array(await blob.arrayBuffer())] }))),
    imports, revoked, tables, violations, leaks, cloneFaults, changed,
    origin: location.origin, href: location.href,
    dedicated: self instanceof DedicatedWorkerGlobalScope, isolated: crossOriginIsolated,
  });
}

// CDP даёт счётчик реально вызванных функций. После каждой операции counters сбрасываются.
// Условные logpoint только на init/main. В горячих циклах нет отладочных остановок.
export async function trackNative(browser, url, source, measureLoops) {
  const cdp = await browser.newBrowserCDPSession();
  const { targetInfos } = await cdp.send("Target.getTargets");
  const matching = targetInfos.filter((target) => target.type === "worker" && target.url === url);
  assert.equal(matching.length, 1, "один активный гость");
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId: matching[0].targetId, flatten: false });
  let seq = 0;
  const pending = new Map();
  cdp.on("Target.receivedMessageFromTarget", (event) => {
    if (event.sessionId !== sessionId) return;
    const response = JSON.parse(event.message);
    const call = pending.get(response.id);
    if (!call) return;
    pending.delete(response.id);
    if (response.error) call.reject(new Error(response.error.message));
    else call.resolve(response.result);
  });
  async function send(method, params = {}) {
    const call = Promise.withResolvers();
    const id = ++seq;
    pending.set(id, call);
    await cdp.send("Target.sendMessageToTarget", { sessionId, message: JSON.stringify({ id, method, params }) });
    return limit(call.promise, 8000, method);
  }
  await send("Debugger.enable");
  await send("Profiler.enable");
  await send("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  for (const [line, text] of source.split("\n").entries()) {
    const match = text.match(/^function ((?:init|main)_\w+)\(ctx\)/);
    if (match) await send("Debugger.setBreakpointByUrl", {
      urlRegex: "^blob:", lineNumber: line + 1, columnNumber: 2,
      condition: '(console.debug("ew-body", "' + match[1] + '", ctx), false)',
    });
  }
  return {
    async counts(url, calls) {
      const { result } = await send("Profiler.takePreciseCoverage");
      const counts = {};
      for (const script of result.filter((row) => row.url.startsWith("blob:"))) {
        assert.equal(script.url, url, "исполняемый URL");
        const { scriptSource } = await send("Debugger.getScriptSource", { scriptId: script.scriptId });
        assert.equal(scriptSource, source, "точный импорт UTF-8");
        for (const fn of script.functions) {
          const name = fn.functionName;
          if (measureLoops && /^(init_|main_|spinOnce$)/.test(name) && fn.ranges[0].count) {
            const { startOffset, endOffset } = fn.ranges[0];
            const code = source.slice(startOffset, endOffset);
            for (const match of code.matchAll(/\/\* (paidLoop\w*) \*\/ continue;/g)) {
              const position = startOffset + match.index + match[0].indexOf("continue");
              const block = fn.ranges.findLast((range) =>
                range.startOffset <= position && range.endOffset > position);
              assert.ok(block && block !== fn.ranges[0], "нет счётчика блока тела цикла");
              counts[match[1]] = block.count;
            }
          }
          if (fn.ranges[0].count && /^(paid|spinOnce|init_|main_|accessReturned)/.test(name)) {
            counts[name] = (counts[name] ?? 0) + fn.ranges[0].count;
          }
        }
      }
      for (const { name } of calls) {
        assert.ok(counts[name] > 0, name + " из загруженного модуля");
        if (!--counts[name]) delete counts[name];
      }
      const { accessReturned = 0, ...paid } = counts;
      assert.ok(!Object.keys(paid).some((key) => /^(init|main)_/.test(key)), "лишние входы");
      return { paid, accessReturned };
    },
    close: () => cdp.detach(),
  };
}
