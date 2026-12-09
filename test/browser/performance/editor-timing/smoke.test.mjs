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
  measureView,
  openEditorTimingPage,
  raceWithAttemptTimeout,
  resolveUiMatrixPolicy,
} from "./browser-measure.mjs";
import { eventSource, lineCount, schemeCombinators } from "./fixtures.mjs";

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

test("политика штатной кнопки событий", () => {
  const wrap120 = resolveUiMatrixPolicy({ view: "events", lineCount: 120, wrap: true, reps: 7 });
  assert.equal(wrap120.formatButtonRuns, 3);
  assert.equal(wrap120.isolatedFormatButton, true);
  assert.equal(wrap120.formatButtonStatus, "measured");

  const nowrap120 = resolveUiMatrixPolicy({ view: "events", lineCount: 120, wrap: false, reps: 7 });
  assert.equal(nowrap120.formatButtonRuns, 3);
  assert.equal(nowrap120.isolatedFormatButton, true);

  const heavy = resolveUiMatrixPolicy({ view: "events", lineCount: 300, wrap: true, reps: 7 });
  assert.equal(heavy.formatButtonRuns, 0);
  assert.equal(heavy.formatButtonStatus, "skipped_matrix");
  assert.match(heavy.formatButtonSkipReason, /300\+/);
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

      const ui = await measureView({ browser, origin }, {
        view,
        original: source,
        canonical: neat,
        wrap: false,
        width: 1024,
        height: 900,
        reps: 2,
        attemptTimeoutMs: 120_000,
      });
      assert.equal(ui.formatButton.status, "measured");
      assert.equal(ui.matrix.status, "measured");
      assert.equal(ui.format.n, 2);
      assert.ok(ui.format.median[0] >= 0);
      assert.ok(ui.unchanged.median[0] >= 0);
      assert.ok(ui.paste.median[3] >= 1);
      if (view === "events") {
        assert.ok(ui.format.median[3] >= 1);
        assert.ok(ui.oneInput.n >= 1);
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("openEditorTimingPage закрывает контекст при сбое подготовки", { timeout: 180_000 }, async () => {
  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const originalNewContext = browser.newContext.bind(browser);

  function trackContext(lifecycle, { patchPage } = {}) {
    return async (opts) => {
      const context = await originalNewContext(opts);
      const id = lifecycle.length;
      lifecycle.push({ id, closeCount: 0, pageCount: 0 });
      const originalClose = context.close.bind(context);
      context.close = async () => {
        lifecycle[id].closeCount += 1;
        return originalClose();
      };
      const originalNewPage = context.newPage.bind(context);
      context.newPage = async (...pageArgs) => {
        lifecycle[id].pageCount += 1;
        const page = await originalNewPage(...pageArgs);
        if (patchPage) {
          await patchPage(page);
        }
        return page;
      };
      return context;
    };
  }

  try {
    const lifecycle = [];
    browser.newContext = trackContext(lifecycle, {
      patchPage: async (page) => {
        page.goto = async () => {
          throw new Error("заглушка goto");
        };
      },
    });

    await assert.rejects(
      openEditorTimingPage(browser, origin, { width: 800, height: 600 }),
      (error) => {
        assert.match(error.message, /goto/);
        assert.match(error.message, /800×600/);
        assert.equal(error.cause?.message, "заглушка goto");
        return true;
      },
    );
    assert.equal(lifecycle[0].closeCount, 1);
    browser.newContext = originalNewContext;

    const waitLifecycle = [];
    browser.newContext = trackContext(waitLifecycle, {
      patchPage: async (page) => {
        page.waitForFunction = async () => {
          throw new Error("редактор не готов");
        };
      },
    });

    await assert.rejects(
      openEditorTimingPage(browser, origin, { width: 390, height: 700 }),
      (error) => {
        assert.match(error.message, /ожидание редактора/);
        assert.match(error.message, /390×700/);
        return true;
      },
    );
    assert.equal(waitLifecycle[0].closeCount, 1);
    browser.newContext = originalNewContext;

    const sequenceLifecycle = [];
    let prepareAttempts = 0;
    browser.newContext = trackContext(sequenceLifecycle, {
      patchPage: async (page) => {
        prepareAttempts += 1;
        if (prepareAttempts === 1) {
          page.goto = async () => {
            throw new Error("заглушка goto");
          };
        }
      },
    });

    await assert.rejects(openEditorTimingPage(browser, origin, { width: 1024, height: 900 }));
    assert.equal(sequenceLifecycle[0].closeCount, 1);

    const recovered = await openEditorTimingPage(browser, origin, { width: 1024, height: 900 });
    browser.newContext = originalNewContext;
    assert.equal(sequenceLifecycle.length, 2);
    assert.equal(sequenceLifecycle[0].pageCount, 1);
    assert.equal(sequenceLifecycle[1].pageCount, 1);
    assert.equal(sequenceLifecycle[1].closeCount, 0);
    await recovered.context.close();
    assert.equal(sequenceLifecycle[1].closeCount, 1);

    const closeLifecycle = [];
    browser.newContext = async (opts) => {
      const context = await originalNewContext(opts);
      const id = closeLifecycle.length;
      closeLifecycle.push({ id, closeCount: 0, pageCount: 0 });
      const originalClose = context.close.bind(context);
      context.close = async () => {
        closeLifecycle[id].closeCount += 1;
        await sleep(200);
        return originalClose();
      };
      const originalNewPage = context.newPage.bind(context);
      context.newPage = async (...pageArgs) => {
        closeLifecycle[id].pageCount += 1;
        const page = await originalNewPage(...pageArgs);
        page.goto = async () => {
          throw new Error("заглушка goto");
        };
        return page;
      };
      return context;
    };

    const started = Date.now();
    await assert.rejects(
      openEditorTimingPage(browser, origin, { width: 400, height: 300 }, { attemptTimeoutMs: 40 }),
      (error) => {
        assert.match(error.message, /заглушка goto/);
        assert.match(error.message, /Сбой закрытия контекста/);
        assert.equal(error.cause?.message, "заглушка goto");
        return true;
      },
    );
    assert.ok(Date.now() - started < 150);
    assert.equal(closeLifecycle[0].closeCount, 1);
  } finally {
    browser.newContext = originalNewContext;
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("кнопка событий 120 строк с переносом и изолированный таймаут", { timeout: 300_000 }, async () => {
  const source = eventSource(20);
  assert.equal(lineCount(source), 120);
  const caret = { start: source.length >> 1, end: source.length >> 1 };
  const neat = formatEventSource(source, caret).text;
  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    for (const width of [1024, 390]) {
      const ui = await measureView({ browser, origin }, {
        view: "events",
        original: source,
        canonical: neat,
        wrap: true,
        width,
        height: width === 390 ? 700 : 900,
        reps: 2,
        attemptTimeoutMs: 120_000,
      });
      assert.equal(ui.formatButton.status, "measured", `${width}px`);
      assert.equal(ui.formatButton.completed, 3);
      assert.equal(ui.matrix.status, "measured");
      assert.ok(ui.format.n >= 1);
      assert.ok(ui.oneInput.n >= 1);
      assert.ok(ui.unchanged.n >= 1);
    }

    const lifecycle = [];
    const originalNewContext = browser.newContext.bind(browser);
    browser.newContext = async (...args) => {
      const context = await originalNewContext(...args);
      const id = lifecycle.length;
      lifecycle.push({ id, closed: false });
      const originalClose = context.close.bind(context);
      context.close = async () => {
        lifecycle[id].closed = true;
        lifecycle[id].closedAt = Date.now();
        return originalClose();
      };
      return context;
    };

    const timedOut = await measureView({ browser, origin }, {
      view: "events",
      original: source,
      canonical: neat,
      wrap: true,
      width: 1024,
      height: 900,
      reps: 1,
      formatButtonAttemptTimeoutMs: 40,
      matrixAttemptTimeoutMs: 120_000,
      measureHooks: {
        formatButtonPage: async (page) => {
          lifecycle.push({ marker: "format-page" });
          await page.addInitScript(() => {
            window.__flEditorTimingHoldFormatButton = true;
          });
        },
        matrixPage: async () => {
          lifecycle.push({ marker: "matrix-page" });
        },
      },
    });
    browser.newContext = originalNewContext;

    assert.equal(timedOut.formatButton.status, "timeout");
    assert.equal(timedOut.format, null);
    assert.equal(timedOut.matrix.status, "measured");
    assert.ok(timedOut.unchanged.n >= 1);
    assert.ok(lifecycle.some((item) => item.marker === "format-page"));
    const matrixMarkerAt = lifecycle.findIndex((item) => item.marker === "matrix-page");
    const firstCloseAt = lifecycle.findIndex((item) => item.closed === true);
    assert.ok(firstCloseAt >= 0 && matrixMarkerAt > firstCloseAt);

    const matrixTimedOut = await measureView({ browser, origin }, {
      view: "events",
      original: source,
      canonical: neat,
      wrap: true,
      width: 1024,
      height: 900,
      reps: 1,
      formatButtonAttemptTimeoutMs: 40,
      matrixAttemptTimeoutMs: 40,
      measureHooks: {
        formatButtonPage: async (page) => {
          await page.addInitScript(() => {
            window.__flEditorTimingHoldFormatButton = true;
          });
        },
        matrixPage: async (page) => {
          await page.addInitScript(() => {
            window.__flEditorTimingHoldMatrix = true;
          });
        },
      },
    });
    assert.equal(matrixTimedOut.formatButton.status, "timeout");
    assert.equal(matrixTimedOut.matrix.status, "timeout");
    assert.equal(matrixTimedOut.unchanged, null);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});