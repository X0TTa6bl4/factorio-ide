/** Совместный сценарий приёмки 0009 на / и /factorio-ide/, 1440 и 390 px.

Ввод, комментарий, форматирование и отмена, запуск схемы с коллизией,
шаг, шаг назад и сброс, правка, запись и перезагрузка.
Отдельный проход: SecurityError и скачивание копии.
*/

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { fastAnalysisInitScript } from "./fast-analysis-hooks.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const PREFIXES = ["/", "/factorio-ide/"];
const WIDTHS = [1440, 390];
const MARKER = "// acceptance-0009";

const TYPED = `Selector({
  signal: Signal.Signals.signal_A,
  /* Selector.Operation.SELECT */
  operation: Selector.Operation.COUNT
})`;

const COLLISION = `Constant({
  enabled: true,
  red_output: red_1,
  signals: [
    { signal: Signal.Environment.crude_oil, constant: 2 },
    { signal: Signal.Fluids.crude_oil, constant: 7 }
  ]
})
Arithmetic({
  red_input: red_1,
  red_output: red_1,
  left_operand: { red: true, green: false, signal: Signal.Fluids.crude_oil },
  right_operand: { constant: -1 },
  operation: Arithmetic.Operation.MUL,
  return: Signal.Fluids.crude_oil
})`;

let server;
let browser;
let port;

test.before(async () => {
  server = await startServer({ host: "127.0.0.1", port: 0 });
  port = server.address().port;
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

test.after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

function url(pathname) {
  return `http://127.0.0.1:${port}${pathname}`;
}

function track(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function openEditor(pathname, width) {
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    acceptDownloads: true,
  });
  await context.addInitScript(fastAnalysisInitScript);
  const page = await context.newPage();
  const errors = track(page);
  await page.goto(url(pathname));
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
    && document.querySelector("#toolbar")?.dataset.playback === "paused"
    && document.querySelector("#tick-value")?.textContent === "—");
  return { context, page, errors };
}

async function showSignals(page, width) {
  if (width > 900) return;
  await page.locator('[data-work-view="networks"]').click();
  await page.waitForFunction(() => document.querySelector("#networks-column")?.hidden === false);
}

async function showCode(page, width) {
  if (width > 900) return;
  await page.locator('[data-work-view="code"]').click();
  await page.waitForFunction(() => document.querySelector("#scheme-view")?.hidden === false);
}

test("ввод, комментарий, запуск коллизии, шаг и черновик на обоих адресах", { timeout: 240_000 }, async () => {
  for (const pathname of PREFIXES) {
    for (const width of WIDTHS) {
      const opened = await openEditor(pathname, width);
      const { page, errors } = opened;
      const label = `${pathname} ${width}`;
      try {
        const area = page.locator("#document");
        await area.fill(TYPED);
        await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
          && document.querySelector("#play")?.disabled === false
          && !document.querySelector("[data-code='missing-field']"));
        assert.equal((await area.inputValue()).includes("/* Selector.Operation.SELECT */"), true, label);
        assert.equal((await area.inputValue()).includes("Selector.Operation.COUNT"), true, label);

        await page.locator("#format").click();
        await page.waitForFunction((before) => document.querySelector("#document")?.value !== before
          && document.querySelector("#document-state")?.textContent === "Код проверен", TYPED);
        const formatted = await area.inputValue();
        assert.equal(formatted.includes("/* Selector.Operation.SELECT */"), true, label);
        assert.equal(formatted.includes("Selector.Operation.COUNT"), true, label);
        assert.ok(formatted.indexOf("operation:") < formatted.indexOf("signal:"), label);

        await page.locator("#undo").click();
        await page.waitForFunction((before) => document.querySelector("#document")?.value === before, TYPED);

        await area.fill(COLLISION);
        await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
          && document.querySelector("#play")?.disabled === false);
        await page.locator("#play").click();
        await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
        await page.locator("#play").click();
        await page.waitForFunction(() => document.querySelector("#toolbar")?.dataset.playback === "paused");
        await showSignals(page, width);
        await page.waitForFunction(() => document.querySelector("#live-signals .fl-live-signals__row[data-type='entity'][data-channel='crude-oil']")?.dataset.value === "2"
          && document.querySelector("#live-signals .fl-live-signals__row[data-type='fluid'][data-channel='crude-oil']")?.dataset.value === "7");
        const keys = await page.locator("#live-signals .fl-live-signals__row[data-channel='crude-oil']").evaluateAll((rows) => rows.map((row) => row.dataset.signal));
        assert.equal(new Set(keys).size, 2, label);

        await page.locator("#step").click();
        await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1"
          && document.querySelector("#tick-value")?.dataset.current === "true");
        await page.waitForFunction(() => {
          const fluid = document.querySelector("#live-signals .fl-live-signals__row[data-type='fluid'][data-channel='crude-oil']");
          const entity = document.querySelector("#live-signals .fl-live-signals__row[data-type='entity'][data-channel='crude-oil']");
          const detail = fluid?.querySelector(".fl-live-signals__sources")?.textContent ?? "";
          return entity?.dataset.value === "2"
            && fluid?.dataset.value === "0"
            && detail.includes("\u22127")
            && detail.includes("+7");
        });
        await page.locator("#back").click();
        await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0"
          && document.querySelector("#live-signals .fl-live-signals__row[data-type='fluid'][data-channel='crude-oil']")?.dataset.value === "7"
          && document.querySelector("#live-signals .fl-live-signals__row[data-type='entity'][data-channel='crude-oil']")?.dataset.value === "2");
        await page.locator("#reset").click();
        await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "—");

        await showCode(page, width);
        const edited = `${COLLISION}\n${MARKER}`;
        await area.fill(edited);
        await page.waitForFunction(([key, marker]) => {
          const raw = localStorage.getItem(key);
          return Boolean(raw && raw.includes(marker));
        }, [draftStorageKey(pathname), MARKER]);
        await page.reload();
        await page.locator("#document").waitFor();
        assert.equal(await page.locator("#document").inputValue(), edited, label);
        assert.equal(errors.length, 0, `${label}\n${errors.join("\n")}`);
      } finally {
        await opened.context.close();
      }
    }
  }
});

test("недоступное хранилище оставляет ввод и отдаёт копию файла", { timeout: 180_000 }, async () => {
  for (const pathname of PREFIXES) {
    for (const width of WIDTHS) {
      const context = await browser.newContext({
        viewport: { width, height: width === 390 ? 844 : 900 },
        acceptDownloads: true,
      });
      await context.addInitScript(() => {
        const fail = () => {
          throw new DOMException("blocked", "SecurityError");
        };
        for (const name of ["localStorage", "sessionStorage"]) {
          Object.defineProperty(window, name, { configurable: true, get: fail });
        }
      });
      const page = await context.newPage();
      const errors = track(page);
      const label = `${pathname} ${width}`;
      try {
        await page.goto(url(pathname));
        await page.locator("#document").waitFor();
        await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен"
          && document.querySelector("#play")?.disabled === false);
        const note = await page.locator("[data-draft-note]").innerText();
        assert.match(note, /недоступно/, label);
        assert.doesNotMatch(note, /сохран/, label);
        const typed = `${await page.locator("#document").inputValue()}\n${MARKER}`;
        await page.locator("#document").fill(typed);
        await page.waitForFunction((marker) => document.querySelector("#document")?.value.includes(marker), MARKER);
        assert.match(await page.locator("[data-draft-note]").innerText(), /не записан/, label);
        await page.locator("[data-topbar-menu] summary").click();
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          page.getByRole("button", { name: "Сохранить" }).click(),
        ]);
        const file = JSON.parse(readFileSync(await download.path(), "utf8"));
        assert.equal(file.scheme, typed, label);
        assert.equal(file.format, "f-logic-draft", label);
        assert.match(await page.locator("[data-draft-note]").innerText(), /недоступно/, label);
        assert.equal(errors.length, 0, `${label}\n${errors.join("\n")}`);
      } finally {
        await context.close();
      }
    }
  }
});
