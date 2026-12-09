/** Контрольный прогон стенда editor-timing. */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../../../dev/server.mjs";
import { checkConfiguration } from "../../../../src/config-check.js";
import { formatConfiguration } from "../../../../src/config-format.js";
import { formatEventSource } from "../../../../src/event-editing.js";
import {
  installTimingHelpers,
  measureView,
  raceWithAttemptTimeout,
  waitForConfigureEditor,
} from "./browser-measure.mjs";
import { eventSource, lineCount, schemeCombinators } from "./fixtures.mjs";
import { ISOLATED_STORAGE_INIT } from "./storage-init.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

function digest(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 12);
}

async function withTimeoutSpies(run) {
  const audit = [];
  const origSet = globalThis.setTimeout;
  const origClear = globalThis.clearTimeout;
  globalThis.setTimeout = (...args) => {
    const id = origSet(...args);
    audit.push(["set", id]);
    return id;
  };
  globalThis.clearTimeout = (id) => {
    audit.push(["clear", id]);
    return origClear(id);
  };
  try {
    return await run(audit);
  } finally {
    globalThis.setTimeout = origSet;
    globalThis.clearTimeout = origClear;
  }
}

test("raceWithAttemptTimeout снимает таймер после успеха и ошибки", async () => {
  await withTimeoutSpies(async (audit) => {
    assert.equal(await raceWithAttemptTimeout("успех", 900_000, async () => "готово"), "готово");
    assert.ok(audit.some((row) => row[0] === "clear"));
    const setCount = audit.filter((row) => row[0] === "set").length;
    const clearCount = audit.filter((row) => row[0] === "clear").length;
    assert.equal(setCount, clearCount);
  });

  await withTimeoutSpies(async (audit) => {
    await assert.rejects(
      raceWithAttemptTimeout("ошибка", 900_000, async () => {
        throw new Error("ранний сбой");
      }),
      /ранний сбой/,
    );
    assert.ok(audit.some((row) => row[0] === "clear"));
  });
});

test("raceWithAttemptTimeout сохраняет причину таймаута", async () => {
  const started = Date.now();
  await assert.rejects(
    raceWithAttemptTimeout("матрица UI", 40, async () => {
      await sleep(200);
      return "не успеет";
    }),
    /Таймаут 40 мс: матрица UI/,
  );
  assert.ok(Date.now() - started < 150);
});

test("генераторы детерминированы и форматирование меняет текст", () => {
  const scheme = schemeCombinators(10);
  const events = eventSource(2);
  assert.equal(lineCount(scheme), 60);
  assert.equal(lineCount(events), 12);
  assert.equal(digest(scheme), digest(schemeCombinators(10)));
  assert.equal(digest(events), digest(eventSource(2)));

  const caret = { start: 0, end: 0 };
  const checked = checkConfiguration(scheme);
  assert.equal(checked.diagnostics.length, 0);
  const formattedScheme = formatConfiguration(scheme, caret, checked);
  assert.notEqual(formattedScheme.text, scheme);
  const formattedEvents = formatEventSource(events, caret);
  assert.notEqual(formattedEvents.text, events);
  assert.equal(formatConfiguration(formattedScheme.text, caret, checkConfiguration(formattedScheme.text)).changed, false);
});

test("короткий UI-прогон схемы и событий", { timeout: 180_000 }, async () => {
  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    for (const [view, source] of [
      ["code", schemeCombinators(10)],
      ["events", eventSource(2)],
    ]) {
      const caret = { start: source.length >> 1, end: source.length >> 1 };
      const neat = view === "code"
        ? formatConfiguration(source, caret, checkConfiguration(source)).text
        : formatEventSource(source, caret).text;

      const context = await browser.newContext({ viewport: { width: 1024, height: 900 } });
      await context.addInitScript(ISOLATED_STORAGE_INIT);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${origin}/factorio-ide/pages/configure/`);
      await waitForConfigureEditor(page);
      await installTimingHelpers(page, origin);
      const ui = await measureView(page, {
        view,
        original: source,
        canonical: neat,
        wrap: false,
        width: 1024,
        height: 900,
        reps: 2,
        attemptTimeoutMs: 120_000,
      });
      assert.equal(ui.format.n, 2);
      assert.ok(ui.format.median[0] >= 0);
      assert.ok(ui.unchanged.median[0] >= 0);
      assert.ok(ui.paste.median[3] >= 1);
      if (view === "events") {
        assert.ok(ui.format.median[3] >= 1);
        assert.ok(ui.oneInput.n >= 1);
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});