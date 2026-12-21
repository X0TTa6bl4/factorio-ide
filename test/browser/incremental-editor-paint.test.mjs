/** PAINT-01…04: виртуализация подсветки на configure. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { schemeCombinators } from "./performance/editor-timing/fixtures.mjs";
import { fastAnalysisInitScript } from "./fast-analysis-hooks.mjs";
import { confirmAppDialog } from "./app-dialog-helpers.mjs";
import { closeSettings, openSettings } from "./settings-screen-helpers.mjs";
import { waitEditorTopologyPublished } from "./analysis-topology-readiness.mjs";

const RAIL_DRAFT_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../data/examples/rail-stations-dispatcher.f-logic-draft.json",
);

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

/** Согласовано с `ui/scripts/editor-line-viewport.js` EDITOR_LINE_BUFFER. */
const EDITOR_LINE_BUFFER = 12;
/** Задержка Worker `check-section` в PAINT-04 (первая правка — broken). */
const PAINT04_CHECK_DELAY_MS = 3500;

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

async function waitEditorAnalysis(page, expect = "settled") {
  await page.waitForFunction((mode) => {
    const kind = document.querySelector("#editor-status")?.dataset.kind ?? "ok";
    if (kind === "checking" || kind === "dirty") return false;
    if (mode === "ok") {
      return kind === "ok" && document.querySelector("#document-state")?.textContent === "Код проверен";
    }
    if (mode === "invalid") {
      return kind === "error" || kind === "errors";
    }
    return true;
  }, expect, { timeout: 60_000 });
}

async function openConfigure(width = 1440, { fastAnalysis = true } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  if (fastAnalysis) await context.addInitScript(fastAnalysisInitScript);
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен");
  await waitEditorTopologyPublished(page, 120_000);
  return { page, context };
}

async function importRailDraft(page) {
  const draftText = readFileSync(RAIL_DRAFT_PATH, "utf8");
  await page.locator("#document").waitFor();
  await page.locator("[data-draft-file]").setInputFiles({
    name: "rail-stations-dispatcher.f-logic-draft.json",
    mimeType: "application/json",
    buffer: Buffer.from(draftText),
  });
  if (await page.locator("[data-dialog-backdrop='true']").count() > 0) {
    await confirmAppDialog(page);
  }
  await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен", {
    timeout: 240_000,
  });
}

function maxLiveRowBudget(stats) {
  const from = Number(stats.viewportFrom ?? 0);
  const to = Number(stats.viewportTo ?? from);
  const viewportSpan = Math.max(1, to - from + 1);
  return viewportSpan + EDITOR_LINE_BUFFER * 2 + 12;
}

async function paintRowProbeMap(page) {
  return page.locator("#document").evaluate(() => {
    const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
    const map = {};
    for (const node of paint.querySelectorAll("[data-line]")) {
      const key = node.dataset.line;
      if (!key) continue;
      if (!node.dataset.paintProbe) {
        node.dataset.paintProbe = `p-${performance.timeOrigin}-${Math.random().toString(36).slice(2)}`;
      }
      map[key] = node.dataset.paintProbe;
    }
    return map;
  });
}

function probeIdentityReuse(before, after) {
  let matched = 0;
  for (const [line, probe] of Object.entries(before)) {
    if (after[line] === probe) matched += 1;
  }
  return matched;
}

function recordPaint01Stats(label, place, payload) {
  console.log(`@@PAINT01@@${JSON.stringify({ label, place, ...payload })}`);
}

async function viewportRange(page) {
  return page.locator("#document").evaluate((area) => {
    const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
    return {
      from: Number(paint.dataset.viewportFrom),
      to: Number(paint.dataset.viewportTo),
    };
  });
}

async function assertLineOutsideViewport(page, lineIndex) {
  const range = await viewportRange(page);
  assert.ok(lineIndex > range.to || lineIndex < range.from,
    `строка ${lineIndex} в окне ${range.from}..${range.to}`);
}

async function logicalLineGeometry(page, lineIndex) {
  return page.locator("#document").evaluate((area, lineIdx) => {
    const editor = area.closest(".fl-editor");
    const gutter = editor.querySelector(".fl-editor__gutter");
    const paint = editor.querySelector(".fl-editor__paint");
    const style = getComputedStyle(area);
    const lineHeight = Number.parseFloat(style.lineHeight) || 18;
    const padTop = Number.parseFloat(style.paddingTop) || 0;
    const from = Number(paint.dataset.viewportFrom);
    const lineNumber = lineIdx + 1;
    const label = String(lineNumber).padStart(
      gutter.querySelector("span:not(.fl-editor__break)")?.textContent?.length ?? 1,
      "0",
    );
    let gutterTop = null;
    for (const span of gutter.querySelectorAll("span:not(.fl-editor__break):not(.fl-editor__pad-top):not(.fl-editor__pad-bottom)")) {
      if (span.textContent === label) {
        gutterTop = span.getBoundingClientRect().top;
        break;
      }
    }
    const paintEl = paint.querySelector(`[data-line="${lineNumber}"]`)
      ?? [...paint.querySelectorAll("[data-line]")].find((node) => Number(node.dataset.line) === lineNumber);
    const paintTop = paintEl?.getBoundingClientRect().top ?? null;
    const areaBox = area.getBoundingClientRect();
    const rowInView = lineIdx - from;
    const textRowTop = areaBox.top + padTop + rowInView * lineHeight;
    return {
      lineIndex: lineIdx,
      gutterTop,
      paintTop,
      textRowTop,
      deltaGutterPaint: gutterTop != null && paintTop != null ? Math.abs(gutterTop - paintTop) : null,
      deltaGutterText: gutterTop != null ? Math.abs(gutterTop - textRowTop) : null,
      transform: getComputedStyle(paint).transform,
    };
  }, lineIndex);
}

async function assertLogicalLineAligned(page, lineIndex, tolerance = 4) {
  const wrap = await page.evaluate(() => document.documentElement.dataset.codeWrap === "on");
  const geom = await logicalLineGeometry(page, lineIndex);
  assert.ok(geom.gutterTop != null, `gutter line ${lineIndex} ${JSON.stringify(geom)}`);
  if (geom.paintTop != null) {
    assert.ok(geom.deltaGutterPaint <= tolerance, `paint/gutter ${JSON.stringify(geom)}`);
  }
  if (!wrap) {
    assert.ok(geom.deltaGutterText <= tolerance + 2, `text/gutter ${JSON.stringify(geom)}`);
  }
  return geom;
}

function recordPaint04Order(payload) {
  console.log(`@@PAINT04@@${JSON.stringify(payload)}`);
}

async function editorLayerRects(page) {
  return page.locator("#document").evaluate((area) => {
    const editor = area.closest(".fl-editor");
    const paint = editor.querySelector(".fl-editor__paint");
    const gutter = editor.querySelector(".fl-editor__gutter");
    const areaBox = area.getBoundingClientRect();
    const paintBox = paint.getBoundingClientRect();
    const gutterBox = gutter.getBoundingClientRect();
    return {
      area: { top: areaBox.top, left: areaBox.left, width: areaBox.width, height: areaBox.height },
      paint: { top: paintBox.top, left: paintBox.left, width: paintBox.width, height: paintBox.height },
      gutter: { width: gutterBox.width },
      gutterStyleWidth: getComputedStyle(gutter).width,
    };
  });
}

async function setEditorFont(page, fontPx) {
  const panel = await openSettings(page);
  await panel.getByRole("radio", { name: String(fontPx) }).check();
  await closeSettings(page);
  await page.waitForFunction((size) => getComputedStyle(document.querySelector("#document")).fontSize === `${size}px`,
    fontPx);
}

async function caretJumpGeometry(page) {
  return page.locator("#document").evaluate((area) => {
    const editor = area.closest(".fl-editor");
    const paint = editor.querySelector(".fl-editor__paint");
    const gutter = editor.querySelector(".fl-editor__gutter");
    const lineStart = area.value.lastIndexOf("\n", Math.max(0, area.selectionStart - 1)) + 1;
    const lineEndRaw = area.value.indexOf("\n", lineStart);
    const lineEnd = lineEndRaw < 0 ? area.value.length : lineEndRaw;
    const lineIndex = area.value.slice(0, lineStart).split("\n").length - 1;
    const lineNumber = lineIndex + 1;
    const paintRow = paint.querySelector(`[data-line="${lineNumber}"]`);
    const from = Number(paint.dataset.viewportFrom);
    const to = Number(paint.dataset.viewportTo);
    const gutterNumbers = [...gutter?.querySelectorAll("span:not(.fl-editor__break):not(.fl-editor__pad-top):not(.fl-editor__pad-bottom)") ?? []]
      .map((node) => Number.parseInt(node.textContent, 10))
      .filter((value) => Number.isFinite(value));
    const gutterLine = gutterNumbers.includes(lineNumber) ? lineNumber : null;
    return {
      lineIndex,
      lineNumber,
      lineStart,
      lineEnd,
      selectionStart: area.selectionStart,
      selectionEnd: area.selectionEnd,
      from,
      to,
      inViewport: from <= lineIndex && to >= lineIndex,
      paintLine: paintRow ? Number(paintRow.dataset.line) : null,
      gutterLine,
      gutterNumbers,
      hasErrMark: Boolean(paint.querySelector(".err, .err-point, .err-related")),
      section: document.querySelector("[data-section-name]")?.textContent?.trim() ?? "",
    };
  });
}

function linesOf(count) {
  return Array.from({ length: count }, (_, index) => `combo_${index} = Arithmetic({})`).join("\n");
}

async function insertChar(page, offset) {
  await page.evaluate((at) => {
    const area = document.querySelector("#document");
    area.focus({ preventScroll: true });
    area.setSelectionRange(at, at);
    const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
      bubbles: true,
      cancelable: true,
      inputType: "insertText",
      data: "z",
    }));
    if (!proceed || !document.execCommand("insertText", false, "z")) {
      throw new Error("вставка символа не сработала");
    }
  }, offset);
}

async function paintStats(page) {
  return page.locator("#document").evaluate(() => {
    const editor = document.querySelector("#document").closest(".fl-editor");
    const paint = editor.querySelector(".fl-editor__paint");
    const gutter = editor.querySelector(".fl-editor__gutter");
    return {
      liveRows: Number(paint.dataset.liveRows ?? 0),
      paintLines: Number(paint.dataset.paintLines ?? 0),
      tokenLines: Number(paint.dataset.tokenLines ?? 0),
      lineMeasures: Number(paint.dataset.lineMeasures ?? 0),
      viewportFrom: Number(paint.dataset.viewportFrom ?? 0),
      viewportTo: Number(paint.dataset.viewportTo ?? 0),
      gutterLiveRows: gutter
        ? gutter.querySelectorAll("span:not(.fl-editor__break):not(.fl-editor__pad-top):not(.fl-editor__pad-bottom)").length
        : 0,
      gutterWidth: gutter ? getComputedStyle(gutter).width : "",
      gutterDigits: gutter?.dataset.lineCount ?? "",
      builds: paint.dataset.builds,
    };
  });
}

async function assertLineInViewport(page, lineIndex) {
  await page.waitForFunction((idx) => {
    const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
    const from = Number(paint.dataset.viewportFrom);
    const to = Number(paint.dataset.viewportTo);
    return from <= idx && to >= idx;
  }, lineIndex);
}

async function loadBody(page, body) {
  await page.locator("#document").evaluate((area, value) => {
    area.focus({ preventScroll: true });
    area.value = value;
    area.setSelectionRange(0, 0);
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
  }, body);
  await page.waitForFunction(() => Number(document.querySelector("#document")
    ?.closest(".fl-editor")?.querySelector(".fl-editor__paint")?.dataset.liveRows) > 0);
}

async function enableWrap(page) {
  await page.evaluate(() => {
    document.documentElement.dataset.codeWrap = "on";
    for (const area of document.querySelectorAll(".fl-editor textarea")) area.wrap = "soft";
    document.dispatchEvent(new CustomEvent("fl-display-preferences", {
      bubbles: true,
      detail: { wrap: true, formats: {} },
    }));
  });
  await page.waitForFunction(() => document.documentElement.dataset.codeWrap === "on");
}

async function countPaintErrors(page) {
  return page.locator("#document").evaluate(() => document.querySelector("#document").closest(".fl-editor")
    .querySelector(".fl-editor__paint").querySelectorAll(".err, .err-point, .err-related").length);
}

for (const [label, lineCount] of [["~500", 500], ["~4800", 4800]]) {
  for (const place of ["start", "middle", "end"]) {
    test(`PAINT-01 ${label} ${place}: локальная правка ограничена окном`, { timeout: lineCount > 1000 ? 180_000 : 90_000 }, async () => {
      const { page, context } = await openConfigure();
      try {
        const body = lineCount > 1000 ? schemeCombinators(800) : linesOf(lineCount);
        assert.ok(body.split("\n").length >= lineCount - 5);
        await loadBody(page, body);
        const lines = body.split("\n");
        const lineIndex = place === "start" ? 2 : place === "middle" ? Math.floor(lines.length / 2) : lines.length - 3;
        const offset = lines.slice(0, lineIndex).join("\n").length + (lineIndex > 0 ? 1 : 0);
        if (place === "end") {
          await page.evaluate(() => {
            const area = document.querySelector("#document");
            area.scrollTop = area.scrollHeight;
          });
          if (lines.length > 120) {
            await page.waitForFunction(() => Number(document.querySelector("#document")
              .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.viewportFrom) > 10);
          }
        } else if (place === "middle" && lines.length > 80) {
          await page.evaluate((idx) => {
            const area = document.querySelector("#document");
            const unit = Number.parseFloat(getComputedStyle(area).lineHeight) || 22;
            area.scrollTop = unit * Math.max(0, idx - 8);
          }, lineIndex);
          await page.waitForFunction((idx) => {
            const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
            const from = Number(paint.dataset.viewportFrom);
            const to = Number(paint.dataset.viewportTo);
            return from <= idx && to >= idx;
          }, lineIndex);
        }
        await assertLineInViewport(page, lineIndex);
        const probeBefore = await paintRowProbeMap(page);
        const before = await paintStats(page);
        const budget = maxLiveRowBudget(before);
        await insertChar(page, offset);
        await page.waitForFunction((prev) => document.querySelector("#document")
          .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds !== prev, before.builds);
        await page.waitForFunction((at) => document.querySelector("#document").value.charCodeAt(at) === "z".charCodeAt(0), offset);
        const probeAfter = await paintRowProbeMap(page);
        const identityReuse = probeIdentityReuse(probeBefore, probeAfter);
        assert.ok(identityReuse >= Math.min(3, Object.keys(probeBefore).length),
          `${label} ${place} node identity reuse ${identityReuse}`);
        const after = await paintStats(page);
        assert.ok(after.liveRows <= budget, `${label} ${place} live ${after.liveRows} > ${budget}`);
        assert.ok(after.paintLines <= budget, `${label} ${place} paint ${after.paintLines} > ${budget}`);
        assert.ok(after.gutterLiveRows <= budget + 4, `${label} ${place} gutter ${after.gutterLiveRows}`);
        if (lineCount >= 4800) {
          assert.ok(after.tokenLines <= budget, `${label} ${place} token ${after.tokenLines} > ${budget}`);
        }
        if (lineCount <= 600 && before.tokenLines > 0) {
          assert.ok(after.tokenLines > 0 && after.tokenLines <= budget, `${label} ${place} tokenize ${after.tokenLines}`);
        }
        recordPaint01Stats(label, place, {
          budget,
          identityReuse,
          viewportSpan: Number(after.viewportTo) - Number(after.viewportFrom) + 1,
          before: {
            liveRows: before.liveRows,
            paintLines: before.paintLines,
            tokenLines: before.tokenLines,
            gutterLiveRows: before.gutterLiveRows,
            viewportFrom: before.viewportFrom,
            viewportTo: before.viewportTo,
          },
          after: {
            liveRows: after.liveRows,
            paintLines: after.paintLines,
            tokenLines: after.tokenLines,
            gutterLiveRows: after.gutterLiveRows,
            viewportFrom: after.viewportFrom,
            viewportTo: after.viewportTo,
          },
        });
      } finally {
        await context.close();
      }
    });
  }
}

test("PAINT-01 инкрементальный tokenize на среднем документе", { timeout: 90_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    const body = Array.from({ length: 200 }, (_, index) => `// line ${index}`).join("\n");
    await loadBody(page, body);
    const lineIndex = 80;
    const offset = body.split("\n").slice(0, lineIndex).join("\n").length + 1;
    const before = await paintStats(page);
    await insertChar(page, offset);
    await page.waitForFunction((at) => document.querySelector("#document").value.charCodeAt(at) === "z".charCodeAt(0), offset);
    await page.waitForFunction((prev) => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      return paint.dataset.builds !== prev && Number(paint.dataset.tokenLines) < 40;
    }, before.builds, { timeout: 60_000 });
    const tokenLines = (await paintStats(page)).tokenLines;
    assert.ok(tokenLines > 0 && tokenLines < 40, `tokenLines ${tokenLines}`);
  } finally {
    await context.close();
  }
});

test("PAINT-02 прокрутка, правка выше окна и переход по диагностике", { timeout: 180_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    const body = schemeCombinators(300);
    await loadBody(page, body);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      const unit = Number.parseFloat(getComputedStyle(area).lineHeight) || 22;
      area.scrollTop = unit * 80;
    });
    await page.waitForFunction(() => Number(document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.viewportFrom) > 15);
    const geometryAtScroll = await page.locator("#document").evaluate(() => {
      const editor = document.querySelector("#document").closest(".fl-editor");
      const paint = editor.querySelector(".fl-editor__paint");
      const gutter = editor.querySelector(".fl-editor__gutter");
      const firstPaint = paint.querySelector("[data-line]");
      const firstGutter = gutter?.querySelector("[data-line]");
      const from = Number(paint.dataset.viewportFrom);
      return {
        from,
        paintLine: firstPaint ? Number(firstPaint.dataset.line) : null,
        gutterLine: firstGutter ? Number(firstGutter.dataset.line) : null,
      };
    });
    assert.ok(geometryAtScroll.from > 15);
    assert.ok(Number.isFinite(geometryAtScroll.paintLine));
    if (Number.isFinite(geometryAtScroll.gutterLine)) {
      assert.ok(geometryAtScroll.gutterLine >= geometryAtScroll.from);
    }
    const gutterBefore = await page.locator("#document").evaluate(() => getComputedStyle(
      document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__gutter"),
    ).width);
    const buildsAtScroll = await page.locator("#document").evaluate(() => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, 0);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertText",
        data: "inserted_line\n",
      }));
      if (!proceed || !document.execCommand("insertText", false, "inserted_line\n")) {
        throw new Error("вставка строки в начале не сработала");
      }
    });
    await page.waitForFunction((prev) => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds !== prev, buildsAtScroll);
    const afterInsert = await paintStats(page);
    assert.ok(afterInsert.liveRows < 200);
    const buildsAtDelete = await page.locator("#document").evaluate(() => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      const end = area.value.indexOf("\n", area.value.indexOf("inserted_line")) + 1;
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, end);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "deleteContentBackward",
      }));
      if (!proceed || !document.execCommand("delete")) {
        area.setRangeText("", 0, end, "end");
        area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
      }
    });
    await page.waitForFunction((prev) => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds !== prev, buildsAtDelete);
    assert.equal((await page.locator("#document").inputValue()).startsWith("inserted_line"), false);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.scrollTop = area.scrollHeight;
    });
    await page.waitForFunction((w) => {
      const gutter = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__gutter");
      return getComputedStyle(gutter).width === w;
    }, gutterBefore);
    await page.evaluate(() => {
      document.querySelector("#document").scrollTop = 0;
    });
    await page.waitForFunction(() => Number(document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.viewportFrom) < 5);
    const jumpPage = await openConfigure();
    try {
      await enableWrap(jumpPage.page);
      const broken = "Decider({ when_true: [{ signal: SSignal.Signals.signal_A, constant: 1.5 }] })\nArithmetic({})";
      await jumpPage.page.locator("#document").fill(broken);
      await jumpPage.page.waitForFunction(() => document.querySelector("#status-list")?.hidden === false,
        { timeout: 60_000 });
      await jumpPage.page.locator("#status-list").click();
      const beforeSel = await jumpPage.page.locator("#document").evaluate((area) => area.selectionStart);
      await jumpPage.page.locator("#diagnostics-list [data-notice]").first().focus();
      await jumpPage.page.keyboard.press("Enter");
      await jumpPage.page.waitForFunction((prev) => document.querySelector("#document").selectionStart !== prev, beforeSel);
      const sample = await jumpPage.page.locator("#document").evaluate(() => {
        const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
        return paint.querySelector(".err, .err-point") !== null;
      });
      assert.equal(sample, true);
    } finally {
      await jumpPage.context.close();
    }
  } finally {
    await context.close();
  }
});

test("PAINT-02 длинный файл: диагностика вне видимого окна", { timeout: 240_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    const head = `${linesOf(400)}\n`;
    const broken = "Decider({ when_true: [{ signal: SSignal.Signals.signal_A, constant: 1.5 }] })\nArithmetic({})";
    await loadBody(page, `${head}${broken}`);
    await page.evaluate(() => {
      document.querySelector("#document").scrollTop = 0;
    });
    await page.waitForFunction(() => Number(document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.viewportFrom) < 5);
    await page.waitForFunction(() => {
      const kind = document.querySelector("#editor-status")?.dataset.kind;
      return (kind === "error" || kind === "errors") && document.querySelector("#status-list")?.hidden === false;
    }, { timeout: 120_000 });
    await page.locator("#status-list").click();
    await page.locator("#diagnostics-list [data-notice]").first().waitFor({ state: "visible" });
    const issueLine = await page.evaluate(() => {
      const text = document.querySelector("#document").value;
      const anchor = text.indexOf("SSignal");
      if (anchor < 0) return Number.NaN;
      return text.slice(0, anchor).split("\n").length - 1;
    });
    assert.ok(issueLine > 300, `ожидали ошибку в хвосте, line ${issueLine}`);
    await assertLineOutsideViewport(page, issueLine);
    const target = page.locator("#diagnostics-list [data-notice]", { hasText: "SSignal" }).first();
    await target.waitFor({ state: "visible" });
    const beforeSel = await page.locator("#document").evaluate((area) => area.selectionStart);
    await target.click();
    await page.waitForFunction((prev) => document.querySelector("#document").selectionStart !== prev, beforeSel,
      { timeout: 60_000 });
    await page.waitForFunction((lineNo) => Boolean(document.querySelector("#document").closest(".fl-editor")
      .querySelector(`.fl-editor__paint [data-line="${lineNo}"]`)), issueLine + 1, { timeout: 30_000 });
    const jump = await page.locator("#document").evaluate(() => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      const from = Number(paint.dataset.viewportFrom);
      const to = Number(paint.dataset.viewportTo);
      const hasMark = paint.querySelector(".err, .err-point") !== null;
      return { from, to, hasMark, section: document.querySelector("[data-section-name]")?.textContent ?? "" };
    });
    assert.equal(jump.section.length > 0, true);
    assert.ok(jump.hasMark);
    assert.ok(jump.from <= issueLine && jump.to >= issueLine - 1);
    const geom = await caretJumpGeometry(page);
    assert.ok(geom.inViewport, `строка ${geom.lineIndex} вне окна ${geom.from}..${geom.to}`);
    assert.ok(Math.abs(geom.lineIndex - issueLine) <= 1,
      `каретка на ${geom.lineIndex}, ошибка на ${issueLine}`);
    assert.ok(geom.gutterLine === geom.lineNumber || geom.gutterNumbers.includes(issueLine + 1),
      `gutter ${geom.gutterLine} numbers ${geom.gutterNumbers.slice(0, 5)}`);
    if (geom.paintLine != null) assert.equal(geom.paintLine, geom.lineNumber);
    assert.ok(geom.selectionEnd > geom.lineStart);
    assert.ok(geom.hasErrMark);
  } finally {
    await context.close();
  }
});

test("PAINT-02 переход из панели Сети к выходу порта", { timeout: 240_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    await importRailDraft(page);
    await page.locator(".fl-tree-node__name", { hasText: "Depot" }).click();
    await page.locator("[data-work-view='code']").click();
    await page.waitForFunction(() => document.querySelector("#document")?.value.length > 200);
    await page.evaluate(() => {
      const area = document.querySelector("#document");
      const pad = `${Array.from({ length: 160 }, (_, index) => `// viewport_pad_${index}`).join("\n")}\n`;
      area.focus({ preventScroll: true });
      area.setSelectionRange(0, 0);
      const proceed = area.dispatchEvent(new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertText",
        data: pad,
      }));
      if (!proceed || !document.execCommand("insertText", false, pad)) {
        throw new Error("не удалось добавить отступ сверху");
      }
      area.scrollTop = 0;
    });
    await page.waitForFunction(() => Number(document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.viewportFrom) < 5);
    const lineCountBeforeJump = await page.locator("#document").evaluate((area) => area.value.split("\n").length);
    assert.ok(lineCountBeforeJump > 200, `короткий Depot ${lineCountBeforeJump}`);
    await page.locator("[data-work-view='networks']").click();
    const links = page.locator("#live-signals details.fl-network-block__links").first();
    await links.waitFor({ state: "attached", timeout: 240_000 });
    await links.evaluate((node) => {
      if (node instanceof HTMLDetailsElement) node.open = true;
    });
    const outside = await page.evaluate(() => {
      const area = document.querySelector("#document");
      const viewportTo = Number(area.closest(".fl-editor").querySelector(".fl-editor__paint").dataset.viewportTo);
      let farLine = -1;
      let farWire = "";
      for (const match of area.value.matchAll(/(green|red)_[A-Za-z0-9_]+/gu)) {
        const line = area.value.slice(0, match.index).split("\n").length - 1;
        if (line > farLine) {
          farLine = line;
          farWire = match[0];
        }
      }
      return { farLine, farWire, viewportTo };
    });
    assert.ok(outside.farLine > outside.viewportTo,
      `хвост ${outside.farLine} не вне окна 0..${outside.viewportTo}`);
    const jumps = page.locator("#live-signals [data-connection-jump]");
    const jumpCount = await jumps.count();
    assert.ok(jumpCount > 0);
    let jump = jumps.filter({ hasText: outside.farWire }).first();
    if (await jump.count() === 0) jump = jumps.last();
    await jump.waitFor({ state: "attached", timeout: 120_000 });
    const label = await jump.innerText();
    const targetLineBefore = outside.farLine;
    await assertLineOutsideViewport(page, targetLineBefore);
    const beforeSel = await page.locator("#document").evaluate((area) => area.selectionStart);
    await jump.evaluate((button) => {
      button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    await page.locator("[data-work-view='code']").click();
    await page.waitForFunction((prev) => document.querySelector("#document").selectionStart !== prev, beforeSel,
      { timeout: 60_000 });
    await page.waitForFunction(() => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      const from = Number(paint.dataset.viewportFrom);
      const to = Number(paint.dataset.viewportTo);
      const area = document.querySelector("#document");
      const lineStart = area.value.lastIndexOf("\n", Math.max(0, area.selectionStart - 1)) + 1;
      const lineIndex = area.value.slice(0, lineStart).split("\n").length - 1;
      return from <= lineIndex && to >= lineIndex;
    }, null, { timeout: 30_000 });
    const sample = await page.locator("#document").evaluate((area) => area.value.slice(area.selectionStart, area.selectionEnd));
    assert.ok(sample.length > 0);
    assert.match(sample, /(green|red)_/);
    assert.ok(label.length > 0);
    const sectionName = await page.locator("[data-section-name]").innerText();
    assert.equal(sectionName, "Depot");
    const paintJump = await caretJumpGeometry(page);
    const lineText = await page.locator("#document").evaluate((area) => {
      const lineStart = area.value.lastIndexOf("\n", area.selectionStart - 1) + 1;
      const lineEnd = area.value.indexOf("\n", lineStart);
      return area.value.slice(lineStart, lineEnd < 0 ? undefined : lineEnd);
    });
    assert.ok(paintJump.selectionEnd > paintJump.selectionStart);
    assert.ok(lineText.length > 0);
    assert.ok(paintJump.inViewport);
    assert.equal(paintJump.gutterLine, paintJump.lineNumber);
    if (paintJump.paintLine != null) assert.equal(paintJump.paintLine, paintJump.lineNumber);
    assert.equal(paintJump.section, "Depot");
    const linkWire = label.match(/(green|red)_[\w]+/u)?.[0] ?? "";
    if (linkWire.length > 0) {
      assert.ok(await page.evaluate(
        (wire) => document.querySelector("#document").value.includes(wire),
        linkWire,
      ));
    }
  } finally {
    await context.close();
  }
});

test("PAINT-03 перенос 390 px: правка, смена wrap и откат", { timeout: 180_000 }, async () => {
  const { page, context } = await openConfigure(390);
  try {
    await enableWrap(page);
    const longLine = `// ${"w".repeat(200)}`;
    const body = `${longLine}\n${schemeCombinators(35)}`;
    await loadBody(page, body);
    await page.locator("#document").evaluate((area) => {
      const end = area.value.indexOf("\n");
      area.focus({ preventScroll: true });
      area.setSelectionRange(3, Math.max(4, end - 3));
    });
    const snapshotBeforeEdit = await page.locator("#document").evaluate((area) => ({
      value: area.value,
      start: area.selectionStart,
      end: area.selectionEnd,
      text: area.value.slice(area.selectionStart, area.selectionEnd),
    }));
    assert.ok(snapshotBeforeEdit.text.length > 5);
    await page.waitForFunction(() => Number(document.querySelector("#document")
      ?.closest(".fl-editor")?.querySelector(".fl-editor__paint")?.dataset.lineMeasures) > 10,
    { timeout: 120_000 });
    await assertLogicalLineAligned(page, 0, 6);
    const mid = Math.floor(body.split("\n").length / 2);
    const offset = body.split("\n").slice(0, mid).join("\n").length + 1;
    await insertChar(page, offset);
    await page.waitForFunction(() => Number(document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.liveRows) > 0);
    const afterEdit = await page.locator("#document").evaluate(() => ({
      live: Number(document.querySelector("#document").closest(".fl-editor")
        .querySelector(".fl-editor__paint").dataset.liveRows),
      paintText: document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint").textContent.length,
      areaText: document.querySelector("#document").value.length,
    }));
    assert.ok(afterEdit.live < 120);
    assert.ok(afterEdit.paintText > 0);
    await page.evaluate(() => {
      document.documentElement.dataset.codeWrap = "off";
      for (const area of document.querySelectorAll(".fl-editor textarea")) area.wrap = "off";
      document.dispatchEvent(new CustomEvent("fl-display-preferences", {
        bubbles: true,
        detail: { wrap: false, formats: {} },
      }));
    });
    await page.waitForFunction(() => document.documentElement.dataset.codeWrap !== "on");
    await page.waitForFunction(() => Number(document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.liveRows) > 0);
    const afterUnwrap = await page.locator("#document").evaluate(() => ({
      live: Number(document.querySelector("#document").closest(".fl-editor")
        .querySelector(".fl-editor__paint").dataset.liveRows),
      height: document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint").offsetHeight,
    }));
    assert.ok(afterUnwrap.live > 0);
    assert.ok(afterUnwrap.height > 0);
    const gutterBeforeScale = await page.locator("#document").evaluate(() => getComputedStyle(
      document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__gutter"),
    ).width);
    await setEditorFont(page, 18);
    const scaled = await page.locator("#document").evaluate(() => ({
      area: getComputedStyle(document.querySelector("#document")).fontSize,
      paint: getComputedStyle(document.querySelector("#document").closest(".fl-editor")
        .querySelector(".fl-editor__paint")).fontSize,
      gutter: getComputedStyle(document.querySelector("#document").closest(".fl-editor")
        .querySelector(".fl-editor__gutter")).fontSize,
      gutterWidth: getComputedStyle(document.querySelector("#document").closest(".fl-editor")
        .querySelector(".fl-editor__gutter")).width,
    }));
    assert.deepEqual([scaled.area, scaled.paint, scaled.gutter], ["18px", "18px", "18px"]);
    assert.notEqual(scaled.gutterWidth, gutterBeforeScale);
    await assertLogicalLineAligned(page, 0, 8);
    await page.keyboard.press("Control+z");
    await page.waitForFunction((len) => document.querySelector("#document").value.length !== len, afterEdit.areaText);
    const afterUndo = await page.locator("#document").evaluate((area) => ({
      value: area.value,
      start: area.selectionStart,
      end: area.selectionEnd,
      text: area.value.slice(area.selectionStart, area.selectionEnd),
    }));
    assert.equal(afterUndo.value, snapshotBeforeEdit.value);
  } finally {
    await context.close();
  }
});

test("PAINT-03 перенос 1440 px: длинная строка и выделение", { timeout: 180_000 }, async () => {
  const { page, context } = await openConfigure(1440);
  try {
    await enableWrap(page);
    const longLine = `// ${"x".repeat(260)}`;
    const body = `${longLine}\n${schemeCombinators(8)}`;
    await loadBody(page, body);
    await page.waitForFunction(() => Number(document.querySelector("#document")
      ?.closest(".fl-editor")?.querySelector(".fl-editor__paint")?.dataset.lineMeasures) > 2);
    await page.locator("#document").evaluate((area) => {
      const end = area.value.indexOf("\n");
      area.focus({ preventScroll: true });
      area.setSelectionRange(2, Math.max(3, end - 2));
    });
    const selection = await page.locator("#document").evaluate((area) => ({
      length: area.selectionEnd - area.selectionStart,
      text: area.value.slice(area.selectionStart, area.selectionEnd),
    }));
    assert.ok(selection.length > 1);
    assert.ok(selection.text.includes("x"));
    const geom = await page.locator("#document").evaluate((area) => {
      const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
      const lineHeight = Number.parseFloat(getComputedStyle(area).lineHeight) || 18;
      const firstLine = area.value.split("\n")[0] ?? "";
      return {
        firstLineLen: firstLine.length,
        paintHeight: paint.offsetHeight,
        areaScrollHeight: area.scrollHeight,
        wrappedTextarea: area.scrollHeight > lineHeight * 2.5,
        wrappedPaint: paint.offsetHeight > lineHeight * 2.2,
      };
    });
    assert.ok(geom.firstLineLen > 200);
    assert.ok(geom.wrappedTextarea && geom.wrappedPaint, `wrap textarea=${geom.wrappedTextarea} paint=${geom.wrappedPaint}`);
    assert.ok(geom.paintHeight > 0);
    await assertLogicalLineAligned(page, 0);
    const beforeInsert = await page.locator("#document").evaluate((area) => ({
      value: area.value,
      start: area.selectionStart,
      end: area.selectionEnd,
      text: area.value.slice(area.selectionStart, area.selectionEnd),
    }));
    assert.ok(beforeInsert.text.includes("x"));
    await insertChar(page, 4);
    await page.keyboard.press("Control+z");
    await page.waitForFunction((len) => document.querySelector("#document").value.length === len, beforeInsert.value.length);
    const afterUndo1440 = await page.locator("#document").evaluate((area) => ({
      value: area.value,
      text: area.value.slice(area.selectionStart, area.selectionEnd),
    }));
    assert.equal(afterUndo1440.value, beforeInsert.value);
    await setEditorFont(page, 12);
    const fonts = await page.locator("#document").evaluate(() => {
      const editor = document.querySelector("#document").closest(".fl-editor");
      return {
        area: getComputedStyle(document.querySelector("#document")).fontSize,
        paint: getComputedStyle(editor.querySelector(".fl-editor__paint")).fontSize,
        gutter: getComputedStyle(editor.querySelector(".fl-editor__gutter")).fontSize,
      };
    });
    assert.deepEqual([fonts.area, fonts.paint, fonts.gutter], ["12px", "12px", "12px"]);
    const geomAfterScale = await page.locator("#document").evaluate((area) => ({
      wrappedTextarea: area.scrollHeight > (Number.parseFloat(getComputedStyle(area).lineHeight) || 18) * 2.5,
      paintHeight: area.closest(".fl-editor").querySelector(".fl-editor__paint").offsetHeight,
    }));
    assert.ok(geomAfterScale.wrappedTextarea && geomAfterScale.paintHeight > 0);
    await assertLogicalLineAligned(page, 0);
    const gutterWidth1440 = (await editorLayerRects(page)).gutterStyleWidth;
    await setEditorFont(page, 18);
    const rectsScaled = await editorLayerRects(page);
    assert.notEqual(rectsScaled.gutterStyleWidth, gutterWidth1440);
    await assertLogicalLineAligned(page, 0, 5);
  } finally {
    await context.close();
  }
});

for (const width of [390, 1440]) {
  test(`PAINT-03 ${width} px: горизонтальная прокрутка без переноса`, { timeout: 120_000 }, async () => {
    const { page, context } = await openConfigure(width);
    try {
      const longLine = `Constant({ enabled: true, green_output: green_1, signals: [{ signal: Signal.Signals.signal_A, constant: 1 }] }) // ${"pad".repeat(200)}`;
      await loadBody(page, longLine);
      const metrics = await page.locator("#document").evaluate((area) => ({
        scrollWidth: area.scrollWidth,
        clientWidth: area.clientWidth,
      }));
      assert.ok(metrics.scrollWidth > metrics.clientWidth + 4);
      await page.locator("#document").evaluate((area) => {
        area.scrollLeft = area.scrollWidth;
        area.dispatchEvent(new Event("scroll", { bubbles: true }));
      });
      await page.waitForFunction(() => {
        const area = document.querySelector("#document");
        const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
        const sl = area.scrollLeft;
        if (!(sl > 0)) return false;
        const tx = getComputedStyle(paint).transform;
        return tx.includes(`-${sl}`) || tx.includes(`-${sl}.`);
      });
      const scrolled = await page.locator("#document").evaluate((area) => {
        const paint = area.closest(".fl-editor").querySelector(".fl-editor__paint");
        const selStart = Math.max(0, area.value.length - 28);
        const selEnd = Math.max(selStart + 1, area.value.length - 8);
        area.focus({ preventScroll: true });
        area.setSelectionRange(selStart, selEnd);
        const selText = area.value.slice(selStart, selEnd).trim();
        const transform = getComputedStyle(paint).transform;
        const tx = transform.startsWith("matrix(")
          ? Number(transform.split(",")[4]) : 0;
        const sample = selText.slice(0, Math.min(10, selText.length));
        return {
          scrollLeft: area.scrollLeft,
          transform,
          tx,
          selText,
          paintIncludes: sample.length > 0 && paint.textContent.includes(sample),
        };
      });
      assert.ok(scrolled.scrollLeft > 0);
      assert.ok(Math.abs(scrolled.tx + scrolled.scrollLeft) < 2,
        `transform ${scrolled.transform} vs scroll ${scrolled.scrollLeft}`);
      assert.ok(scrolled.selText.length > 0);
      assert.ok(scrolled.paintIncludes, `selection «${scrolled.selText}» не в paint`);
      await assertLogicalLineAligned(page, 0);
    } finally {
      await context.close();
    }
  });
}

test("PAINT-04 исправление убирает устаревшие отметки в слое", { timeout: 120_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    await enableWrap(page);
    const broken = [
      "Decider({ when_true: [{ signal: SSignal.Signals.signal_A, constant: 1.5 }] })",
      "Decider({ when_true: [{ signal: SSignal.Signals.signal_B, constant: 2.5 }] })",
      "Arithmetic({})",
    ].join("\n");
    await page.locator("#document").fill(broken);
    await page.waitForFunction(() => {
      const kind = document.querySelector("#editor-status")?.dataset.kind;
      return (kind === "error" || kind === "errors") && document.querySelector("#status-list")?.hidden === false;
    }, { timeout: 60_000 });
    await page.locator("#status-list").click();
    await page.waitForFunction(() => document.querySelectorAll("#diagnostics-list [data-notice]").length >= 1,
      { timeout: 60_000 });
    await page.waitForFunction(() => document.querySelector("#document").closest(".fl-editor")
      .querySelector(".fl-editor__paint .err, .fl-editor__paint .err-point"), { timeout: 60_000 });
    const errsBefore = await countPaintErrors(page);
    assert.ok(errsBefore > 0);
    const buildsBefore = await page.locator("#document").evaluate(() => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds);
    await page.locator("#document").evaluate((area) => {
      area.focus();
      area.value = area.value.replace("SSignal.Signals.signal_A", "Signal.Signals.signal_A").replace("constant: 1.5", "constant: 1");
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
    });
    await page.waitForFunction((before) => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      return paint.querySelectorAll(".err, .err-point, .err-related").length < before;
    }, errsBefore);
    const errsAfter = await countPaintErrors(page);
    assert.ok(errsAfter < errsBefore);
    await page.locator("#status-list").click();
    await page.locator("#diagnostics-list [data-notice]").first().waitFor({ state: "visible" });
    const beforeDiag = await page.locator("#document").evaluate(() => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      return {
        builds: paint.dataset.builds,
        measures: Number(paint.dataset.lineMeasures ?? -1),
        tokenLines: Number(paint.dataset.tokenLines ?? -1),
      };
    });
    await page.locator("#diagnostics-list [data-notice]").first().focus();
    await page.keyboard.press("ArrowDown");
    await page.waitForFunction((prev) => document.querySelector("#document")
      .closest(".fl-editor").querySelector(".fl-editor__paint").dataset.builds !== prev, beforeDiag.builds);
    const afterDiag = await page.locator("#document").evaluate(() => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      return {
        measures: Number(paint.dataset.lineMeasures ?? -1),
        tokenLines: Number(paint.dataset.tokenLines ?? -1),
      };
    });
    assert.equal(afterDiag.measures, beforeDiag.measures);
    assert.equal(afterDiag.tokenLines, beforeDiag.tokenLines);
    await page.locator("#diagnostics-list [data-notice]").first().focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => {
      const paint = document.querySelector("#document").closest(".fl-editor").querySelector(".fl-editor__paint");
      const ssignal = [...paint.querySelectorAll(".err, .err-related")].filter((node) => node.textContent === "SSignal");
      return paint.querySelectorAll(".err, .err-point").length > 0 && ssignal.length === 1;
    }, { timeout: 60_000 });
  } finally {
    await context.close();
  }
});

test("PAINT-04 Worker: отложенный ответ не откатывает свежую ревизию", { timeout: 180_000 }, async () => {
  const { page, context } = await openConfigure(1440, { fastAnalysis: false });
  try {
    const broken = "Constant({ enabled: true, signals: [{ signal: SSignal.Signals.signal_A, constant: 1 }] })";
    const fixed = broken.replaceAll("SSignal", "Signal");
    await page.evaluate((delayMs) => {
      window.__configAnalysisDelayNextCheckMs = delayMs;
      window.__configAnalysisTestCheckLog = [];
      window.__paint04FreshOkAt = 0;
    }, PAINT04_CHECK_DELAY_MS);
    await page.locator("#document").fill(broken);
    const gapBeforeFixed = Date.now();
    await page.evaluate(() => {
      window.__configAnalysisDelayNextCheckMs = 0;
    });
    await page.locator("#document").fill(fixed);
    const gapMs = Date.now() - gapBeforeFixed;
    assert.ok(gapMs < PAINT04_CHECK_DELAY_MS - 500, `fixed слишком поздно: ${gapMs}ms`);
    await waitEditorAnalysis(page, "ok");
    await page.evaluate(() => {
      window.__paint04FreshOkAt = Date.now();
    });
    const settled = await page.locator("#document").evaluate((area) => ({
      value: area.value,
      start: area.selectionStart,
      end: area.selectionEnd,
      errs: area.closest(".fl-editor").querySelector(".fl-editor__paint")
        .querySelectorAll(".err, .err-point, .err-related").length,
      log: [...(window.__configAnalysisTestCheckLog ?? [])],
      freshOkAt: window.__paint04FreshOkAt,
      scheduledAt: window.__configAnalysisTestCheckScheduledAt,
    }));
    assert.equal(settled.value, fixed);
    assert.equal(settled.errs, 0);
    await page.waitForFunction((delayMs) => {
      const log = window.__configAnalysisTestCheckLog ?? [];
      const scheduledAt = Number(window.__configAnalysisTestCheckScheduledAt ?? 0);
      const freshAt = Number(window.__paint04FreshOkAt ?? 0);
      const stale = log.find((entry) => entry.diagnostics > 0 && entry.at >= scheduledAt + delayMs - 200);
      return Boolean(stale && freshAt > 0);
    }, PAINT04_CHECK_DELAY_MS, { timeout: PAINT04_CHECK_DELAY_MS + 20_000 });
    const afterStale = await page.locator("#document").evaluate((area) => ({
      value: area.value,
      start: area.selectionStart,
      end: area.selectionEnd,
      errs: area.closest(".fl-editor").querySelector(".fl-editor__paint")
        .querySelectorAll(".err, .err-point, .err-related").length,
      kind: document.querySelector("#editor-status")?.dataset.kind ?? "",
      log: [...(window.__configAnalysisTestCheckLog ?? [])],
      freshOkAt: window.__paint04FreshOkAt,
    }));
    assert.equal(afterStale.value, fixed, "устаревший check-section сменил текст");
    assert.equal(afterStale.errs, 0, "устаревший ответ вернул отметки");
    assert.equal(afterStale.kind, "ok");
    assert.equal(afterStale.start, settled.start);
    assert.equal(afterStale.end, settled.end);
    const freshEntry = afterStale.log.find((entry) => entry.diagnostics === 0);
    const staleEntry = afterStale.log.find((entry) => entry.diagnostics > 0);
    assert.ok(freshEntry && staleEntry, afterStale.log);
    assert.ok(freshEntry.at <= afterStale.freshOkAt + 500, "fresh после UI OK");
    assert.ok(staleEntry.at > freshEntry.at, "stale не после fresh");
    assert.ok(staleEntry.at >= afterStale.freshOkAt - 100, "stale дошёл после fresh path");
    assert.ok(staleEntry.revision < freshEntry.revision, `rev ${staleEntry.revision} vs ${freshEntry.revision}`);
    recordPaint04Order({
      gapMs,
      fresh: freshEntry,
      stale: staleEntry,
      freshOkAt: afterStale.freshOkAt,
      log: afterStale.log,
    });
    assert.equal(await page.evaluate(() => Boolean(document.__configAnalysis?.active)), true);
  } finally {
    await context.close();
  }
});

test("PAINT-04 Worker (настоящий): две правки без устаревшей диагностики", { timeout: 180_000 }, async () => {
  const { page, context } = await openConfigure(1440, { fastAnalysis: false });
  try {
    const broken = "Constant({ enabled: true, signals: [{ signal: SSignal.Signals.signal_A, constant: 1 }] })";
    const fixed = broken.replaceAll("SSignal", "Signal");
    for (let round = 0; round < 2; round += 1) {
      await page.locator("#document").fill(broken);
      await page.waitForFunction(() => {
        const kind = document.querySelector("#editor-status")?.dataset.kind;
        return (kind === "error" || kind === "errors") && document.querySelector("#status-list")?.hidden === false;
      }, { timeout: 90_000 });
      await page.locator("#document").fill(fixed);
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен",
        { timeout: 90_000 });
    }
    assert.equal(await page.locator("#document").inputValue(), fixed);
    assert.equal(await countPaintErrors(page), 0);
  } finally {
    await context.close();
  }
});

test("PAINT-04 Worker: актуальная диагностика после двух правок", { timeout: 120_000 }, async () => {
  const { page, context } = await openConfigure();
  try {
    const broken = "Constant({ enabled: true, signals: [{ signal: SSignal.Signals.signal_A, constant: 1 }] })";
    const fixed = broken.replaceAll("SSignal", "Signal");
    for (let round = 0; round < 2; round += 1) {
      await page.locator("#document").fill(broken);
      await page.waitForFunction(() => {
        const kind = document.querySelector("#editor-status")?.dataset.kind;
        return (kind === "error" || kind === "errors") && document.querySelector("#status-list")?.hidden === false;
      }, { timeout: 60_000 });
      await page.locator("#document").fill(fixed);
      await page.waitForFunction(() => document.querySelector("#document-state")?.textContent === "Код проверен",
        { timeout: 60_000 });
    }
    assert.equal(await page.locator("#document").inputValue(), fixed);
  } finally {
    await context.close();
  }
});

test("PAINT-04 IME: композиция при открытой кареточной подсказке", { timeout: 90_000 }, async () => {
  const { page, context } = await openConfigure(390);
  try {
    await enableWrap(page);
    const area = page.locator("#document");
    const menu = page.locator("[data-suggest='caret']");
    await area.fill("Arith");
    await area.press("Control+Space");
    await menu.waitFor({ state: "visible" });
    await area.evaluate((node) => {
      node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    });
    assert.equal(await menu.evaluate((node) => node.matches(":popover-open")), false);
    await area.evaluate((node) => {
      node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "" }));
    });
    assert.equal(await area.inputValue(), "Arith");
    await area.fill("Arith");
    await area.press("Control+Space");
    await menu.waitFor({ state: "visible" });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("#document").value.includes("Arithmetic"));
  } finally {
    await context.close();
  }
});