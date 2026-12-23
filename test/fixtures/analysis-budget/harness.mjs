import {
  appendSpace,
  dispatchDocumentInput,
  manyConstants,
  multiDraft,
  openDraftPage,
  productionDraftContext,
  replaceFirstPort,
} from "../analysis-draft/harness.mjs";
import { installWorkerMessageProbe } from "../analysis-worker/harness.mjs";
import { waitEditorTopologyPublished } from "../../browser/analysis-topology-readiness.mjs";
import { installBudgetObserve } from "./metrics.mjs";

export {
  appendSpace,
  manyConstants,
  multiDraft,
  openDraftPage,
  productionDraftContext,
  replaceFirstPort,
  dispatchDocumentInput,
  installWorkerMessageProbe,
  waitEditorTopologyPublished,
  installBudgetObserve,
};

export {
  expectedCanonicalKeysAfterPortG,
  expectedCanonicalKeysG,
  projectBImport,
  projectD,
  projectG,
  projectT,
} from "./projects.mjs";

export async function moveCaret(page) {
  await page.locator("#document").evaluate((area) => {
    const start = area.value.indexOf("Constant(");
    area.focus();
    area.setSelectionRange(start + 2, start + 5);
  });
}

export async function triggerRenderRead(page) {
  return page.evaluate(async () => {
    const beforeRender = document.__flSchemeInputMetrics?.renderViewCalls ?? 0;
    const beforeChrome = document.__flSchemeInputMetrics?.runChromeCalls ?? 0;
    const block = document.querySelector('#live-signals .fl-network-block[data-network="red_1"]');
    if (block) {
      const details = block.querySelector("details.fl-network-block__links");
      if (details instanceof HTMLDetailsElement) details.open = true;
      const jump = block.querySelector("button[data-connection-jump]");
      jump?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    }
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const afterRender = document.__flSchemeInputMetrics?.renderViewCalls ?? 0;
    const afterChrome = document.__flSchemeInputMetrics?.runChromeCalls ?? 0;
    return {
      renderViewCalls: afterRender,
      runChromeCalls: afterChrome,
      delta: afterRender - beforeRender,
      chromeDelta: afterChrome - beforeChrome,
    };
  });
}

export async function openJumpToBlock(page, { network = "red_1", blockLabel = "C1" } = {}) {
  const block = page.locator(`#live-signals .fl-network-block[data-network="${network}"]`).first();
  const links = block.locator("details.fl-network-block__links");
  await links.evaluate((node) => {
    if (node instanceof HTMLDetailsElement) node.open = true;
  });
  const jump = block.getByRole("button", { name: `${blockLabel}, Выход` }).first();
  await jump.waitFor({ state: "visible" });
  await jump.click();
}

export async function switchProjectSection(page, sectionId) {
  await page.locator(`[data-tree-section="${sectionId}"]`).click();
  await page.waitForFunction((id) => (
    document.querySelector("#document")?.dataset?.sectionId === id
    || document.querySelector("[data-tree-section][aria-current='true']")?.getAttribute("data-tree-section") === id
  ), sectionId, { timeout: 15_000 });
}

export async function applyStructuralWireEdit(page, wire) {
  await replaceFirstPort(page, wire);
}

export async function insertSpaceBeforeConstant(page, constantName = "c1") {
  return page.locator("#document").evaluate((area, name) => {
    const needle = `constant ${name} `;
    const index = area.value.indexOf(needle);
    if (index < 0) {
      throw new Error(`нет объявления ${name}`);
    }
    area.focus();
    area.setSelectionRange(index, index);
    area.setRangeText(" ", index, index, "end");
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: " " }));
    return { start: index, text: area.value, selectionStart: index + 1 };
  }, constantName);
}

export async function readAcceptedPublication(page) {
  return page.evaluate(() => ({
    accepted: window.__analysisEditorBridge?.readAcceptedRevision?.() ?? null,
    ready: window.__analysisEditorBridge?.isReady?.() ?? false,
    documentState: document.querySelector("#document-state")?.textContent ?? "",
    scheme: document.querySelector("#document")?.value ?? "",
  }));
}

export async function readPanelNetworkNames(page) {
  return page.evaluate(() => (
    [...document.querySelectorAll("#live-signals .fl-network-block[data-network]")]
      .map((node) => node.getAttribute("data-network"))
      .filter(Boolean)
  ));
}

export async function readChannelTotal(page, network, signal = "signal-A") {
  return page.evaluate(({ net, sig }) => {
    const block = document.querySelector(`#live-signals .fl-network-block[data-network="${net}"]`);
    const row = block?.querySelector(`[data-signal="${sig}"], [data-channel="${sig}"]`);
    const text = row?.textContent ?? block?.textContent ?? "";
    return { text, tick: document.querySelector("#tick-value")?.textContent ?? null };
  }, { net: network, sig: signal });
}

/** Шаг из покоя → тик 0, затем одиночный шаг → тик 1 (CUT-06 J). */
export async function triggerPulseStepToTick1(page) {
  await page.locator("#step").click();
  await page.waitForFunction(
    () => document.querySelector("#tick-value")?.textContent === "0"
      && document.querySelector("#tick-value")?.dataset.current === "true",
    undefined,
    { timeout: 60_000 },
  );
  const tick0 = await readChannelTotal(page, "green_1");
  await page.locator("#step").click();
  await page.waitForFunction(
    () => document.querySelector("#tick-value")?.textContent === "1",
    undefined,
    { timeout: 60_000 },
  );
  const tick1 = await readChannelTotal(page, "green_1");
  return { tick0, tick1 };
}

export async function applyRetypeActiveToGlobal(page) {
  if (await page.locator("#project-tree").isHidden()) {
    await page.locator("[data-tree-open]").click();
    await page.locator("#project-tree").waitFor({ state: "visible" });
  }
  await page.locator("[data-tree-section][aria-current='true']").locator("xpath=ancestor::li[@data-tree-node][1]").locator("[data-tree-menu]").click();
  await page.locator("#tree-row-menu [data-tree-action='retype']").click();
  await page.locator("#tree-type-apply").click();
}

/** Штатный тик симуляции на странице configure (совместимость). */
export async function triggerStandardSimulationTick(page) {
  return triggerPulseStepToTick1(page);
}