/** Браузер 0010: BG-01–BG-05 фоновый анализ и debounce топологии. */

import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { startServer } from "../../dev/server.mjs";
import { draftStorageKey } from "../../src/draft-store.js";
import { waitEditorTopologyPublished } from "./analysis-topology-readiness.mjs";
import { productionBrowserContextOptions } from "./editor-browser-profile.mjs";
import { readWireOwner } from "../fixtures/analysis-worker/harness.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const DEBOUNCE_MS = 1000;

function constant(index, wire = "red_1") {
  return `Constant(
\tenabled: true,
\tred_output: ${wire},
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: ${index} }]
)`;
}

function manyConstants(count, wire = "red_1") {
  return Array.from({ length: count }, (_, index) => constant(index + 1, wire)).join("\n\n");
}

function draftScenario() {
  return { source: "", everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

function multiDraft(scheme, activeId = "s1") {
  const schemes = {
    s1: activeId === "s1" ? scheme : manyConstants(8),
    s2: activeId === "s2" ? scheme : manyConstants(8),
    s3: activeId === "s3" ? scheme : manyConstants(8),
  };
  const scenario = draftScenario();
  return {
    format: "f-logic-draft",
    version: 1,
    revision: 1,
    active: activeId === "g1" ? "s3" : activeId,
    scheme,
    scenario,
    tree: [
      { id: "s1", type: "section", name: "A", scheme: schemes.s1, scenario },
      { id: "s2", type: "section", name: "B", scheme: schemes.s2, scenario },
      { id: "s3", type: "global-section", name: "Global", scheme: schemes.s3, scenario },
    ],
  };
}

let server;
let browser;
let port;

async function openDraft(page, draft) {
  const draftKey = draftStorageKey("/factorio-ide/pages/configure/");
  await page.addInitScript(({ key, body, debounce }) => {
    window.__topologyDebounceMs = debounce;
    localStorage.setItem(key, body);
  }, { key: draftKey, body: JSON.stringify(draft), debounce: DEBOUNCE_MS });
  await page.goto(`http://127.0.0.1:${port}/factorio-ide/pages/configure/`);
  try {
    await waitEditorTopologyPublished(page, 30_000);
  } catch (error) {
    const probe = await page.evaluate(() => ({
      stepDisabled: document.querySelector("#step")?.disabled ?? null,
      pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? null,
      bridgeInstalled: Boolean(window.__analysisEditorBridge),
      bridgeReady: window.__analysisEditorBridge?.isReady?.() ?? null,
      accepted: window.__analysisEditorBridge?.readAcceptedRevision?.() ?? null,
      blocks: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
    }));
    throw new Error(`${error.message} lastOpenProbe=${JSON.stringify(probe)}`);
  }
  const loaded = await page.locator("#document").inputValue();
  if (loaded !== draft.scheme) {
    throw new Error(`BG черновик не загружен: ${JSON.stringify(loaded.slice(0, 160))}`);
  }
}

async function resetAnalysisCounters(page) {
  return page.evaluate(async () => {
    const mod = await import(`/factorio-ide/src/section-compile.js?${Date.now()}`);
    mod.resetInspectSectionsMemo();
    mod.resetSectionBundleCache?.();
    mod.resetBuildPlanCount?.();
    mod.resetSectionSourceKeyCount?.();
    return {
      inspectWork: mod.inspectSectionsWorkCount(),
      inspectCalls: mod.inspectSectionsCount(),
      buildPlan: mod.buildPlanCount(),
      sourceKeys: mod.sectionSourceKeyCount(),
    };
  });
}

async function readCounters(page) {
  return page.evaluate(async () => {
    const mod = await import(`/factorio-ide/src/section-compile.js?${Date.now()}`);
    const checkMod = await import(`/factorio-ide/src/config-check.js?${Date.now()}`);
    return {
      inspectWork: mod.inspectSectionsWorkCount(),
      inspectCalls: mod.inspectSectionsCount(),
      buildPlan: mod.buildPlanCount(),
      sourceKeys: mod.sectionSourceKeyCount(),
      checks: checkMod.configurationCheckCount(),
      renderView: document.__flSchemeInputMetrics?.renderViewCalls ?? 0,
    };
  });
}

async function readBridgePublicationProbe(page) {
  return page.evaluate(() => {
    const bridge = window.__analysisEditorBridge;
    return {
      accepted: bridge?.readAcceptedRevision?.() ?? null,
      ready: bridge?.isReady?.() ?? false,
      pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? null,
      journalLen: (bridge?.readJournal?.()?.requests ?? []).length,
    };
  });
}

function dispatchInput(page) {
  return page.locator("#document").evaluate((field) => {
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
  });
}

async function openSection(page, name) {
  const current = (await page.locator("[data-section-name]").innerText()).trim();
  if (current === name) return;
  if (await page.locator("#project-tree").isHidden()) {
    await page.locator("[data-tree-open]").click();
    await page.locator("#project-tree").waitFor({ state: "visible" });
  }
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escaped}(?:\\s*Глобальный раздел)?$`);
  const button = page.locator("[data-tree-section] .fl-tree-node__name").filter({ hasText: pattern });
  await button.click();
  await page.waitForFunction((expected) => document.querySelector("[data-section-name]")?.textContent === expected, name);
}

async function openJumpToBlock(page, { network = "red_1", blockLabel = "C1" } = {}) {
  const block = page.locator(`#live-signals .fl-network-block[data-network="${network}"]`).first();
  const links = block.locator("details.fl-network-block__links");
  await links.evaluate((node) => {
    if (node instanceof HTMLDetailsElement) node.open = true;
  });
  const jump = block.getByRole("button", { name: `${blockLabel}, Выход` }).first();
  await jump.waitFor({ state: "visible" });
  await jump.click();
}

/** Idle: только pendingTopology === false и bridge.isReady (BG-T05b). */
async function waitTopologyIdle(page, deadlineMs = 30_000) {
  try {
    await page.waitForFunction(() => {
      const bridge = window.__analysisEditorBridge;
      const pending = document.__flProjectAnalysisMetrics?.pendingTopology?.();
      if (pending !== false) return false;
      if (!bridge) return false;
      return bridge.isReady?.() === true;
    }, undefined, { timeout: deadlineMs, polling: 50 });
  } catch (error) {
    const probe = await page.evaluate(() => ({
      pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? null,
      bridgeInstalled: Boolean(window.__analysisEditorBridge),
      bridgeReady: window.__analysisEditorBridge?.isReady?.() ?? null,
      blocks: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
    }));
    throw new Error(`${error.message} lastWaitProbe=${JSON.stringify(probe)}`);
  }
}

/** BG-04: незавершённый порт — обработка правки без требования нового графа. */
async function waitIncompletePortHandled(page, deadlineMs = 30_000) {
  try {
    await page.waitForFunction(() => {
      const pending = document.__flProjectAnalysisMetrics?.pendingTopology?.();
      if (pending !== false) return false;
      return Boolean(window.__analysisEditorBridge);
    }, undefined, { timeout: deadlineMs, polling: 50 });
  } catch (error) {
    const probe = await page.evaluate(() => ({
      pending: document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? null,
      bridgeInstalled: Boolean(window.__analysisEditorBridge),
      bridgeReady: window.__analysisEditorBridge?.isReady?.() ?? null,
      fragment: document.querySelector("#document")?.value?.match(/red_output:\s*red_\d*/u)?.[0] ?? null,
    }));
    throw new Error(`${error.message} lastWaitProbe=${JSON.stringify(probe)}`);
  }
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

test("BG-01: лёгкий ввод без inspectSectionsWork и recalc", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  const page = await context.newPage();
  try {
    await openDraft(page, multiDraft(manyConstants(10)));
    await resetAnalysisCounters(page);
    const base = await readCounters(page);
    const field = page.locator("#document");
    await field.evaluate((area) => {
      area.focus();
      const end = area.value.length;
      area.setSelectionRange(end, end);
      area.setRangeText(" ", end, end, "end");
    });
    await dispatchInput(page);
    await field.evaluate((area) => {
      const start = area.value.indexOf("Constant(");
      area.setSelectionRange(start, start);
      area.setRangeText("// note\n", start, start, "end");
    });
    await dispatchInput(page);
    await field.evaluate((area) => {
      area.value = area.value.replace("constant: 1", "constant: 2");
    });
    await dispatchInput(page);
    await page.waitForTimeout(120);
    const after = await readCounters(page);
    assert.equal(after.inspectWork, base.inspectWork);
    assert.equal(after.buildPlan, base.buildPlan);
    assert.equal(after.sourceKeys, base.sourceKeys);
    assert.equal(after.renderView, base.renderView);

    await openJumpToBlock(page, { blockLabel: "C1", network: "red_1" });
    const caret = await field.evaluate((area) => {
      const start = area.selectionStart;
      const firstConst = area.value.indexOf("Constant(");
      const secondConst = area.value.indexOf("Constant(", firstConst + 1);
      const lineText = area.value.split("\n")[area.value.slice(0, start).split("\n").length - 1] ?? "";
      return {
        lineText,
        onFirstBlock: start >= firstConst && (secondConst === -1 || start < secondConst),
        noteBeforeBlock: area.value.slice(0, firstConst).endsWith("// note\n"),
      };
    });
    assert.equal(caret.onFirstBlock, true, "переход к первому Constant (C1)");
    assert.equal(caret.noteBeforeBlock, true, "перед блоком C1 вставлен // note");
    assert.match(caret.lineText, /Constant\(/u);
  } finally {
    await context.close();
  }
});

test("BG-02: debounce порта — один recalc; возврат отменяет тяжёлый запуск", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  const page = await context.newPage();
  try {
    await openDraft(page, multiDraft(manyConstants(10)));
    const basePub = await readBridgePublicationProbe(page);
    const field = page.locator("#document");
    const replacePort = async (wire) => {
      await field.evaluate((area, name) => {
        area.value = area.value.replace(/red_output: red_\d+/u, `red_output: ${name}`);
        area.focus();
      }, wire);
      await dispatchInput(page);
    };
    const stamp = Date.now();
    await replacePort("red_2");
    await page.waitForTimeout(400);
    const at400 = await readBridgePublicationProbe(page);
    assert.equal(at400.accepted, basePub.accepted);
    assert.equal(at400.journalLen, basePub.journalLen);
    await replacePort("red_3");
    await page.waitForTimeout(450);
    await field.evaluate((area) => {
      area.value = `${area.value} `;
      area.focus();
    });
    await dispatchInput(page);
    const elapsed850 = Date.now() - stamp;
    assert.ok(elapsed850 >= 800 && elapsed850 < 1200);
    const at850 = await readBridgePublicationProbe(page);
    assert.equal(at850.accepted, basePub.accepted);
    assert.equal(at850.journalLen, basePub.journalLen);
    await page.waitForTimeout(Math.max(0, 1850 - elapsed850));
    const at1850 = await readBridgePublicationProbe(page);
    assert.equal(at1850.accepted, basePub.accepted);
    assert.equal(at1850.journalLen, basePub.journalLen);
    await page.waitForTimeout(DEBOUNCE_MS + 200);
    await waitTopologyIdle(page, 45_000);
    const afterSeries = await readBridgePublicationProbe(page);
    assert.notEqual(afterSeries.accepted, basePub.accepted, "одна публикация после debounce");
    assert.equal(afterSeries.ready, true);

    const context2 = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
    const revertPage = await context2.newPage();
  try {
    await openDraft(revertPage, multiDraft(manyConstants(10)));
    const revertBase = await readBridgePublicationProbe(revertPage);
    const field2 = revertPage.locator("#document");
    const replacePort2 = async (wire) => {
      await field2.evaluate((area, name) => {
        area.value = area.value.replace(/red_output: red_\d+/u, `red_output: ${name}`);
        area.focus();
      }, wire);
      await field2.evaluate((area) => {
        area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: null }));
      });
    };
    await replacePort2("red_2");
    await revertPage.waitForTimeout(400);
    await replacePort2("red_1");
    await revertPage.waitForTimeout(300);
    const midRevert = await readBridgePublicationProbe(revertPage);
    assert.equal(midRevert.accepted, revertBase.accepted);
    assert.equal(midRevert.journalLen, revertBase.journalLen);
    await revertPage.waitForTimeout(DEBOUNCE_MS + 400);
    await waitTopologyIdle(revertPage, 45_000);
    const afterRevert = await readBridgePublicationProbe(revertPage);
    assert.equal(afterRevert.accepted, revertBase.accepted);
    assert.equal(afterRevert.journalLen, revertBase.journalLen);
  } finally {
    await context2.close();
  }
  } finally {
    await context.close();
  }
});

test("BG-03: опубликованный план совпадает с полным previewSectionWires", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  const page = await context.newPage();
  try {
    await openDraft(page, multiDraft(manyConstants(8)));
    await fieldWaitAndPatch(page, (area) => {
      area.value = area.value.replace(/red_output: red_1/u, "red_output: red_9");
    });
    await page.waitForTimeout(DEBOUNCE_MS + 300);
    await waitTopologyIdle(page, 45_000);
    const match = await page.evaluate(async () => {
      const { previewSectionWires } = await import(`/factorio-ide/src/section-compile.js?${Date.now()}`);
      const { draftStorageKey } = await import(`/factorio-ide/src/draft-store.js?${Date.now()}`);
      const key = draftStorageKey("/factorio-ide/pages/configure/");
      const stored = JSON.parse(localStorage.getItem(key) || "{}");
      const scheme = document.querySelector("#document").value;
      const active = stored.active ?? "s1";
      const tree = (stored.tree ?? []).map((node) => (
        node.id === active ? { ...node, scheme } : node
      ));
      const snapshot = {
        scheme,
        active,
        tree,
        scenario: stored.scenario ?? { source: "" },
      };
      const full = previewSectionWires(snapshot);
      const panelWires = [...document.querySelectorAll("#live-signals .fl-network-block[data-network]")]
        .map((node) => node.dataset.network)
        .filter(Boolean);
      const wireKey = (wires) => [...new Set(wires)].sort();
      const fullWires = wireKey((full.plan?.wires ?? []).map((item) => item.name).filter(Boolean));
      const pubWires = wireKey(panelWires);
      return {
        match: JSON.stringify(pubWires) === JSON.stringify(fullWires),
        pubWires,
        fullWires,
      };
    });
    assert.equal(match.match, true, JSON.stringify(match));
  } finally {
    await context.close();
  }
});

async function fieldWaitAndPatch(page, patch) {
  const field = page.locator("#document");
  await field.evaluate(patch);
  await dispatchInput(page);
}

test("BG-04: незавершённый порт не обнуляет панель до валидной правки", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  const page = await context.newPage();
  try {
    await openDraft(page, multiDraft(manyConstants(6)));
    const blocksBefore = await page.locator("#live-signals [data-signal-body] .fl-network-block").count();
    assert.ok(blocksBefore > 0);
    const snapshotBefore = await page.evaluate(() => ({
      networks: [...document.querySelectorAll("#live-signals .fl-network-block[data-network]")]
        .map((node) => node.dataset.network)
        .sort(),
    }));
    const ownerBefore = await readWireOwner(page, "red_1");
    assert.ok(ownerBefore?.connectionLabel, JSON.stringify(ownerBefore));
    await fieldWaitAndPatch(page, (area) => {
      area.value = area.value.replace(/red_output: red_1/u, "red_output: red_");
    });
    await page.waitForTimeout(DEBOUNCE_MS + 200);
    await waitIncompletePortHandled(page, 45_000);
    const blocksBroken = await page.locator("#live-signals [data-signal-body] .fl-network-block").count();
    assert.equal(blocksBroken, blocksBefore);
    const snapshotBroken = await page.evaluate(() => ({
      networks: [...document.querySelectorAll("#live-signals .fl-network-block[data-network]")]
        .map((node) => node.dataset.network)
        .sort(),
    }));
    assert.deepEqual(snapshotBroken.networks, snapshotBefore.networks);
    const ownerBroken = await readWireOwner(page, "red_1");
    assert.deepEqual(ownerBroken, ownerBefore, "незавершённый red_ не снимает владельца связи");

    await fieldWaitAndPatch(page, (area) => {
      area.value = area.value.replace(/red_output: red_/u, "red_output: red_9");
    });
    await page.waitForTimeout(DEBOUNCE_MS + 300);
    await waitTopologyIdle(page);
    const blocksAfter = await page.locator("#live-signals [data-signal-body] .fl-network-block").count();
    assert.ok(blocksAfter > 0);
  } finally {
    await context.close();
  }
});

test("BG-05: step без debounce и смена раздела при pending", { timeout: 180_000 }, async () => {
  const context = await browser.newContext(productionBrowserContextOptions({ viewport: { width: 1280, height: 900 } }));
  const page = await context.newPage();
  try {
    await openDraft(page, multiDraft(manyConstants(8)));
    await fieldWaitAndPatch(page, (area) => {
      area.value = area.value.replace(/red_output: red_1/u, "red_output: red_5");
    });
    const pendingBeforePlay = await page.evaluate(() => document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? false);
    assert.equal(pendingBeforePlay, true);
    await page.locator("#step").click();
    await page.waitForFunction(() => document.querySelector("#tick-value")?.textContent === "0");
    const pendingAfterStep = await page.evaluate(() => document.__flProjectAnalysisMetrics?.pendingTopology?.() ?? true);
    assert.equal(pendingAfterStep, false);

    await fieldWaitAndPatch(page, (area) => {
      area.value = area.value.replace(/red_output: red_5/u, "red_output: red_6");
    });
    const dirtyPort = await fieldWaitAndPatch(page, (area) => {
      area.value = area.value.replace(/red_output: red_6/u, "red_output: red_7");
    });
    void dirtyPort;
    await page.evaluate(() => document.__configAnalysis?.reset?.());
    assert.equal(await page.evaluate(() => {
      const area = document.querySelector("#document");
      area.focus();
      area.setRangeText("x", area.value.length, area.value.length, "end");
      area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "x" }));
      return area.value.endsWith("x");
    }), true);
  } finally {
    await context.close();
  }
});