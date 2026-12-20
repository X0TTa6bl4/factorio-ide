import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { APP_TABLIST } from "./settings-screen-helpers.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const SPIN = `export class Spin extends EventCombinator {
  main() {
    const until = Date.now() + 5000;
    while (Date.now() < until) {}
    Network.red_1.set(Signal.Signals.signal_A, 7);
  }
}
`;

const LATER = `export class Later extends EventCombinator {
  main() {
    return Promise.resolve(1);
  }
}
`;

const BAD_STATE = `export class BadState extends EventCombinator {
  main() {
    this.state = undefined;
  }
}
`;

const BOOM = `export class Boom extends EventCombinator {
  main() {
    throw new Error("разрыв");
  }
}
`;

const INFINITE = `export class Spin extends EventCombinator {
  main() {
    while (true) {}
  }
}
`;

const MARK = `export class Mark extends EventCombinator {
  main() {
    Network.red_1.set(Signal.Signals.signal_A, 4);
  }
}
`;

const COUNTER = `export class Counter extends EventCombinator {
  init() {
    this.state.n = 0;
  }

  main() {
    this.state.n += 1;
    Network.red_1.set(Signal.Signals.signal_A, this.state.n);
  }
}
`;

let server;
let browser;
let port;

const READY_TIMEOUT = 120_000;

function track(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function stampEventPageDocument(page) {
  return page.evaluate(() => {
    const token = `doc-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    window.__eventPageDocumentMarker = token;
    return token;
  });
}

async function assertEventPageDocument(page, marker) {
  const current = await page.evaluate(() => window.__eventPageDocumentMarker ?? null);
  assert.equal(current, marker, "документ event-page сменился (перезагрузка или навигация)");
}

async function openEditor() {
  const page = await browser.newPage();
  const errors = track(page);
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
  await page.locator("#script-source").waitFor();
  return { page, errors };
}

async function openDetails(page, id) {
  const details = page.locator(id);
  if (await details.evaluate((node) => node.open)) return;
  await details.locator("summary").click();
}

async function setLimit(page, value) {
  await openDetails(page, "#event-settings");
  await page.locator("#timeout-ms").fill(String(value));
}

async function check(page) {
  await page.locator("#check").click();
  await page.waitForFunction(() => {
    const status = document.querySelector("#run-status")?.dataset.status;
    return status === "ready" || status === "failed" || status === "paused";
  });
}

async function waitForReady(page, timeout = READY_TIMEOUT) {
  await page.waitForFunction(() => {
    const status = document.querySelector("#run-status")?.dataset.status;
    return status === "ready"
      && document.querySelector("#step")?.disabled === false
      && document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false";
  }, null, { timeout });
}

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("страница под /factorio-ide/ гоняет наследника в Worker", { timeout: 60_000 }, async () => {
  const { page, errors } = await openEditor();
  try {
    const resources = await page.evaluate(() => performance.getEntriesByType("resource").map((entry) => entry.name));
    assert.equal(resources.some((name) => name.includes("/src/event-worker.js")), false);
    await check(page);
    assert.equal(await page.locator("#run-status").getAttribute("data-status"), "ready");
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.equal(await page.locator("#class-name").textContent(), "Arrival");
    assert.equal(await page.locator("#shell-name").textContent(), "EventCombinator");
    assert.match(await page.locator("#red-body").textContent(), /Нет сигналов/);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "1");
    assert.match(await page.locator("#red-body").textContent(), /signal-A/);
    assert.match(await page.locator("#red-body").textContent(), /1/);
    assert.match(await page.locator("#device-state").textContent(), /"arrived": true/);
    const runId = await page.locator("#run-meta").textContent();
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "0");
    assert.match(await page.locator("#device-state").textContent(), /"arrived": false/);
    assert.notEqual(await page.locator("#run-meta").textContent(), runId);
    const loaded = await page.evaluate(() => performance.getEntriesByType("resource").map((entry) => entry.name));
    assert.equal(loaded.some((name) => name.includes("/factorio-ide/src/event-worker.js")), true);
    assert.equal(loaded.some((name) => name.includes("/factorio-ide/pages/event/page.js")), true);
    assert.equal(loaded.some((name) => name.includes("/api/")), false);
    const tick = await page.locator("#tick-value").textContent();
    await page.waitForTimeout(300);
    assert.equal(await page.locator("#tick-value").textContent(), tick);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("перезагрузка сбрасывает одноразовый маркер документа event-page", async () => {
  const { page, errors } = await openEditor();
  try {
    const marker = await stampEventPageDocument(page);
    await page.reload();
    await page.locator("#script-source").waitFor();
    const after = await page.evaluate(() => window.__eventPageDocumentMarker ?? null);
    assert.notEqual(after, marker);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("перезагрузка в копии сценария повторной проверки отклоняется сверкой документа", { timeout: 60_000 }, async () => {
  const brokenContext = await browser.newContext();
  const broken = await brokenContext.newPage();
  const brokenErrors = track(broken);
  let workerLoads = 0;
  let allowWorker = false;
  try {
    await broken.route("**/event-worker.js", (route) => {
      workerLoads += 1;
      if (!allowWorker) return route.abort();
      return route.continue();
    });
    await broken.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await broken.locator("#script-source").waitFor();
    const documentMarker = await stampEventPageDocument(broken);
    await broken.locator("#script-source").fill(MARK);
    await openDetails(broken, "#event-settings");
    await broken.locator("#timeout-ms").fill("300");
    await broken.locator("#check").click();
    await broken.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "failed", null, { timeout: 30_000 });
    assert.equal(workerLoads, 1);
    assert.equal(await broken.locator("#step").isDisabled(), true);
    allowWorker = true;
    await broken.reload();
    await broken.locator("#script-source").waitFor();
    await assert.rejects(
      async () => assertEventPageDocument(broken, documentMarker),
      /документ event-page сменился/,
    );
    assert.deepEqual(brokenErrors, []);
  } finally {
    await brokenContext.close();
  }
});

test("шаг доступен только после завершения проверки", { timeout: 60_000 }, async () => {
  const { page, errors } = await openEditor();
  let releaseWorker;
  const gate = new Promise((resolve) => {
    releaseWorker = resolve;
  });
  try {
    await page.route("**/event-worker.js", async (route) => {
      await gate;
      await route.continue();
    });
    await page.locator("#check").click();
    await page.waitForFunction(() => document.querySelector("#toolbar")?.getAttribute("aria-busy") === "true");
    assert.equal(await page.locator("#step").isDisabled(), true);
    releaseWorker();
    await page.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "ready"
      && document.querySelector("#step")?.disabled === false
      && document.querySelector("#toolbar")?.getAttribute("aria-busy") === "false");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "1");
    await page.unroute("**/event-worker.js");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }

  const brokenContext = await browser.newContext();
  const broken = await brokenContext.newPage();
  const brokenErrors = track(broken);
  let workerLoads = 0;
  let allowWorker = false;
  try {
    await broken.route("**/event-worker.js", (route) => {
      workerLoads += 1;
      if (!allowWorker) return route.abort();
      return route.continue();
    });
    await broken.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await broken.locator("#script-source").waitFor();
    const documentMarker = await stampEventPageDocument(broken);
    await broken.locator("#script-source").fill(MARK);
    await openDetails(broken, "#event-settings");
    await broken.locator("#timeout-ms").fill("300");
    await broken.locator("#check").click();
    await broken.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "failed", null, { timeout: 30_000 });
    assert.equal(workerLoads, 1);
    assert.equal(await broken.locator("#step").isDisabled(), true);
    assert.equal(await broken.locator("#toolbar").getAttribute("aria-busy"), "false");
    assert.equal(await broken.locator("#check").isDisabled(), false);
    assert.notEqual((await broken.locator("#diagnostic").textContent()).trim(), "");
    allowWorker = true;
    await assertEventPageDocument(broken, documentMarker);
    await broken.locator("#check").click();
    await waitForReady(broken);
    await assertEventPageDocument(broken, documentMarker);
    assert.ok(workerLoads >= 2, `workerLoads=${workerLoads}`);
    assert.match(await broken.locator("#script-source").inputValue(), /signal_A, 4/);
    assert.equal((await broken.locator("#diagnostic").textContent()).trim(), "");
    await broken.locator("#step").click();
    await broken.waitForFunction(() => document.querySelector("#tick-value").textContent === "1");
    assert.deepEqual(brokenErrors, []);
  } finally {
    await brokenContext.close();
  }
});

test("зависание, повторный шаг, правка и сброс не публикуют частичный тик", { timeout: 60_000 }, async () => {
  const { page, errors } = await openEditor();
  try {
    await setLimit(page, 5000);
    await page.locator("#script-source").fill(SPIN);
    await check(page);
    const busy = page.evaluate(async () => {
      window.__eventPage.step().catch(() => {});
      try {
        await window.__eventPage.step();
        return "ok";
      } catch (error) {
        return error.code;
      }
    });
    await page.locator("#ui-ping").click();
    assert.equal(await page.locator("#ui-alive").textContent(), "Интерфейс: alive");
    assert.equal(await busy, "step-busy");
    await page.locator("#script-source").fill(MARK);
    await page.waitForFunction(() => (document.querySelector("#diagnostic")?.textContent ?? "").includes("изменён"));
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.doesNotMatch(await page.locator("#red-body").textContent(), /7/);
    await check(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "1");
    assert.match(await page.locator("#red-body").textContent(), /4/);
    assert.doesNotMatch(await page.locator("#red-body").textContent(), /7/);

    await setLimit(page, 5000);
    await page.locator("#script-source").fill(SPIN);
    await check(page);
    const before = await page.evaluate(() => window.__eventPage.view().runId);
    const spinning = page.evaluate(() => window.__eventPage.step().catch((error) => error.code));
    await page.locator("#reset").click();
    await page.waitForFunction(() => document.querySelector("#run-status").dataset.status === "ready");
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.doesNotMatch(await page.locator("#red-body").textContent(), /7/);
    const after = await page.evaluate(() => window.__eventPage.view().runId);
    assert.notEqual(after, before);
    await spinning;
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.doesNotMatch(await page.locator("#red-body").textContent(), /7/);
    assert.equal(await page.evaluate(() => window.__eventPage.view().runId), after);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("диагностика Promise, состояния, синтаксиса и исключения указывает блок и тик", { timeout: 60_000 }, async () => {
  const { page, errors } = await openEditor();
  try {
    await page.locator("#script-source").fill(LATER);
    await check(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => (document.querySelector("#diagnostic")?.textContent ?? "").includes("async-main"));
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.match(await page.locator("#diagnostic").textContent(), /блок /);
    assert.match(await page.locator("#diagnostic").textContent(), /тик 0/);

    await page.locator("#script-source").fill(BAD_STATE);
    await check(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => (document.querySelector("#diagnostic")?.textContent ?? "").includes("invalid-state"));
    assert.equal(await page.locator("#tick-value").textContent(), "0");

    await page.locator("#script-source").fill(BOOM);
    await check(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => (document.querySelector("#diagnostic")?.textContent ?? "").includes("разрыв"));
    assert.match(await page.locator("#diagnostic").textContent(), /script-error/);
    assert.match(await page.locator("#diagnostic").textContent(), /тик 0/);
    assert.match(await page.locator("#diagnostic").textContent(), /main/);

    await page.locator("#script-source").fill("export class Bad extends EventCombinator {\n  main(\n}\n");
    await page.locator("#check").click();
    await page.waitForFunction(() => document.querySelector("#run-status").dataset.status === "failed");
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.equal(await page.locator("#step").isDisabled(), true);
    assert.equal(await page.locator("#check").isDisabled(), false);

    await openDetails(page, "#event-settings");
    await page.locator("#state-json").fill("{");
    await page.locator("#script-source").fill(MARK);
    await page.locator("#check").click();
    await page.waitForFunction(() => (document.querySelector("#diagnostic")?.textContent ?? "").includes("invalid-state"));
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("остановка и снимок восстанавливают границу без нового init", { timeout: 120_000 }, async () => {
  const { page, errors } = await openEditor();
  try {
    await page.locator("#script-source").fill(COUNTER);
    await check(page);
    await page.locator("#step").click();
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "2");
    await openDetails(page, "#event-state");
    await page.locator("#open-snapshot").click();
    await page.locator("#remember").click();
    await page.waitForFunction(() => (document.querySelector("#snapshot-summary")?.textContent ?? "").includes("тик 2"));
    await page.keyboard.press("Escape");
    const runId = await page.evaluate(() => window.__eventPage.view().runId);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "3");
    await page.locator("#stop").click();
    await page.waitForFunction(
      () => document.querySelector("#run-status").dataset.status === "paused",
      null,
      { timeout: READY_TIMEOUT },
    );
    assert.equal(await page.locator("#tick-value").textContent(), "3");
    assert.equal(await page.evaluate(() => window.__eventPage.view().runId), runId);
    await page.locator("#open-snapshot").click();
    await page.locator("#restore").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "2");
    assert.equal(await page.evaluate(() => window.__eventPage.view().runId), runId);
    assert.match(await page.locator("#device-state").textContent(), /"n": 2/);
    await page.keyboard.press("Escape");
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "3");
    assert.match(await page.locator("#device-state").textContent(), /"n": 3/);
    await page.locator("#open-snapshot").click();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#snapshot-dialog").isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement === document.querySelector("#open-snapshot")), true);
    await page.locator('[data-work-view="code"]').focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("data-work-view")), "networks");
    assert.equal(await page.locator('[data-work-view="networks"]').evaluate((element) => getComputedStyle(element).outlineStyle), "solid");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#networks-column").isHidden(), true);
    assert.equal(await page.locator('[data-work-view="networks"]').getAttribute("aria-expanded"), "false");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#networks-column").isHidden(), false);
    assert.equal(await page.locator(APP_TABLIST).count(), 0);
    assert.notEqual(await page.locator("label[for='script-source']").textContent(), "");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("бесконечный цикл обрывается лимитом, интерфейс отвечает", { timeout: 180_000 }, async () => {
  const { page, errors } = await openEditor();
  try {
    await setLimit(page, 300);
    await page.locator("#script-source").fill(INFINITE);
    await check(page);
    await page.waitForFunction(() => document.querySelector("#run-status")?.dataset.status === "ready");
    assert.equal(await page.locator("#step").isDisabled(), false);
    const pending = page.evaluate(() => window.__eventPage.step().catch((error) => error.code));
    await page.locator("#ui-ping").click();
    assert.equal(await page.locator("#ui-alive").textContent(), "Интерфейс: alive");
    const stepCode = await pending;
    assert.ok(stepCode === "timeout" || stepCode === "worker-stopped", stepCode);
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    const status = await page.locator("#run-status").getAttribute("data-status");
    assert.ok(status === "paused" || status === "failed", status);
    assert.equal(await page.locator("#toolbar").getAttribute("aria-busy"), "false");
    assert.match(await page.locator("#diagnostic").textContent(), /timeout/);
    assert.match(await page.locator("#diagnostic").textContent(), /блок d1/);
    assert.match(await page.locator("#diagnostic").textContent(), /тик 0/);
    assert.doesNotMatch(await page.locator("#red-body").textContent(), /signal-A/);
    await page.locator("#script-source").fill(MARK);
    await check(page);
    await waitForReady(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "1");
    assert.match(await page.locator("#red-body").textContent(), /4/);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("узкие ширины не растягивают документ, обрыв Worker снимает занятость", { timeout: 60_000 }, async () => {
  const { page, errors } = await openEditor();
  try {
    await page.locator("#script-source").fill(`${MARK}\n// ${"x".repeat(400)}`);
    await check(page);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      assert.equal(overflow, false, `overflow at ${width}`);
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }

  const broken = await browser.newPage();
  const brokenErrors = [];
  broken.on("pageerror", (error) => brokenErrors.push(error.message));
  await broken.route("**/event-worker.js", (route) => route.abort());
  await broken.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
  await openDetails(broken, "#event-settings");
  await broken.locator("#timeout-ms").fill("300");
  await broken.locator("#check").click();
  await broken.waitForFunction(() => {
    const status = document.querySelector("#run-status")?.dataset.status;
    return status === "failed" || status === "paused";
  }, null, { timeout: 10_000 });
  assert.notEqual(await broken.locator("#run-status").getAttribute("data-status"), "busy");
  assert.equal(await broken.locator("#check").isDisabled(), false);
  assert.equal(await broken.locator("#toolbar").getAttribute("aria-busy"), "false");
  assert.notEqual((await broken.locator("#diagnostic").textContent()).trim(), "");
  await broken.close();
  void brokenErrors;
});

test("два блока в одном Worker не публикуют частичный тик", { timeout: 60_000 }, async () => {
  const page = await browser.newPage();
  const errors = track(page);
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/test/browser/event/partial.html`);
    await page.waitForFunction(() => {
      const text = document.querySelector("#status")?.textContent ?? "";
      return text.startsWith("tick:") || text.startsWith("no-timeout") || text.startsWith("fail");
    });
    assert.equal(
      await page.locator("#status").textContent(),
      "tick:0|signal:2|state:1|wakes:|code:timeout|alive:alive",
    );
    assert.equal(await page.locator("#alive").textContent(), "alive");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("сценарий дополняет поддержанный API у каретки", { timeout: 60_000 }, async () => {
  const { page, errors } = await openEditor();
  try {
    const area = page.locator("#script-source");
    const menu = page.locator("[data-suggest='caret']");
    await area.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("\nthis.sen");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-active='true']")?.textContent?.includes("this.send"));
    await page.keyboard.press("Enter");
    assert.match(await area.inputValue(), /this\.send\(\)$/);
    assert.equal(await area.evaluate((node) => node.selectionStart), (await area.inputValue()).length - 1);
    assert.equal((await area.inputValue()).includes("Arithmetic"), false);
    await page.keyboard.press("Control+z");
    assert.equal((await area.inputValue()).includes("this.send"), false);

    await page.keyboard.type("\n// this.set");
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);
    await page.keyboard.press("Control+Space");
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);
    await page.keyboard.type("\nArith");
    const options = await page.locator("[data-suggest='caret'] [role='option']").allTextContents();
    assert.equal(options.some((item) => item.includes("Arithmetic")), false);

    await page.keyboard.press("Control+a");
    await page.keyboard.press("Backspace");
    await page.keyboard.type("this.sen");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret']")?.matches(":popover-open"));
    await page.keyboard.press("Escape");
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);
    await page.keyboard.press("Backspace");
    await page.waitForFunction(() => document.querySelector("[data-suggest='caret'] [data-active='true']")?.textContent?.includes("this.send"));
    await area.evaluate((node) => {
      node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    });
    await page.waitForFunction(() => !document.querySelector("[data-suggest='caret']").matches(":popover-open"));
    await area.evaluate((node) => {
      node.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertCompositionText",
        data: "я",
        isComposing: true,
      }));
    });
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);
    await area.evaluate((node) => {
      node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "я" }));
    });
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("номера строк сценария прокручиваются вместе с кодом", { timeout: 60_000 }, async () => {
  const source = [
    "export class ScrollProbe extends EventCombinator {",
    "  main() {",
    ...Array.from({ length: 70 }, (_, index) => `    // row ${index + 1}${index === 20 ? ` ${"x".repeat(220)}` : ""}`),
    "  }",
    "}",
  ].join("\n");
  const { page, errors } = await openEditor();
  try {
    await page.setViewportSize({ width: 390, height: 800 });
    const area = page.locator("#script-source");
    const gutter = page.locator("#code-gutter");
    await area.fill(source);
    await page.waitForFunction(() => Number(document.querySelector("#script-source")
      ?.closest(".fl-editor")?.querySelector(".fl-editor__paint")?.dataset.builds) > 0);
    await area.evaluate((node) => {
      node.scrollTop = 0;
      node.scrollLeft = 0;
    });
    await page.waitForFunction(() => {
      const field = document.querySelector("#script-source");
      const numbers = document.querySelector("#code-gutter");
      return field && numbers
        && field.scrollTop < 1
        && Math.abs(field.scrollTop - numbers.scrollTop) < 1;
    });
    const read = () => page.evaluate(() => {
      const field = document.querySelector("#script-source");
      const numbers = document.querySelector("#code-gutter");
      const paint = document.querySelector(".fl-editor__paint");
      const topOf = (root, line) => {
        const text = root?.textContent ?? "";
        let offset = 0;
        for (let index = 1; index < line; index += 1) {
          const next = text.indexOf("\n", offset);
          if (next < 0) return null;
          offset = next + 1;
        }
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let consumed = 0;
        let node = walker.nextNode();
        while (node) {
          const end = consumed + node.textContent.length;
          if (offset >= consumed && offset < end) {
            const range = document.createRange();
            const local = offset - consumed;
            range.setStart(node, local);
            range.setEnd(node, Math.min(node.textContent.length, local + 1));
            return range.getBoundingClientRect().top;
          }
          consumed = end;
          node = walker.nextNode();
        }
        return null;
      };
      const numberTop = topOf(numbers, 6);
      const paintTop = topOf(paint, 6);
      return {
        overflow: getComputedStyle(numbers).overflowY,
        scrollTop: field.scrollTop,
        gutterTop: numbers.scrollTop,
        scrollLeft: field.scrollLeft,
        gutterLeft: numbers.scrollLeft,
        transform: paint?.style.transform ?? "",
        dy: numberTop === null || paintTop === null ? null : Math.abs(numberTop - paintTop),
        documentOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    const assertSync = (state, label) => {
      assert.equal(state.overflow, "hidden", label);
      assert.ok(Math.abs(state.scrollTop - state.gutterTop) < 1, `${label} ${state.scrollTop}/${state.gutterTop}`);
      assert.equal(state.gutterLeft, 0, label);
      assert.equal(state.transform, `translate(${-state.scrollLeft}px, ${-state.scrollTop}px)`, label);
      assert.ok(state.dy !== null && state.dy <= 2, `${label} dy ${state.dy}`);
      assert.ok(state.documentOverflow <= 1, `${label} document ${state.documentOverflow}`);
    };
    const initial = await read();
    assert.equal(initial.scrollTop, 0);
    assertSync(initial, "start");
    const box = await gutter.boundingBox();
    const point = { x: box.x + box.width / 2, y: box.y + Math.min(28, box.height / 2) };
    assert.equal(await page.evaluate((hit) => document.elementFromPoint(hit.x, hit.y)?.id, point), "code-gutter");
    await page.mouse.move(point.x, point.y);
    await page.mouse.wheel(0, 140);
    await page.waitForFunction(() => {
      const field = document.querySelector("#script-source");
      const numbers = document.querySelector("#code-gutter");
      return field.scrollTop > 1 && Math.abs(field.scrollTop - numbers.scrollTop) < 1;
    });
    assertSync(await read(), "wheel");
    await page.mouse.wheel(100, 0);
    await page.waitForFunction(() => {
      const field = document.querySelector("#script-source");
      const numbers = document.querySelector("#code-gutter");
      return field.scrollLeft > 1 && numbers.scrollLeft === 0 && Math.abs(field.scrollTop - numbers.scrollTop) < 1;
    });
    const wide = await read();
    assert.equal(wide.gutterLeft, 0);
    assertSync(wide, "x");
    await gutter.dispatchEvent("pointerdown", {
      pointerType: "touch", pointerId: 1, button: 0, clientX: point.x, clientY: point.y, bubbles: true,
    });
    await gutter.dispatchEvent("pointermove", {
      pointerType: "touch", pointerId: 1, button: 0, clientX: point.x + 50, clientY: point.y + 60, bubbles: true,
    });
    await gutter.dispatchEvent("pointerup", { pointerType: "touch", pointerId: 1, button: 0, bubbles: true });
    const touched = await read();
    assert.ok(touched.scrollTop < wide.scrollTop - 1);
    assert.ok(touched.scrollLeft < wide.scrollLeft);
    assertSync(touched, "touch");
    const areaBox = await area.boundingBox();
    await area.click({ position: { x: 20, y: 24 } });
    const beforeKey = (await read()).scrollTop;
    await page.keyboard.press("PageDown");
    await page.waitForFunction((previous) => {
      const field = document.querySelector("#script-source");
      const numbers = document.querySelector("#code-gutter");
      return field.scrollTop > previous && Math.abs(field.scrollTop - numbers.scrollTop) < 1;
    }, beforeKey);
    const keyed = await read();
    assert.ok(keyed.scrollTop > beforeKey, `key ${beforeKey}->${keyed.scrollTop} box ${areaBox?.y}`);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "script-source");
    assertSync(keyed, "key");
    const beforePaste = await area.inputValue();
    await area.evaluate((node) => {
      const extra = `\n${"// pasted\n".repeat(20)}`;
      node.setRangeText(extra, node.value.length, node.value.length, "end");
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
    });
    await page.waitForFunction(() => Number(document.querySelector("#code-gutter")?.dataset.lineCount ?? 0) >= 80);
    await page.evaluate(() => {
      const field = document.querySelector("#script-source");
      const gutter = document.querySelector("#code-gutter");
      const lineIndex = 79;
      let start = 0;
      for (let index = 0; index < lineIndex; index += 1) {
        const next = field.value.indexOf("\n", start);
        if (next < 0) break;
        start = next + 1;
      }
      field.setSelectionRange(start, start);
      field.focus();
      const lineHeight = Number.parseFloat(getComputedStyle(field).lineHeight) || 20;
      field.scrollTop = Math.max(0, lineIndex * lineHeight - field.clientHeight / 2);
      gutter.scrollTop = field.scrollTop;
      field.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    await page.waitForFunction(() => {
      const gutter = document.querySelector("#code-gutter");
      const lines = (gutter?.textContent ?? "").split("\n");
      return lines.some((line) => line.trim() === "80");
    });
    assertSync(await read(), "paste");
    await area.fill(beforePaste);
    await area.focus();
    await page.keyboard.type("Z");
    await page.keyboard.press("Control+z");
    await page.waitForFunction((text) => document.querySelector("#script-source").value === text, beforePaste);
    assertSync(await read(), "undo");
    await area.evaluate((node) => { node.scrollTop = 220; });
    await page.waitForFunction(() => {
      const field = document.querySelector("#script-source");
      const numbers = document.querySelector("#code-gutter");
      return field.scrollTop > 100 && Math.abs(field.scrollTop - numbers.scrollTop) < 1;
    });
    const programmed = await read();
    assert.ok(programmed.scrollTop > 100);
    assertSync(programmed, "program");
    const narrowGutter = box.width;
    assert.ok(narrowGutter < 40, `gutter ${narrowGutter}`);
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.evaluate(() => new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    assertSync(await read(), "resize");
    const wideGutter = (await gutter.boundingBox()).width;
    assert.ok(Math.abs(wideGutter - narrowGutter) < 1, `gutter ${narrowGutter}->${wideGutter}`);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("телефон открывает настройки, сети и причину из рабочей области", { timeout: 60_000 }, async () => {
  const { page, errors } = await openEditor();
  try {
    await page.setViewportSize({ width: 390, height: 700 });
    await page.waitForFunction(() => document.querySelector("#networks-column").hidden === true
      && document.querySelector("#code-panel").hidden === false);
    const phone = await page.evaluate(() => {
      const code = document.querySelector("#script-source").getBoundingClientRect();
      const scroller = document.scrollingElement;
      const before = scroller.scrollTop;
      scroller.scrollTop = before + 200;
      const documentScrolls = scroller.scrollTop > before + 1;
      scroller.scrollTop = before;
      return {
        codeVisible: code.height > 80 && code.top < window.innerHeight && code.bottom > 0,
        toolChildren: [...document.querySelector(".fl-screen__tools").children].map((node) => node.id),
        stray: document.querySelectorAll(".fl-pane-switch, .fl-workspace__bottom, [role='tablist']:not(.fl-settings-page__nav), #play, #back, #speed").length,
        check: document.querySelector("#check").textContent.trim(),
        stop: document.querySelector("#stop").textContent.trim(),
        step: document.querySelector("#step").getAttribute("aria-label"),
        reset: document.querySelector("#reset").getAttribute("aria-label"),
        stepText: document.querySelector("#step").textContent.trim(),
        settingsOpen: document.querySelector("#event-settings").open,
        stateOpen: document.querySelector("#event-state").open,
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        tall: document.documentElement.scrollHeight > window.innerHeight + 1,
        documentScrolls,
      };
    });
    assert.equal(phone.codeVisible, true);
    assert.deepEqual(phone.toolChildren, ["toolbar"]);
    assert.equal(phone.stray, 0);
    assert.equal(phone.check, "Проверить");
    assert.equal(phone.stop, "Остановить");
    assert.equal(phone.step, "Шаг");
    assert.equal(phone.reset, "Сброс");
    assert.equal(phone.stepText, "");
    assert.equal(phone.settingsOpen, false);
    assert.equal(phone.stateOpen, false);
    assert.equal(phone.overflow, false);
    assert.equal(phone.tall, false);
    assert.equal(phone.documentScrolls, false);

    await openDetails(page, "#event-settings");
    await page.locator("#timeout-ms").fill("2500");
    await page.locator("#state-json").fill('{"kept":1}');
    await page.locator('[data-work-view="networks"]').click();
    await page.waitForFunction(() => document.querySelector("#networks-column").hidden === false
      && document.querySelector("#code-panel").hidden === true);
    assert.equal(await page.locator("#red-body").count(), 1);
    assert.equal(await page.locator("#green-body").count(), 1);
    await page.locator("#networks-column .fl-table-wrap").first().focus();
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.waitForFunction(() => document.querySelector("#code-panel").hidden === false
      && document.querySelector("#networks-column").hidden === false);
    assert.equal(await page.locator("#timeout-ms").inputValue(), "2500");
    assert.equal(await page.locator("#state-json").inputValue(), '{"kept":1}');
    const wide = await page.evaluate(() => {
      const code = document.querySelector("#code-panel").getBoundingClientRect();
      const networks = document.querySelector("#networks-column").getBoundingClientRect();
      const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return {
        networksRight: networks.x >= code.x + code.width - 8,
        codeWider: code.width > networks.width * 1.5,
        minNetworks: networks.width + 1 >= root * 16,
        tables: document.querySelectorAll("#red-body").length,
      };
    });
    assert.equal(wide.networksRight, true);
    assert.equal(wide.codeWider, true);
    assert.equal(wide.minNetworks, true);
    assert.equal(wide.tables, 1);

    await page.setViewportSize({ width: 390, height: 700 });
    await page.waitForFunction(() => document.querySelector("#networks-column").hidden === false
      && document.querySelector("#code-panel").hidden === true);
    await page.locator('[data-work-view="code"]').click();
    await page.locator("#state-json").fill("{}");
    await page.locator("#script-source").fill(BOOM);
    await check(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => (document.querySelector("#edit-status")?.textContent ?? "").includes("разрыв"));
    assert.equal(await page.locator("#tick-value").textContent(), "0");
    assert.equal(await page.locator("#stop").isDisabled(), false);
    const summary = await page.locator("#edit-status").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.height > 8 && rect.width > 40 && style.overflow !== "hidden" && rect.right <= window.innerWidth + 1;
    });
    assert.equal(summary, true);
    await page.locator("#diagnostic-toggle").click();
    const full = await page.locator("#diagnostic").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        text: node.textContent,
        visible: node.hidden === false && rect.height > 24 && rect.top < window.innerHeight && rect.bottom > 0,
        readable: node.scrollHeight >= node.clientHeight && node.clientHeight > 24,
      };
    });
    assert.match(full.text, /script-error/);
    assert.match(full.text, /тик 0/);
    assert.equal(full.visible, true);
    assert.equal(full.readable, true);
    await page.locator("#diagnostic-toggle").focus();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#diagnostic").isHidden(), true);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "diagnostic-toggle");
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

const FORMAT_RAW = [
  "Block {",
  "before(){",
  "if(this.tick === 2){",
  "Network.green_1.set(Signal.Signals.signal_A, 1)",
  "}",
  "}",
  "after(){",
  "}",
  "gate(){",
  "const quiet = 1",
  "}",
  "}",
].join("\n");

const ARRIVAL_RAW = [
  "export class Arrival extends EventCombinator {",
  "main(){",
  "let x=1;",
  "}",
  "}",
].join("\n");

const ARRIVAL_NEAT = [
  "export class Arrival extends EventCombinator {",
  "\tmain() {",
  "\t\tlet x=1;",
  "\t}",
  "}",
].join("\n");

const ARRIVAL_REPLACED_RAW = [
  "export class Arrival extends EventCombinator {",
  "main(){",
  "let x=2;",
  "}",
  "}",
].join("\n");

const BRACE_GAP_RAW = [
  "export class Gap extends EventCombinator {",
  "main(){",
  "if (ready)",
  "{",
  "work()",
  "}",
  " else {",
  "recover()",
  "}",
  "}",
  "}",
].join("\n");

const BRACE_GAP_NEAT = [
  "export class Gap extends EventCombinator {",
  "\tmain() {",
  "\t\tif (ready) {",
  "\t\t\twork()",
  "\t\t} else {",
  "\t\t\trecover()",
  "\t\t}",
  "\t}",
  "}",
].join("\n");

const FORMAT_NEAT = [
  "Block {",
  "\tbefore() {",
  "\t\tif (this.tick === 2) {",
  "\t\t\tNetwork.green_1.set(Signal.Signals.signal_A, 1)",
  "\t\t}",
  "\t}",
  "\tafter() {",
  "\t}",
  "\tgate() {",
  "\t\tconst quiet = 1",
  "\t}",
  "}",
].join("\n");

test("пробел перед переносимой скобкой не требует второго форматирования", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(BRACE_GAP_RAW);
    const caret = await area.evaluate((node) => {
      const token = "work";
      const at = node.value.indexOf(token);
      node.focus();
      node.setSelectionRange(at, at + token.length);
      return { start: node.selectionStart, end: node.selectionEnd };
    });
    const firstFormat = await area.evaluate(() => {
      let count = 0;
      const tally = () => { count += 1; };
      const node = document.querySelector("#script-source");
      node.addEventListener("input", tally);
      document.querySelector("[data-event-format]").click();
      node.removeEventListener("input", tally);
      return count;
    });
    assert.equal(firstFormat, 1);
    assert.equal(await area.inputValue(), BRACE_GAP_NEAT);
    assert.equal(
      await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)),
      "work",
    );
    const repeatInputs = await area.evaluate(() => {
      let count = 0;
      const tally = () => { count += 1; };
      const node = document.querySelector("#script-source");
      node.addEventListener("input", tally);
      node.dispatchEvent(new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        code: "KeyL",
        key: "l",
        ctrlKey: true,
        altKey: true,
      }));
      node.removeEventListener("input", tally);
      return count;
    });
    assert.equal(repeatInputs, 0);
    assert.equal(await area.inputValue(), BRACE_GAP_NEAT);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), BRACE_GAP_RAW);
    assert.deepEqual(await area.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    })), caret);
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await area.inputValue(), BRACE_GAP_NEAT);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("redo после insertReplacementText не подменяется снимком формата", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(ARRIVAL_RAW);
    await page.locator("[data-event-format]").click();
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    const replacement = await area.evaluate((node, { raw, replaced }) => {
      const needle = "let x=1;";
      const start = node.value.indexOf(needle);
      const end = start + needle.length;
      const token = "let x=2;";
      node.focus();
      node.setSelectionRange(start, end);
      node.setRangeText(token, start, end, "end");
      const inputEvent = new InputEvent("input", {
        bubbles: true,
        inputType: "insertReplacementText",
        data: token,
      });
      node.dispatchEvent(inputEvent);
      node.value = raw;
      node.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "historyUndo",
      }));
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "historyUndo" }));
      node.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "historyRedo",
      }));
      node.value = replaced;
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "historyRedo" }));
      return new Promise((resolve) => {
        queueMicrotask(() => resolve({
          text: node.value,
          inputType: inputEvent.inputType,
        }));
      });
    }, { raw: ARRIVAL_RAW, replaced: ARRIVAL_REPLACED_RAW });
    assert.equal(replacement.inputType, "insertReplacementText");
    assert.equal(replacement.text, ARRIVAL_REPLACED_RAW);
    assert.equal(await area.inputValue(), ARRIVAL_REPLACED_RAW);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("redo после отменённого на всплытии beforeinput восстанавливает полный формат", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(ARRIVAL_RAW);
    await page.locator("[data-event-format]").click();
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    const outcome = await area.evaluate((node, { raw, neat }) => {
      let inputFromCancelled = false;
      const onInput = () => {
        inputFromCancelled = true;
      };
      node.addEventListener("input", onInput, { once: true });
      const cancelLate = (event) => {
        if (event.target !== node || event.inputType !== "insertText") return;
        event.preventDefault();
      };
      document.addEventListener("beforeinput", cancelLate, { once: true });
      const cancelled = new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertText",
        data: "x",
      });
      const prevented = !node.dispatchEvent(cancelled);
      document.removeEventListener("beforeinput", cancelLate);
      if (inputFromCancelled) {
        return { stage: "cancelled-input", prevented, text: node.value };
      }
      node.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "historyRedo",
      }));
      node.value = raw;
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "historyRedo" }));
      return new Promise((resolve) => {
        queueMicrotask(() => {
          resolve({
            stage: "redo",
            prevented,
            text: node.value,
            expected: neat,
          });
        });
      });
    }, { raw: ARRIVAL_RAW, neat: ARRIVAL_NEAT });
    assert.equal(outcome.stage, "redo");
    assert.equal(outcome.prevented, true);
    assert.equal(outcome.text, ARRIVAL_NEAT);
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

const ARRIVAL_EARLIER = [
  "export class Arrival extends EventCombinator {",
  "init() {}",
  "}",
].join("\n");

test("отменённый beforeinput historyRedo не переносит намерение на следующий input", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(ARRIVAL_RAW);
    await page.locator("[data-event-format]").click();
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    const outcome = await area.evaluate((node, { earlier, raw, neat }) => {
      let formatterPublishes = 0;
      const onInput = (event) => {
        if (event.inputType === "insertReplacementText") formatterPublishes += 1;
      };
      node.addEventListener("input", onInput, true);
      let inputFromCancelledRedo = false;
      const onRedoInput = () => {
        inputFromCancelledRedo = true;
      };
      node.addEventListener("input", onRedoInput, { once: true });
      const cancelLate = (event) => {
        if (event.target !== node || event.inputType !== "historyRedo") return;
        event.preventDefault();
      };
      document.addEventListener("beforeinput", cancelLate, { once: true });
      const cancelledRedo = new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "historyRedo",
      });
      const prevented = !node.dispatchEvent(cancelledRedo);
      document.removeEventListener("beforeinput", cancelLate);
      if (inputFromCancelledRedo) {
        node.removeEventListener("input", onInput, true);
        return { stage: "cancelled-input", prevented, formatterPublishes };
      }
      node.removeEventListener("input", onRedoInput);
      node.value = earlier;
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "historyUndo" }));
      node.value = raw;
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "historyRedo" }));
      return new Promise((resolve) => {
        queueMicrotask(() => {
          node.removeEventListener("input", onInput, true);
          resolve({
            stage: "redo-without-beforeinput",
            prevented,
            text: node.value,
            formatterPublishes,
            neat,
          });
        });
      });
    }, { earlier: ARRIVAL_EARLIER, raw: ARRIVAL_RAW, neat: ARRIVAL_NEAT });
    assert.equal(outcome.stage, "redo-without-beforeinput");
    assert.equal(outcome.prevented, true);
    assert.equal(outcome.text, ARRIVAL_RAW);
    assert.equal(outcome.formatterPublishes, 0);
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("пара beforeinput и input historyRedo восстанавливает формат с сырого", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(ARRIVAL_RAW);
    await page.locator("[data-event-format]").click();
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    const outcome = await area.evaluate((node, { raw, neat }) => {
      node.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "historyRedo",
      }));
      node.value = raw;
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "historyRedo" }));
      return new Promise((resolve) => {
        queueMicrotask(() => resolve({ text: node.value, neat }));
      });
    }, { raw: ARRIVAL_RAW, neat: ARRIVAL_NEAT });
    assert.equal(outcome.text, ARRIVAL_NEAT);
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("redo после правки из отменённого формата не подменяет ветку истории", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(ARRIVAL_RAW);
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    await page.locator("[data-event-format]").click();
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    assert.notEqual(ARRIVAL_RAW, ARRIVAL_NEAT);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
      document.execCommand("insertText", false, " // tail");
    });
    const edited = `${ARRIVAL_RAW} // tail`;
    assert.equal(await area.inputValue(), edited);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    await page.keyboard.press("Control+Shift+z");
    await area.evaluate(async () => {
      await new Promise((resolve) => queueMicrotask(resolve));
    });
    assert.equal(await area.inputValue(), edited);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("redo после формата без промежуточного ввода возвращает весь сценарий", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(ARRIVAL_RAW);
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    await page.locator("[data-event-format]").click();
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    await area.evaluate((node) => {
      node.focus();
      document.execCommand("undo");
    });
    assert.equal(await area.inputValue(), ARRIVAL_RAW);
    await area.evaluate((node) => {
      document.execCommand("redo");
    });
    assert.equal(await area.inputValue(), ARRIVAL_NEAT);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("нативная история сохраняет форматирование сценария", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(FORMAT_RAW);
    const caret = await area.evaluate((node) => {
      const at = node.value.indexOf("signal_A");
      node.focus();
      node.setSelectionRange(at, at + "signal_A".length);
      return { start: node.selectionStart, end: node.selectionEnd };
    });
    await page.locator("[data-event-format]").click();
    assert.equal(await area.inputValue(), FORMAT_NEAT);
    assert.equal(
      await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)),
      "signal_A",
    );
    await area.evaluate((node) => {
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
      document.execCommand("insertText", false, "\n// tail");
    });
    const withTail = `${FORMAT_NEAT}\n// tail`;
    assert.equal(await area.inputValue(), withTail);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), FORMAT_NEAT);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), FORMAT_RAW);
    assert.deepEqual(await area.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    })), caret);
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await area.inputValue(), FORMAT_NEAT);
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await area.inputValue(), withTail);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("переключатели стенда — квадратные значки редактора", { timeout: 60_000 }, async () => {
  const { page, errors } = await openEditor();
  try {
    for (const [width, size] of [[1440, 36], [390, 26]]) {
      await page.setViewportSize({ width, height: 800 });
      const closed = width === 1440 ? "networks" : "code";
      await page.locator("[data-work-view='networks']").click();
      await page.mouse.move(2, 2);
      await page.waitForFunction((which) => getComputedStyle(document.querySelector(`[data-work-view='${which}']`)).backgroundColor === "rgba(0, 0, 0, 0)", closed);
      const metrics = await page.evaluate((which) => {
        const button = document.querySelector(`[data-work-view='${which}']`);
        const open = document.querySelector("[data-work-view][aria-expanded='true']");
        const group = button.parentElement;
        const buttonStyle = getComputedStyle(button);
        const openStyle = getComputedStyle(open);
        const rect = button.getBoundingClientRect();
        const boxes = [...group.querySelectorAll("[data-work-view]")]
          .map((node) => node.getBoundingClientRect())
          .sort((left, right) => left.left - right.left);
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          padding: buttonStyle.padding,
          gap: Math.round(boxes[1].left - boxes[0].right),
          closedColor: buttonStyle.color,
          closedBackground: buttonStyle.backgroundColor,
          openColor: openStyle.color,
          openBackground: openStyle.backgroundColor,
          label: button.getAttribute("aria-label"),
          svg: button.querySelector("svg")?.getAttribute("aria-hidden") ?? "",
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          inside: boxes[0].left >= -1 && boxes.at(-1).right <= window.innerWidth + 1,
        };
      }, closed);
      assert.equal(metrics.width, size, String(width));
      assert.equal(metrics.height, size, String(width));
      assert.equal(metrics.padding, "4px", String(width));
      assert.equal(metrics.gap, 4, String(width));
      assert.equal(metrics.closedColor, "rgb(168, 177, 159)", String(width));
      assert.equal(metrics.closedBackground, "rgba(0, 0, 0, 0)", String(width));
      assert.equal(metrics.openColor, "rgb(231, 182, 108)", String(width));
      assert.equal(metrics.openBackground, "rgb(41, 46, 40)", String(width));
      assert.equal(metrics.svg, "true", String(width));
      assert.equal(metrics.overflow, false, String(width));
      assert.equal(metrics.inside, true, String(width));
      await page.locator(`[data-work-view='${closed}']`).hover();
      await page.waitForFunction((which) => getComputedStyle(document.querySelector(`[data-work-view='${which}']`)).backgroundColor === "rgb(50, 56, 47)", closed);
      const hover = await page.locator(`[data-work-view='${closed}']`).evaluate((node) => getComputedStyle(node).backgroundColor);
      assert.equal(hover, "rgb(50, 56, 47)", String(width));
      await page.mouse.move(2, 2);
      await page.waitForFunction((which) => getComputedStyle(document.querySelector(`[data-work-view='${which}']`)).backgroundColor === "rgba(0, 0, 0, 0)", closed);
      const after = await page.locator(`[data-work-view='${closed}']`).evaluate((node) => ({
        color: getComputedStyle(node).color,
        background: getComputedStyle(node).backgroundColor,
      }));
      assert.equal(after.color, "rgb(168, 177, 159)", String(width));
      assert.equal(after.background, "rgba(0, 0, 0, 0)", String(width));
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

const MATRIX_F01_RAW = [
  "export class Review extends EventCombinator {",
  "\tmain() {",
  "\t\tif (this.nextTick === 1) {",
  "\t\t\tNetwork.red_1.set(Signal.Signals.signal_A, 1); } else {",
  "\t\t\tNetwork.red_1.set(Signal.Signals.signal_A, 0);",
  "\t\t}",
  "\t}",
  "}",
].join("\n");

const MATRIX_F01_NEAT = [
  "export class Review extends EventCombinator {",
  "\tmain() {",
  "\t\tif (this.nextTick === 1) {",
  "\t\t\tNetwork.red_1.set(Signal.Signals.signal_A, 1);",
  "\t\t} else {",
  "\t\t\tNetwork.red_1.set(Signal.Signals.signal_A, 0);",
  "\t\t}",
  "\t}",
  "}",
].join("\n");

const MATRIX_E01 = [
  "export class Review extends EventCombinator {",
  "\tmain() {",
  "\t\tNetwork.red_1.set(Signal.Signals.signal_A, 1) Network.red_1.set(Signal.Signals.signal_A, 2)",
  "\t}",
  "}",
].join("\n");

test("матрица U01: F01 формат, хоткей и undo/redo на странице событий", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(MATRIX_F01_RAW);
    const caret = await area.evaluate((node) => {
      const token = "Signal.Signals.signal_A";
      const at = node.value.indexOf(token);
      node.focus();
      node.setSelectionRange(at, at + token.length);
      return { start: node.selectionStart, end: node.selectionEnd };
    });
    await page.locator("[data-event-format]").click();
    assert.equal(await area.inputValue(), MATRIX_F01_NEAT);
    assert.equal(
      await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)),
      "Signal.Signals.signal_A",
    );
    const repeatInputs = await area.evaluate(() => {
      let count = 0;
      const tally = () => { count += 1; };
      const node = document.querySelector("#script-source");
      node.addEventListener("input", tally);
      node.dispatchEvent(new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        code: "KeyL",
        key: "l",
        ctrlKey: true,
        altKey: true,
      }));
      node.removeEventListener("input", tally);
      return count;
    });
    assert.equal(repeatInputs, 0);
    await page.keyboard.press("Control+z");
    assert.equal(await area.inputValue(), MATRIX_F01_RAW);
    assert.deepEqual(await area.evaluate((node) => ({
      start: node.selectionStart,
      end: node.selectionEnd,
    })), caret);
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await area.inputValue(), MATRIX_F01_NEAT);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

const MATRIX_S01_CLASS = [
  "export class Review extends EventCombinator {",
  "\tmain() {",
  "\t\tlet n = 0;",
  "\t\tif (this.nextTick === 1) { n = 1; }",
  "\t\tif (n === 2) {}",
  "\t\tthis.state.total = n;",
  "\t}",
  "}",
].join("\n");

async function assertSignalA(page, value) {
  await page.waitForFunction((expected) => {
    if (document.querySelector("#tick-value")?.textContent !== "1") return false;
    const rows = document.querySelectorAll('#red-body tr[data-channel="signal-A"][data-type="virtual"]');
    if (rows.length !== 1) return false;
    return rows[0].querySelector("td")?.textContent === String(expected);
  }, value);
}

test("матрица U03: шаг F01 до и после форматирования на странице событий", { timeout: 120_000 }, async () => {
  async function runOnce(page, { formatFirst }) {
    const area = page.locator("#script-source");
    await area.fill(MATRIX_F01_RAW);
    if (formatFirst) {
      await page.locator("[data-event-format]").click();
      assert.equal(await area.inputValue(), MATRIX_F01_NEAT);
    }
    await check(page);
    await waitForReady(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "1");
    await assertSignalA(page, 1);
    assert.equal((await page.locator("#diagnostic").textContent()).trim(), "");
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = track(page);
    try {
      await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
      await page.locator("#script-source").waitFor();
      await runOnce(page, { formatFirst: false });
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = track(page);
    try {
      await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
      await page.locator("#script-source").waitFor();
      await runOnce(page, { formatFirst: true });
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("матрица U04: форматирование S01 не сбрасывает активный прогон", { timeout: 120_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(MATRIX_S01_CLASS);
    await check(page);
    await waitForReady(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value").textContent === "1"
      && document.querySelector("#run-status")?.dataset.status === "ready");
    const before = await page.evaluate(() => ({
      text: document.querySelector("#script-source")?.value ?? "",
      tick: document.querySelector("#tick-value")?.textContent ?? "",
      status: document.querySelector("#run-status")?.dataset.status ?? "",
      runMeta: document.querySelector("#run-meta")?.textContent ?? "",
      state: document.querySelector("#device-state")?.textContent ?? "",
      red: document.querySelector("#red-body")?.textContent ?? "",
    }));
    const formatInputs = await area.evaluate(() => {
      let count = 0;
      const tally = () => { count += 1; };
      const node = document.querySelector("#script-source");
      node.addEventListener("input", tally);
      document.querySelector("[data-event-format]").click();
      node.removeEventListener("input", tally);
      return count;
    });
    assert.equal(formatInputs, 0);
    const after = await page.evaluate(() => ({
      text: document.querySelector("#script-source")?.value ?? "",
      tick: document.querySelector("#tick-value")?.textContent ?? "",
      status: document.querySelector("#run-status")?.dataset.status ?? "",
      runMeta: document.querySelector("#run-meta")?.textContent ?? "",
      state: document.querySelector("#device-state")?.textContent ?? "",
      red: document.querySelector("#red-body")?.textContent ?? "",
    }));
    assert.equal(after.text, before.text);
    assert.equal(after.tick, before.tick);
    assert.equal(after.status, before.status);
    assert.equal(after.runMeta, before.runMeta);
    assert.equal(after.state, before.state);
    assert.equal(after.red, before.red);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("матрица U05: E01 сохраняет ошибку при форматировании", { timeout: 60_000 }, async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = track(page);
  const area = page.locator("#script-source");
  try {
    await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/event/`);
    await area.waitFor();
    await area.fill(MATRIX_E01);
    await page.locator("[data-event-check]").click();
    await page.locator("[data-event-diagnostic-toggle]").click();
    await page.waitForFunction(() => document.querySelector("[data-event-diagnostic]")?.textContent?.length > 0);
    await page.locator("[data-event-format]").click();
    await page.waitForFunction(() => document.querySelector("[data-event-diagnostic]")?.textContent?.length > 0);
    assert.equal(await area.inputValue(), MATRIX_E01);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
