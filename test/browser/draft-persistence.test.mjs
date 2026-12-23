/** Постоянный черновик: localStorage, перенос, файл, вкладки и размещения. */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import { draftStorageKey, migrationStorageKey } from "../../src/draft-store.js";
import { layoutStorageKey } from "../../pages/configure/panel-state.js";
import { pristineScenario } from "../../pages/event/defaults.js";
import { APP_DIALOG_OPEN, cancelAppDialog, confirmAppDialog, followEditorLink } from "./app-dialog-helpers.mjs";
import { fastAnalysisInitScript } from "./fast-analysis-hooks.mjs";
import { draftRecoveryStorageKey } from "../fixtures/analysis-draft/draft-storage-key.mjs";
import { armDraftClock } from "../fixtures/analysis-draft/observe.mjs";
import { installDraftObserve } from "../fixtures/analysis-draft/harness.mjs";
import { installWorkerMessageProbe } from "../fixtures/analysis-worker/harness.mjs";
import { installWorkerTransportGate } from "../fixtures/analysis-worker/transport-gate.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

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

async function openEditor(context, pathname = "/") {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url(pathname));
  await page.locator("#document").waitFor();
  return { page, errors };
}

async function stored(page, pathname, slot = "workbench") {
  return page.evaluate((key) => localStorage.getItem(key), draftStorageKey(pathname, slot));
}

test("текст схемы и сценарий живут после reload, закрытия вкладки и нового профиля", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const first = await openEditor(context, "/");
    await first.page.locator("#document").fill("");
    await first.page.waitForFunction((key) => localStorage.getItem(key)?.includes('"scheme":""'), draftStorageKey("/"));
    await first.page.reload();
    await first.page.locator("#document").waitFor();
    assert.equal(await first.page.locator("#document").inputValue(), "");

    const invalid = "Arithmetic({\n";
    await first.page.locator("#document").fill(invalid);
    await first.page.locator("[data-work-view='events']").click();
    await first.page.locator("#event-settings").evaluate((node) => {
      node.open = true;
    });
    await first.page.locator("#event-source").fill("export class Kept {\n  main() { globalThis.__draftRan = true; }\n}\n");
    await first.page.locator("#event-state-json").fill('{"kept":true}');
    await first.page.waitForFunction((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      const body = JSON.parse(raw);
      return body.scheme === "Arithmetic({\n"
        && body.scenario.source.includes("class Kept")
        && body.scenario.everyTick === true
        && body.scenario.inputChanged === false
        && body.scenario.stateText === '{"kept":true}'
        && body.scenario.timeoutMs === "1000";
    }, draftStorageKey("/"));
    await first.page.close();

    const second = await openEditor(context, "/pages/configure/");
    assert.equal(await second.page.locator("#document").inputValue(), invalid);
    await second.page.locator("[data-work-view='events']").click();
    assert.match(await second.page.locator("#event-source").inputValue(), /class Kept/);
    assert.equal(await second.page.locator("#event-state-json").inputValue(), '{"kept":true}');
    assert.equal(await second.page.locator("#tick-value").textContent(), "—");
    assert.equal(await second.page.evaluate(() => globalThis.__draftRan), undefined);
    assert.equal(second.errors.length, 0, second.errors.join("\n"));
  } finally {
    await context.close();
  }

  const dir = mkdtempSync(path.join(tmpdir(), "f-logic-draft-"));
  try {
    const options = {
      viewport: { width: 1100, height: 800 },
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    };
    const first = await chromium.launchPersistentContext(dir, options);
    const page = first.pages()[0] ?? await first.newPage();
    await page.goto(url("/"));
    await page.locator("#document").fill("пустой-хвост");
    await page.waitForFunction((key) => localStorage.getItem(key)?.includes("пустой-хвост"), draftStorageKey("/"));
    await first.close();
    const second = await chromium.launchPersistentContext(dir, options);
    const again = second.pages()[0] ?? await second.newPage();
    await again.goto(url("/"));
    await again.locator("#document").waitFor();
    assert.equal(await again.locator("#document").inputValue(), "пустой-хвост");
    await second.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("перенос sessionStorage однократный, битая запись не затирается", { timeout: 120_000 }, async () => {
  const migrated = await browser.newContext();
  try {
    await migrated.addInitScript((legacyKey) => {
      sessionStorage.setItem(legacyKey, "legacy-scheme");
    }, "f-logic.editor-draft.v1");
    const page = await migrated.newPage();
    await page.goto(url("/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), "legacy-scheme");
    assert.match(await stored(page, "/"), /legacy-scheme/);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), migrationStorageKey("/")), "1");
    await page.evaluate(() => sessionStorage.setItem("f-logic.editor-draft.v1", "older-session"));
    await page.reload();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), "legacy-scheme");
    assert.doesNotMatch(await stored(page, "/"), /older-session/);
  } finally {
    await migrated.close();
  }

  const broken = await browser.newContext();
  try {
    await broken.addInitScript((key) => {
      localStorage.setItem(key, "{");
    }, draftStorageKey("/"));
    const page = await broken.newPage();
    await page.goto(url("/pages/configure/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
    assert.match(await page.locator("[data-draft-note]").textContent(), /повреждена/);
    await page.locator("#document").fill("kept-in-memory");
    await page.waitForTimeout(700);
    assert.equal(await stored(page, "/pages/configure/"), "{");
    assert.equal(await page.locator("#document").inputValue(), "kept-in-memory");
  } finally {
    await broken.close();
  }

  const future = await browser.newContext();
  try {
    const unknown = JSON.stringify({
      version: 9,
      revision: 1,
      scheme: "secret-scheme",
      scenario: pristineScenario(),
    });
    await future.addInitScript((payload) => {
      localStorage.setItem(payload.key, payload.raw);
    }, { key: draftStorageKey("/pages/configure/"), raw: unknown });
    const page = await future.newPage();
    await page.goto(url("/pages/configure/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
    assert.doesNotMatch(await page.locator("#document").inputValue(), /secret-scheme/);
    assert.match(await page.locator("[data-draft-note]").textContent(), /неизвестной версии/);
    assert.equal(await stored(page, "/pages/configure/"), unknown);
    await page.locator("#document").fill("still-local");
    await page.waitForTimeout(700);
    assert.equal(await stored(page, "/pages/configure/"), unknown);
  } finally {
    await future.close();
  }
});

test("сохранённый стенд событий не спрашивает подтверждение ухода", { timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const customSource = "export class SavedStand {\n  main() { }\n}\n";
    await page.goto(url("/pages/event/"));
    await page.locator("#script-source").waitFor();
    await page.locator("#script-source").fill(customSource);
    await page.waitForFunction(
      (key) => localStorage.getItem(key)?.includes("SavedStand"),
      draftStorageKey("/pages/event/", "event-stand"),
    );
    await page.locator("[data-topbar-menu] summary").click();
    const docsLink = page.getByRole("link", { name: "Документация" });
    const docsUrl = await docsLink.evaluate((node) => new URL(node.getAttribute("href"), location.href).href);
    await docsLink.click({ noWaitAfter: true });
    assert.equal(await page.locator(APP_DIALOG_OPEN).count(), 0);
    await page.waitForURL(docsUrl);
    await page.waitForSelector("h1");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("уход до задержки, очистка и вторичная страница не воскрешают черновик", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await installDraftObserve(context);
  await installWorkerMessageProbe(context);
  await installWorkerTransportGate(context);
  try {
    const { page, errors } = await openEditor(context, "/");
    await page.locator("#document").fill(CONFIGURATION_EXAMPLE);
    await page.waitForFunction(
      ({ key, marker }) => localStorage.getItem(key)?.includes(marker),
      { key: draftStorageKey("/"), marker: "signal_clock" },
      { timeout: 45_000 },
    );
    const baselineFull = await stored(page, "/");
    assert.ok(baselineFull, "есть исходный полный черновик перед ранним уходом");
    await armDraftClock(page);
    await page.evaluate(() => {
      globalThis.__flWorkerTransportGate?.setHoldDraftPackaging?.(true);
      const original = window.setTimeout.bind(window);
      window.setTimeout = (fn, delay, ...args) => original(fn, Math.max(Number(delay) || 0, 8000), ...args);
    });
    await page.locator("#document").fill("left-early");
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("link", { name: "Документация" }).click();
    await page.waitForSelector("#start, h1");
    const fullSlot = await page.evaluate((key) => localStorage.getItem(key), draftStorageKey("/"));
    const recoverySlot = await page.evaluate((key) => localStorage.getItem(key), draftRecoveryStorageKey("/"));
    assert.equal(fullSlot, baselineFull, "ранний уход: полный слот не перезаписан");
    assert.doesNotMatch(String(fullSlot ?? ""), /left-early/u);
    assert.match(String(recoverySlot ?? ""), /left-early/u, "ранний уход: :recovery с текстом");
    await page.goBack();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), "left-early");

    await page.locator("#document").fill("stay-on-cancel");
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await cancelAppDialog(page);
    assert.equal(await page.locator("#document").inputValue(), "stay-on-cancel");

    await page.locator("#document").fill("ghost-text");
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await confirmAppDialog(page);
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("signal_clock"));
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide"));
    });
    await page.waitForTimeout(700);
    assert.doesNotMatch(await stored(page, "/"), /ghost-text/);
    await page.reload();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
    assert.doesNotMatch(await page.locator("#document").inputValue(), /ghost-text/);

    await page.evaluate((payload) => {
      localStorage.setItem("f-logic.projects.v1", payload.named);
      localStorage.setItem(payload.key, payload.custom);
      sessionStorage.setItem("f-logic.editor-draft.v1", "legacy-ghost");
    }, {
      named: "{\"kept\":1}",
      key: draftStorageKey("/"),
      custom: JSON.stringify({
        version: 1,
        revision: 3,
        scheme: "custom-draft-text",
        scenario: pristineScenario(),
      }),
    });
    await page.goto(url("/pages/event/"));
    await page.locator("#script-source").fill("stand-survives");
    await page.waitForFunction((key) => localStorage.getItem(key)?.includes("stand-survives"), draftStorageKey("/pages/event/", "event-stand"));
    await page.locator("[data-topbar-menu] summary").click();
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await confirmAppDialog(page);
    await page.waitForFunction(() => sessionStorage.getItem("f-logic.editor-draft.v1") === null);
    assert.equal(await page.locator("#script-source").inputValue(), "stand-survives");
    assert.equal(await page.evaluate(() => localStorage.getItem("f-logic.projects.v1")), "{\"kept\":1}");
    assert.equal(await page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), null);
    assert.match(await stored(page, "/pages/event/"), /signal_clock/);
    assert.match(await stored(page, "/pages/event/", "event-stand"), /stand-survives/);
    await page.reload();
    await page.locator("#script-source").waitFor();
    assert.equal(await page.locator("#script-source").inputValue(), "stand-survives");
    assert.equal(await page.locator("#run-status").getAttribute("data-status"), "idle");

    const editor = await openEditor(context, "/");
    assert.equal(await editor.page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
    assert.doesNotMatch(await editor.page.locator("#document").inputValue(), /custom-draft-text/);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("файл копии возвращает тексты и не запускает код", { timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  try {
    const { page, errors } = await openEditor(context, "/pages/configure/");
    const scheme = "// red_copy\n";
    const source = "export class Backup {\n  main() { globalThis.__draftRan = true; }\n}\n";
    await page.locator("#document").fill(scheme);
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-settings").evaluate((node) => {
      node.open = true;
    });
    await page.locator("#event-source").fill(source);
    await page.waitForFunction((key) => localStorage.getItem(key)?.includes("red_copy"), draftStorageKey("/pages/configure/"));
    await page.locator("#event-settings").evaluate((node) => node.close());
    await page.locator("[data-topbar-menu] summary").click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Сохранить" }).click(),
    ]);
    assert.equal(download.suggestedFilename(), "f-logic-draft.json");
    const file = JSON.parse(readFileSync(await download.path(), "utf8"));
    assert.equal(file.format, "f-logic-draft");
    assert.notEqual(file.format, "f-logic-project");
    assert.equal(file.scheme, scheme);
    assert.equal(file.scenario.source, source);
    assert.equal(file.scenario.timeoutMs, "1000");
    assert.equal(file.tick, undefined);

    await page.locator("[data-work-view='code']").click();
    await page.locator("#document").fill("changed-after-download");
    await page.locator("[data-work-view='events']").click();
    await page.locator("#event-source").fill("changed-scenario");
    const rejectImport = page.locator("[data-draft-file]").setInputFiles({
      name: "f-logic-draft.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(file)),
    });
    await rejectImport;
    await cancelAppDialog(page);
    assert.equal(await page.locator("#event-source").inputValue(), "changed-scenario");
    await page.locator("[data-work-view='code']").click();
    assert.equal(await page.locator("#document").inputValue(), "changed-after-download");

    const acceptImport = page.locator("[data-draft-file]").setInputFiles({
      name: "f-logic-draft.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(file)),
    });
    await acceptImport;
    await confirmAppDialog(page);
    await page.waitForFunction(() => document.querySelector("#document")?.value.includes("red_copy"));
    assert.equal(await page.locator("#document").inputValue(), scheme);
    await page.locator("[data-work-view='events']").click();
    assert.equal(await page.locator("#event-source").inputValue(), source);
    assert.equal(await page.locator("#tick-value").textContent(), "—");
    assert.equal(await page.evaluate(() => globalThis.__draftRan), undefined);

    await page.locator("[data-work-view='code']").click();
    let nativeDialog = false;
    page.on("dialog", () => {
      nativeDialog = true;
    });
    await page.locator("[data-draft-file]").setInputFiles({
      name: "scheme.f-logic.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ format: "f-logic-project", version: 1, name: "Схема" })),
    });
    await page.locator("[data-draft-note]").waitFor();
    assert.match(await page.locator("[data-draft-note]").textContent(), /не резервная копия/);
    assert.equal(nativeDialog, false);
    assert.equal(await page.locator("#document").inputValue(), scheme);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("две вкладки и два размещения не теряют текст молча", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, acceptDownloads: true });
  try {
    const first = await openEditor(context, "/");
    const second = await openEditor(context, "/pages/configure/");
    await second.page.evaluate(() => {
      const original = window.setTimeout.bind(window);
      window.setTimeout = (fn, delay, ...args) => original(fn, Math.max(Number(delay) || 0, 8000), ...args);
    });
    await second.page.locator("#document").fill("from-b");
    await first.page.locator("#document").fill("from-a");
    await first.page.waitForFunction((key) => localStorage.getItem(key)?.includes("from-a"), draftStorageKey("/"));
    await second.page.locator("#draft-conflict").waitFor({ state: "visible" });
    assert.equal(await second.page.locator("#document").inputValue(), "from-b");
    await second.page.waitForTimeout(600);
    assert.match(await stored(second.page, "/"), /from-a/);
    assert.doesNotMatch(await stored(second.page, "/"), /from-b/);
    const [download] = await Promise.all([
      second.page.waitForEvent("download"),
      second.page.getByRole("button", { name: "Скачать текущий текст" }).click(),
    ]);
    assert.equal(download.suggestedFilename(), "f-logic-draft.json");
    assert.match(readFileSync(await download.path(), "utf8"), /from-b/);
    assert.equal(await second.page.locator("#draft-conflict").isVisible(), true);
    await second.page.getByRole("button", { name: "Оставить этот текст" }).click();
    await first.page.locator("#draft-conflict").waitFor({ state: "visible" });
    assert.equal(await first.page.locator("#document").inputValue(), "from-a");
    assert.match(await stored(first.page, "/"), /from-b/);
    await first.page.getByRole("button", { name: "Взять другую версию" }).click();
    await first.page.waitForFunction(() => document.querySelector("#document")?.value === "from-b");
    assert.equal(first.errors.length, 0, first.errors.join("\n"));
    assert.equal(second.errors.length, 0, second.errors.join("\n"));

    await first.page.locator("#document").fill("root-only");
    await first.page.waitForFunction((key) => localStorage.getItem(key)?.includes("root-only"), draftStorageKey("/"));
    await second.page.goto(url("/factorio-ide/"));
    await second.page.locator("#document").waitFor();
    assert.equal(await second.page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
    assert.doesNotMatch(await second.page.locator("#document").inputValue(), /root-only/);
    await second.page.locator("#document").fill("prefixed-only");
    await second.page.waitForFunction((key) => localStorage.getItem(key)?.includes("prefixed-only"), draftStorageKey("/factorio-ide/"));
    await first.page.reload();
    await first.page.locator("#document").waitFor();
    assert.equal(await first.page.locator("#document").inputValue(), "root-only");
    assert.equal(await second.page.locator("#document").inputValue(), "prefixed-only");
  } finally {
    await context.close();
  }
});

const acceptanceMedia = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0020-task-_-minimization-acceptance-round3/media",
);
const waveWidths = [320, 327, 390, 768, 900, 901, 1440, 1920];

function trackPage(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

async function waveLayout(page) {
  return page.evaluate(() => {
    const box = (id) => {
      const node = document.getElementById(id);
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        x: rect.x,
        y: rect.y,
        r: rect.right,
        b: rect.bottom,
        w: rect.width,
        h: rect.height,
        seen: style.display !== "none" && style.visibility !== "hidden" && rect.width > 8 && rect.height > 8,
      };
    };
    const ids = ["back", "play", "step", "speed", "reset", "tick-value", "format", "undo", "redo"];
    const controls = Object.fromEntries(ids.map((id) => [id, box(id)]));
    const scroller = document.scrollingElement;
    const before = scroller.scrollTop;
    scroller.scrollTop = before + 240;
    const documentScrolls = scroller.scrollTop > before + 1;
    scroller.scrollTop = before;
    const view = window.innerWidth;
    const viewH = window.innerHeight;
    const inside = Object.values(controls).every((item) => item.seen
      && item.x >= -1 && item.y >= -1 && item.r <= view + 1 && item.b <= viewH + 1);
    return {
      inside,
      left: controls.back.x < controls.play.x && controls.play.x < controls.step.x,
      right: controls.speed.x < controls.reset.x && controls.reset.x < controls["tick-value"].x,
      formatBefore: controls.format.x < controls.undo.x && controls.undo.x < controls.redo.x,
      wide: document.documentElement.scrollWidth > view + 1,
      documentScrolls,
      networks: document.querySelector("#networks-column")?.hidden === false,
      head: document.querySelector("#code-panel > .fl-panel__head") !== null,
      separateHead: document.querySelector("[data-workbench]")?.firstElementChild?.classList.contains("fl-panel__head") === true,
      gutter: document.querySelector("#gutter")?.getBoundingClientRect().width ?? 0,
      gutterLeft: document.querySelector("#gutter")?.scrollLeft ?? -1,
      newDraft: document.querySelector("#new-draft") !== null,
      openEvents: document.querySelector("#open-events") !== null,
    };
  });
}

function assertWave(layout, label) {
  assert.equal(layout.inside, true, `${label} controls`);
  assert.equal(layout.left, true, `${label} toolbar left`);
  assert.equal(layout.right, true, `${label} toolbar right`);
  assert.equal(layout.formatBefore, true, `${label} format`);
  assert.equal(layout.wide, false, `${label} width`);
  assert.equal(layout.documentScrolls, false, `${label} scroll`);
  assert.equal(layout.head, true, `${label} head`);
  assert.equal(layout.separateHead, false, `${label} workbench head`);
  assert.equal(layout.newDraft, false, `${label} draft`);
  assert.equal(layout.openEvents, false, `${label} events link`);
  assert.ok(layout.gutter < 40, `${label} gutter ${layout.gutter}`);
  assert.equal(layout.gutterLeft, 0, `${label} gutter scroll`);
}

async function openPersistent(dir, pathname) {
  const context = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1440, height: 900 },
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  await context.addInitScript(fastAnalysisInitScript);
  const page = context.pages()[0] ?? await context.newPage();
  const errors = trackPage(page);
  await page.goto(url(pathname));
  await page.locator("#document").waitFor();
  return { context, page, errors };
}

async function openMenu(page) {
  await page.locator("[data-topbar-menu] summary").click();
  await page.waitForFunction(() => {
    const root = document.querySelector("[data-topbar-menu]");
    const panel = root?.querySelector(".fl-menu__drawer");
    if (!root?.open || !panel) return false;
    const box = panel.getBoundingClientRect();
    return box.width > 0 && box.x >= -1 && box.right <= window.innerWidth + 1;
  });
}

/** Готовность шага: код проверен, кнопка «Шаг» активна, пульт не занят. */
async function waitPlaybackStepReady(page) {
  await page.waitForFunction(() => {
    if (document.querySelector("#document-state")?.textContent !== "Код проверен") return false;
    const step = document.querySelector("#step");
    if (!step || step.disabled) return false;
    return document.querySelector("#toolbar")?.getAttribute("aria-busy") !== "true";
  });
}

test("совместный сценарий ввода, диагностики и нового запуска браузера", { timeout: 300_000 }, async () => {
  mkdirSync(acceptanceMedia, { recursive: true });
  const source = "Constant({ signals: [{ constant: 1, signal: Signal.Signals.signal_A }], enabled: true })";
  const matrix = { paths: {} };
  for (const pathname of ["/", "/factorio-ide/pages/configure/"]) {
    const shots = pathname === "/";
    const dir = mkdtempSync(path.join(tmpdir(), "f-logic-accept-"));
    const prefix = pathname.startsWith("/factorio-ide") ? "/factorio-ide" : "/";
    let formatted = "";
    let widths = {};
    try {
      const first = await openPersistent(dir, pathname);
      try {
        await first.page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
        const address = new URL(first.page.url()).pathname;
        assert.equal(await first.page.locator("#code-panel > .fl-panel__head [data-work-view]").count(), 3);
        await openMenu(first.page);
        assert.equal(await first.page.getByRole("link", { name: "Документация" }).count(), 1);
        assert.equal(await first.page.getByRole("button", { name: "Сохранить" }).count(), 1);
        assert.equal(await first.page.getByRole("button", { name: "Загрузить" }).count(), 1);
        assert.equal(await first.page.getByRole("button", { name: "Очистить проект" }).count(), 1);
        await first.page.keyboard.press("Escape");
        await first.page.waitForFunction(() => {
          const menu = document.querySelector("[data-topbar-menu]");
          const field = document.querySelector("#document");
          return menu?.open !== true && field && !field.closest("[inert]");
        });

        const area = first.page.locator("#document");
        await area.fill(source);
        await first.page.locator("#format").click();
        formatted = await area.inputValue();
        assert.notEqual(formatted, source);
        assert.ok(formatted.indexOf("signal:") < formatted.indexOf("constant:"), formatted);
        assert.ok(formatted.indexOf("enabled:") < formatted.indexOf("signals:"), formatted);
        await first.page.waitForFunction(() => document.querySelector("#undo")?.disabled === false);
        await first.page.locator("#undo").click();
        assert.equal(await area.inputValue(), source);
        await first.page.locator("#redo").click();
        assert.equal(await area.inputValue(), formatted);

        const broken = formatted.replace("constant: 1", 'constant: "5"');
        await area.fill(broken);
        await first.page.waitForFunction(() => {
          const trigger = document.querySelector("#status-list");
          return trigger && trigger.hidden === false && document.querySelector("#status-count")?.textContent === "1";
        });
        await first.page.locator("#status-list").focus();
        await first.page.keyboard.press("Enter");
        await first.page.waitForFunction(() => document.querySelector("#document-diagnostic")?.dataset.open === "true");
        await first.page.emulateMedia({ reducedMotion: "reduce" });
        await first.page.keyboard.press("Escape");
        await first.page.locator("#status-list").focus();
        await first.page.keyboard.press("Enter");
        const reduced = await first.page.locator("#diagnostics").evaluate((node) => getComputedStyle(node).transitionDuration);
        assert.equal(reduced, "0s", pathname);
        assert.equal(await first.page.locator("#status-jump").innerText(), "К месту");
        await first.page.locator("#status-jump").focus();
        await first.page.keyboard.press("Enter");
        assert.equal(await area.evaluate((node) => node.value.slice(node.selectionStart, node.selectionEnd)), '"5"');
        await first.page.emulateMedia({ reducedMotion: "no-preference" });

        for (const width of waveWidths) {
          await first.page.setViewportSize({ width, height: width <= 390 ? 800 : 900 });
          const networksShown = width >= 901;
          await first.page.waitForFunction((shown) => document.querySelector("#networks-column")?.hidden === !shown, networksShown);
          const layout = await waveLayout(first.page);
          assertWave(layout, `${pathname} ${width}`);
          assert.equal(layout.networks, networksShown, `${pathname} ${width} networks`);
          widths[width] = { networks: layout.networks, gutter: layout.gutter };
          if (shots) await first.page.screenshot({ path: path.join(acceptanceMedia, `joint-${width}.png`) });
        }
        await first.page.setViewportSize({ width: 390, height: 800 });
        if ((await first.page.locator("#document-diagnostic").getAttribute("data-open")) !== "true") {
          await first.page.locator("#status-list").click();
        }
        await first.page.waitForFunction(() => document.querySelector("#document-diagnostic")?.dataset.open === "true");
        if (shots) await first.page.screenshot({ path: path.join(acceptanceMedia, "joint-diagnostic-390.png") });
        await first.page.setViewportSize({ width: 1440, height: 900 });
        if (shots) await first.page.screenshot({ path: path.join(acceptanceMedia, "joint-diagnostic-1440.png") });
        if ((await first.page.locator("#document-diagnostic").getAttribute("data-open")) === "true") {
          await first.page.locator("#status-list").click();
        }
        await first.page.waitForFunction(() => document.querySelector("#document-diagnostic")?.dataset.open !== "true");

        const zoom = await first.page.addStyleTag({ content: "html { font-size: 200%; }" });
        await first.page.setViewportSize({ width: 390, height: 800 });
        await first.page.locator("#status-list").click();
        await first.page.waitForFunction(() => document.querySelector("#document-diagnostic")?.dataset.open === "true");
        const zoomed = await waveLayout(first.page);
        assert.equal(zoomed.wide, false, `${pathname} 200%`);
        assert.equal(zoomed.documentScrolls, false, `${pathname} 200%`);
        assert.equal(zoomed.inside, true, `${pathname} 200%`);
        const jumpFit = await first.page.evaluate(() => {
          const panel = document.querySelector(".fl-diagnostic__panel-inner");
          const jump = document.querySelector("#status-jump");
          const style = getComputedStyle(panel);
          panel.scrollTop = panel.scrollHeight;
          const panelBox = panel.getBoundingClientRect();
          const jumpBox = jump.getBoundingClientRect();
          return {
            maxHeight: style.maxHeight,
            overflow: style.overflowY,
            scrollHeight: panel.scrollHeight,
            clientHeight: panel.clientHeight,
            scrollTop: panel.scrollTop,
            parent: jump.parentElement?.id || jump.parentElement?.className,
            panelBottom: panelBox.bottom,
            panelHeight: panelBox.height,
            jumpTop: jumpBox.top,
            jumpBottom: jumpBox.bottom,
            height: window.innerHeight,
          };
        });
        assert.ok(jumpFit.panelBottom <= jumpFit.height + 1, `${pathname} 200% panel ${jumpFit.panelBottom}`);
        assert.ok(jumpFit.jumpTop >= -1 && jumpFit.jumpBottom <= jumpFit.height + 1, `${pathname} 200% jump ${JSON.stringify(jumpFit)}`);
        if (shots) await first.page.screenshot({ path: path.join(acceptanceMedia, "joint-text-200-390.png") });
        await first.page.locator("#status-list").click();
        await zoom.evaluate((node) => node.remove());
        await first.page.setViewportSize({ width: 1440, height: 900 });

        await area.fill(formatted);
        await waitPlaybackStepReady(first.page);
        await first.page.locator("#step").click();
        await first.page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
        await first.page.locator("#step").click();
        await first.page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "1");
        await first.page.locator("[data-work-view='events']").click();
        assert.equal(new URL(first.page.url()).pathname, address);
        assert.equal(await first.page.locator("#format").isDisabled(), false);
        await first.page.locator("[data-work-view='code']").click();
        assert.equal(await area.inputValue(), formatted);
        assert.equal(await first.page.locator("#tick-value").textContent(), "1");
        await first.page.waitForFunction((key) => {
          const raw = localStorage.getItem(key);
          return raw && JSON.parse(raw).scheme.includes("signal_A");
        }, draftStorageKey(prefix));

        await first.page.setViewportSize({ width: 327, height: 800 });
        await openMenu(first.page);
        await first.page.getByRole("link", { name: "Документация" }).click();
        await first.page.waitForSelector("[data-doc-header]");
        await first.page.waitForFunction(() => document.querySelector("[data-docs]")?.dataset.docsMounted === "true");
        const header = await first.page.locator("[data-doc-header] > *").evaluateAll((nodes) => {
          const boxes = nodes.map((node) => node.getBoundingClientRect());
          const top = Math.min(...boxes.map((box) => box.top));
          const bottom = Math.max(...boxes.map((box) => box.bottom));
          return {
            rows: bottom - top,
            tallest: Math.max(...boxes.map((box) => box.height)),
            wide: document.documentElement.scrollWidth > window.innerWidth + 1,
          };
        });
        assert.ok(header.rows < header.tallest + 20, `${pathname} docs header ${header.rows}/${header.tallest}`);
        assert.equal(header.wide, false, `${pathname} docs`);
        const sections = first.page.locator("[data-doc-menu]");
        await sections.click();
        await first.page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open === true);
        const close = first.page.locator("[data-doc-close]");
        assert.equal((await close.innerText()).trim(), "");
        assert.equal(await close.getAttribute("aria-label"), "Закрыть разделы");
        const closeBox = await close.boundingBox();
        assert.ok(closeBox.width >= 40 && closeBox.height >= 40, `${pathname} ${closeBox.width}x${closeBox.height}`);
        if (shots) await first.page.screenshot({ path: path.join(acceptanceMedia, "joint-docs-327.png") });
        await close.click();
        await first.page.waitForFunction(() => document.querySelector("[data-doc-dialog]")?.open !== true);
        await openMenu(first.page);
        assert.equal(await first.page.getByRole("link", { name: "Документация" }).count(), 0);
        assert.equal(await first.page.getByRole("button", { name: "Очистить проект" }).count(), 0);
        await first.page.getByRole("link", { name: "В редактор" }).click();
        await first.page.locator("#document").waitFor();
        await first.page.waitForFunction((expected) => document.querySelector("#document")?.value === expected, formatted);
        assert.equal(await first.page.locator("#tick-value").textContent(), "—");
        await first.page.waitForFunction((key) => JSON.parse(localStorage.getItem(key) || "{}").scheme.includes("signal_A"), draftStorageKey(prefix));
        assert.deepEqual(first.errors, [], first.errors.join("\n"));
      } finally {
        await first.context.close();
      }

      const second = await openPersistent(dir, pathname);
      try {
        await second.page.waitForFunction((expected) => document.querySelector("#document")?.value === expected, formatted);
        assert.equal(await second.page.locator("#tick-value").textContent(), "—");
        assert.equal(await second.page.evaluate(() => sessionStorage.getItem("f-logic.editor-draft.v1")), null);
        assert.deepEqual(second.errors, [], second.errors.join("\n"));
        matrix.paths[pathname] = { restored: true, widths };
      } finally {
        await second.context.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const touch = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true });
  const touchPage = await touch.newPage();
  const touchErrors = trackPage(touchPage);
  try {
    await touchPage.goto(url("/pages/configure/"));
    await touchPage.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
    assert.equal(await touchPage.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
    const format = await touchPage.locator("#format").boundingBox();
    assert.equal(Math.round(format.width), 26);
    assert.equal(Math.round(format.height), 26);
    await touchPage.locator("[data-work-view='events']").tap();
    await touchPage.waitForFunction(() => document.querySelector("#events-view").hidden === false);
    assert.equal(new URL(touchPage.url()).pathname, "/pages/configure/");
    await touchPage.locator("[data-topbar-menu] summary").tap();
    await touchPage.waitForFunction(() => document.querySelector("[data-topbar-menu]")?.open === true);
    await touchPage.screenshot({ path: path.join(acceptanceMedia, "joint-touch-390.png") });
    assert.deepEqual(touchErrors, []);
    matrix.touch = { format: Math.round(format.width), events: true };
  } finally {
    await touch.close();
  }

  writeFileSync(path.join(acceptanceMedia, "matrix.json"), `${JSON.stringify(matrix, null, 2)}\n`);
});

test("старый черновик с wire сохраняется дословно, схема не запускается, очистка возвращает пример", { timeout: 120_000 }, async () => {
  const scheme = `wire red_main { label: "шины" }
Constant({ enabled: true, red_output: red_main, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] })`;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(fastAnalysisInitScript);
  await context.addInitScript(({ key, raw }) => {
    localStorage.setItem(key, raw);
  }, {
    key: draftStorageKey("/"),
    raw: JSON.stringify({
      version: 1,
      revision: 2,
      scheme,
      scenario: pristineScenario(),
    }),
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(url("/"));
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), scheme);
    await page.waitForFunction(() => (document.querySelector("#status-list")?.getAttribute("aria-label") ?? "").includes("Объявление wire удалено"));
    assert.equal(await page.locator("#play").isDisabled(), true);
    await page.reload();
    await page.locator("#document").waitFor();
    assert.equal(await page.locator("#document").inputValue(), scheme);
    await page.waitForFunction(() => (document.querySelector("#status-list")?.getAttribute("aria-label") ?? "").includes("Объявление wire удалено"));

    await page.locator("#document").fill("changed-before-import");
    const replaceImport = page.locator("[data-draft-file]").setInputFiles({
      name: "f-logic-draft.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({
        format: "f-logic-draft",
        version: 1,
        scheme,
        scenario: pristineScenario(),
      })),
    });
    await replaceImport;
    await confirmAppDialog(page);
    await page.waitForFunction((text) => document.querySelector("#document")?.value === text, scheme);
    assert.equal(await page.locator("#document").inputValue(), scheme);
    assert.equal(await page.locator("#play").isDisabled(), true);

    await openMenu(page);
    await page.getByRole("button", { name: "Очистить проект" }).click();
    await confirmAppDialog(page);
    await page.waitForFunction(() => {
      const value = document.querySelector("#document")?.value ?? "";
      return value.includes("signal_clock") && !value.includes("wire ")
        && document.querySelector("#document-state")?.textContent === "Код проверен";
    });
    assert.equal(await page.locator("#document").inputValue(), CONFIGURATION_EXAMPLE);
    assert.match(await page.locator("#event-source").inputValue(), /^Block \{\n  main\(\) \{\n  \}\n\}\n/);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#live-signals [data-network='red_1'][data-channel='signal-clock']"));
    assert.equal(await page.locator("#live-signals [data-network='green_1']").count(), 0);
    const shared = await page.locator("#live-signals .fl-live-signals__row[data-network='red_1']").count();
    assert.equal(shared, 1);
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

function nodeOf(page, name) {
  return page.getByRole("button", { name, exact: true }).locator("xpath=ancestor::li[@data-tree-node][1]");
}

async function nameDialog(page, value) {
  const dialog = page.locator("#tree-name-dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator("#tree-name-input").fill(value);
  await dialog.locator("button[value='ok']").click();
  await dialog.waitFor({ state: "hidden" });
}

async function workspaceState(page) {
  return page.evaluate(() => {
    const folder = (name) => {
      const toggle = [...document.querySelectorAll("[data-tree-toggle]")].find((node) => node.textContent.includes(name));
      return toggle?.getAttribute("aria-expanded") ?? null;
    };
    return {
      outer: folder("Внешняя"),
      inner: folder("Внутренняя"),
      archive: folder("Архив"),
      global: document.querySelector("[data-signal-group='global']")?.getAttribute("aria-expanded"),
      local: document.querySelector("[data-signal-group='local']")?.getAttribute("aria-expanded"),
      events: document.querySelector("[data-work-view='events']")?.getAttribute("aria-expanded"),
      code: document.querySelector("[data-work-view='code']")?.getAttribute("aria-expanded"),
      networks: document.querySelector("[data-work-view='networks']")?.getAttribute("aria-expanded"),
      scheme: document.querySelector("#scheme-view")?.hidden === true,
      playback: document.querySelector("#toolbar")?.dataset.playback ?? "",
      tick: document.querySelector("#tick-value")?.textContent ?? "",
      menu: document.querySelector("[data-section-menu]")?.hasAttribute("open") === true,
      dialogs: document.querySelectorAll("dialog[open]").length,
      rowMenu: document.querySelector("#tree-row-menu")?.hidden !== false,
    };
  });
}

async function openDocs(page) {
  await page.locator("[data-topbar-menu] summary").click();
  await page.getByRole("link", { name: "Документация" }).click();
  await page.locator("[data-docs]").waitFor();
}

async function returnToEditor(page) {
  await page.getByRole("button", { name: "Меню" }).click();
  await page.getByRole("link", { name: "В редактор" }).click();
  await page.locator("#events-view").waitFor();
}

test("раскладка живёт после документации, Back, ширины и обоих адресов", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const { page, errors } = await openEditor(context, "/");
    await page.locator("[data-tree-root='folder']").click();
    await nameDialog(page, "Внешняя");
    await nodeOf(page, "Внешняя").locator("[data-tree-menu]").click();
    await page.locator("#tree-row-menu [data-tree-action='folder']").click();
    await nameDialog(page, "Внутренняя");
    await page.locator("[data-tree-root='folder']").click();
    await nameDialog(page, "Архив");
    await nodeOf(page, "Внутренняя").locator("[data-tree-toggle]").click();
    await nodeOf(page, "Внутренняя").locator("[data-tree-toggle]").click();
    await nodeOf(page, "Архив").locator("[data-tree-toggle]").click();
    await page.locator("[data-signal-group='global']").click();
    await page.locator("[data-work-view='networks']").click();
    await page.locator("[data-work-view='events']").click();
    await waitPlaybackStepReady(page);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    const before = await workspaceState(page);
    assert.deepEqual({
      outer: before.outer,
      inner: before.inner,
      archive: before.archive,
      global: before.global,
      local: before.local,
      events: before.events,
      networks: before.networks,
    }, {
      outer: "true",
      inner: "true",
      archive: "false",
      global: "false",
      local: "true",
      events: "true",
      networks: "false",
    });
    assert.equal(before.playback, "paused");

    await openDocs(page);
    await returnToEditor(page);
    const linked = await workspaceState(page);
    assert.equal(linked.outer, "true");
    assert.equal(linked.inner, "true");
    assert.equal(linked.archive, "false");
    assert.equal(linked.global, "false");
    assert.equal(linked.local, "true");
    assert.equal(linked.events, "true");
    assert.equal(linked.networks, "false");
    assert.equal(linked.code, "false");
    assert.equal(linked.playback, "paused");
    assert.equal(linked.tick, "—");
    assert.equal(linked.menu, false);
    assert.equal(linked.dialogs, 0);
    assert.equal(linked.rowMenu, true);

    await openDocs(page);
    await page.goBack();
    await page.locator("[data-work-view='events']").waitFor();
    await page.waitForFunction(() => document.querySelector("[data-work-view='events']")?.getAttribute("aria-expanded") === "true"
      && [...document.querySelectorAll("[data-tree-toggle]")].some((node) => node.textContent.includes("Внутренняя")));
    const backed = await workspaceState(page);
    assert.equal(backed.inner, "true");
    assert.equal(backed.archive, "false");
    assert.equal(backed.global, "false");
    assert.equal(backed.local, "true");
    assert.equal(backed.events, "true");
    assert.equal(backed.networks, "false");
    assert.equal(backed.playback, "paused");
    assert.equal(backed.tick, "—");

    await page.reload();
    await page.locator("[data-work-view='events']").waitFor();
    const reloaded = await workspaceState(page);
    assert.equal(reloaded.outer, "true");
    assert.equal(reloaded.inner, "true");
    assert.equal(reloaded.archive, "false");
    assert.equal(reloaded.global, "false");
    assert.equal(reloaded.events, "true");
    assert.equal(reloaded.networks, "false");
    assert.equal(reloaded.playback, "paused");

    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForFunction(() => document.querySelector("#events-view")?.hidden === false
      && document.querySelector("#scheme-view")?.hidden === true
      && document.querySelector("[data-work-view='networks']")?.getAttribute("aria-expanded") === "false");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForFunction(() => document.querySelector("[data-work-view='events']")?.getAttribute("aria-expanded") === "true"
      && document.querySelector("[data-work-view='networks']")?.getAttribute("aria-expanded") === "false"
      && document.querySelector("#toolbar")?.dataset.playback === "paused");

    await page.goto(url("/pages/configure/"));
    await page.locator("#events-view").waitFor();
    const shared = await workspaceState(page);
    assert.equal(shared.inner, "true");
    assert.equal(shared.archive, "false");
    assert.equal(shared.global, "false");
    assert.equal(shared.events, "true");
    assert.equal(shared.networks, "false");
    assert.equal(shared.playback, "paused");
    assert.equal(shared.tick, "—");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});

test("список диагностики возвращается только для той же редакции", { timeout: 180_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const broken = "Arithmetic({\n";
  const scenario = pristineScenario();
  const raw = JSON.stringify({
    version: 1,
    revision: 1,
    scheme: broken,
    scenario,
    active: "s1",
    tree: [{
      id: "s1",
      type: "section",
      name: "Main",
      scheme: broken,
      scenario,
    }],
  });
  try {
    await context.addInitScript((payload) => {
      localStorage.setItem(payload.key, payload.raw);
    }, { key: draftStorageKey("/"), raw });
    const { page, errors } = await openEditor(context, "/");
    await page.locator("#status-list").waitFor();
    await page.locator("#status-list").click();
    await page.waitForFunction(() => document.querySelector("#status-list")?.getAttribute("aria-expanded") === "true"
      && document.querySelector("#diagnostics")?.hidden === false);
    await page.locator("[data-topbar-menu] summary").click();
    await followEditorLink(page, page.getByRole("link", { name: "Документация" }));
    await page.locator("[data-docs]").waitFor();
    await page.getByRole("button", { name: "Меню" }).click();
    await page.getByRole("link", { name: "В редактор" }).click();
    await page.locator("#status-list").waitFor();
    await page.waitForFunction(() => document.querySelector("#status-list")?.getAttribute("aria-expanded") === "true"
      && document.querySelector("#diagnostics")?.hidden === false
      && document.querySelector("#toolbar")?.dataset.playback === "paused"
      && document.querySelector("#tick-value")?.textContent === "—");

    const edited = `${broken} `;
    await page.locator("#document").fill(edited);
    await page.waitForFunction((key) => localStorage.getItem(key)?.includes("Arithmetic({\\n "), draftStorageKey("/"));
    if (await page.locator("#status-list").getAttribute("aria-expanded") === "true") {
      await page.locator("#status-list").click();
    }
    await page.waitForFunction(() => document.querySelector("#status-list")?.getAttribute("aria-expanded") === "false");
    await page.locator("#status-list").click();
    await page.waitForFunction(() => document.querySelector("#status-list")?.getAttribute("aria-expanded") === "true");
    await page.reload();
    await page.locator("#status-list").waitFor();
    assert.equal(await page.locator("#status-list").getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("#diagnostics").isHidden(), true);
    assert.equal(await page.locator("#toolbar").getAttribute("data-playback"), "paused");
    assert.equal(errors.length, 0, errors.join("\n"));
  } finally {
    await context.close();
  }
});
