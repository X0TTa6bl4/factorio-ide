/** Хелперы Playwright для изолированного виджета «Сети». */

import { ISOLATED_HOST_PATH } from "./expected.mjs";

export function trackPageErrors(page, bucket) {
  page.on("pageerror", (error) => bucket.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) bucket.push(`${response.status()} ${response.url()}`);
  });
}

export async function openIsolatedHost(context, viewport) {
  const page = await context.newPage();
  const errors = [];
  trackPageErrors(page, errors);
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.goto(`http://127.0.0.1:${context.__flPort}${ISOLATED_HOST_PATH}`);
  await page.waitForFunction(() => document.documentElement.dataset.networkWidgetHostReady === "true");
  return { page, errors };
}

export async function mountSnapshot(page, snapshot, options) {
  return page.evaluate(
    async ({ snap, opts }) => window.__flNetworkWidgetTest.mount(snap, opts),
    { snap: snapshot, opts: options ?? {} },
  );
}

export async function applySnapshot(page, snapshot, options) {
  return page.evaluate(
    async ({ snap, opts }) => window.__flNetworkWidgetTest.setData(snap, opts ?? {}),
    { snap: snapshot, opts: options ?? {} },
  );
}

export async function applyPatch(page, patchEnvelope, options = "primary") {
  const normalized = typeof options === "string" ? { instance: options } : options;
  return page.evaluate(
    async ({ patch, opts }) => window.__flNetworkWidgetTest.patch(patch, opts.instance ?? "primary", opts),
    { patch: patchEnvelope, opts: normalized },
  );
}

export async function startMutationWatch(page) {
  await page.evaluate(() => window.__flNetworkWidgetTest.startMutationWatch());
}

export async function readMutationLog(page) {
  return page.evaluate(() => window.__flNetworkWidgetTest.readMutationLog());
}

export async function resetMutationLog(page) {
  await page.evaluate(() => window.__flNetworkWidgetTest.resetMutationLog());
}

export async function analyzeMutationBudget(page, targetSignalKey, targetNetworkLabel) {
  return page.evaluate(
    ({ key, label }) => window.__flNetworkWidgetTest.analyzeMutationBudget(key, label),
    { key: targetSignalKey, label: targetNetworkLabel },
  );
}

export async function resetDomBudgetMetrics(page, instance = "primary") {
  await page.evaluate((inst) => window.__flNetworkWidgetTest.resetDomBudgetMetrics(inst), instance);
}

export async function readDomBudgetMetrics(page, instance = "primary") {
  return page.evaluate((inst) => window.__flNetworkWidgetTest.readDomBudgetMetrics(inst), instance);
}

export async function readSignalValue(page, signalKey) {
  return page.evaluate((key) => window.__flNetworkWidgetTest.readSignalValue(key), signalKey);
}

export async function scrollThousandTarget(page, networkLabel) {
  const block = page.locator(
    `.fl-network-panel__group-body > .fl-network-block[data-network="${networkLabel}"]`,
  ).first();
  await block.scrollIntoViewIfNeeded();
  await block.locator("details.fl-network-block__links summary").click();
  const disclosure = block.locator("[data-signal-disclosure]");
  if (await disclosure.count()) {
    await disclosure.first().click();
    await disclosure.first().focus();
  } else {
    await block.locator(".fl-network-block__signal-flat, .fl-network-block__signal").first().focus();
  }
  await page.evaluate(() => {
    const scroller = document.querySelector(".fl-network-panel__scroll");
    if (scroller) scroller.scrollTop = Math.max(scroller.scrollTop, 48);
  });
}

export async function rememberAnchors(page, keys) {
  await page.evaluate((anchorKeys) => window.__flNetworkWidgetTest.rememberAnchors(anchorKeys), keys);
}

export async function anchorsAlive(page, keys) {
  return page.evaluate((anchorKeys) => window.__flNetworkWidgetTest.anchorsAlive(anchorKeys), keys);
}

export async function readUiProbe(page) {
  return page.evaluate(() => window.__flNetworkWidgetTest.readUiProbe());
}

export async function readFilterProbe(page) {
  return page.evaluate(() => window.__flNetworkWidgetTest.readFilterProbe());
}

export async function fillNetworkFilter(page, value) {
  await page.evaluate((text) => {
    const input = document.querySelector("#network-widget-host .fl-input");
    if (!input) throw new Error("filter-input-missing");
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

export async function clearNetworkFilter(page) {
  await fillNetworkFilter(page, "");
}

export async function focusFilter(page, instance = "primary") {
  await page.evaluate((inst) => window.__flNetworkWidgetTest.focusFilter(inst), instance);
}

export async function focusExternalWorkspace(page) {
  await page.evaluate(() => window.__flNetworkWidgetTest.focusExternal());
}

export async function focusSignalDisclosure(page, signalKey) {
  await page.evaluate((key) => {
    const row = window.__flNetworkWidgetTest.findBySignalKey(key);
    const toggle = row?.querySelector("[data-signal-disclosure]");
    toggle?.focus();
  }, signalKey);
}

export async function startFocusinWatch(page, instance = "primary") {
  await page.evaluate((inst) => window.__flNetworkWidgetTest.startFocusinWatch(inst), instance);
}

export async function stopFocusinWatch(page) {
  await page.evaluate(() => window.__flNetworkWidgetTest.stopFocusinWatch());
}

export async function resetFocusinLog(page) {
  await page.evaluate(() => window.__flNetworkWidgetTest.resetFocusinLog());
}

export async function readFocusinLog(page) {
  return page.evaluate(() => window.__flNetworkWidgetTest.readFocusinLog());
}

export async function readDisclosureStates(page) {
  return page.evaluate(() => ({
    linksOpen: [...document.querySelectorAll(".fl-network-panel__group-body details.fl-network-block__links")].map(
      (node) => node.open,
    ),
    signalExpanded: [...document.querySelectorAll(".fl-network-panel__group-body [data-signal-disclosure]")].map(
      (node) => node.getAttribute("aria-expanded") === "true",
    ),
  }));
}

export async function readJournals(page, instance = "primary") {
  return page.evaluate(
    (inst) => window.__flNetworkWidgetTest.readJournals(inst),
    instance,
  );
}

export async function resetJournals(page, instance = "primary") {
  await page.evaluate((inst) => window.__flNetworkWidgetTest.resetJournals(inst), instance);
}

export async function destroyPanel(page, instance = "primary") {
  await page.evaluate((inst) => window.__flNetworkWidgetTest.destroyPanel(inst), instance);
}

export async function readPanelDomIds(page) {
  return page.evaluate(() => window.__flNetworkWidgetTest.readPanelDomIds());
}

export async function readPanelArtifacts(page, instance = "primary") {
  return page.evaluate(
    (inst) => window.__flNetworkWidgetTest.hasNoPanelArtifacts(inst),
    instance,
  );
}

export async function armDeferredNavigateProbe(page, instance = "primary") {
  return page.evaluate(
    (inst) => window.__flNetworkWidgetTest.armDeferredNavigateProbe(inst),
    instance,
  );
}

export async function panelReady(page) {
  return page.waitForFunction(() => {
    const host = document.querySelector("#network-widget-host");
    return host && host.querySelector("[data-network-panel='true']");
  }, undefined, { timeout: 15_000 });
}

export async function readLayoutProbe(page, networkName = "green_1") {
  return page.evaluate((name) => {
    const scroller = document.querySelector(".fl-network-panel__scroll");
    const panel = document.querySelector("[data-network-panel='true']");
    const block = document.querySelector(`.fl-network-block[data-network="${name}"]`);
    const links = block?.querySelector("details.fl-network-block__links");
    const signals = [...(block?.querySelectorAll(".fl-network-block__signal, .fl-network-block__signal-flat") ?? [])];
    const firstSignal = signals[0];
    const signalRects = signals.map((node) => {
      const rect = node.getBoundingClientRect();
      return { top: Math.round(rect.top), height: Math.round(rect.height) };
    });
    const linksRect = links ? links.getBoundingClientRect() : null;
    const firstSignalRect = firstSignal?.getBoundingClientRect();
    const doc = document.documentElement;
    const body = document.body;
    return {
      hasPanel: Boolean(panel),
      hasScroller: Boolean(scroller),
      scrollContainsBothGroups: Boolean(
        scroller?.querySelector("[data-network-group='global']")
        && scroller?.querySelector("[data-network-group='local']"),
      ),
      groupsOpen: [...document.querySelectorAll(".fl-network-panel__group")].map((node) => node.open),
      linksOpen: links?.open === true,
      signalOpenCount: [...document.querySelectorAll("[data-signal-disclosure][aria-expanded='true']")].length,
      firstSignalTop: firstSignalRect ? Math.round(firstSignalRect.top) : null,
      signalRects,
      linksBottom: linksRect ? Math.round(linksRect.bottom) : null,
      documentOverflow: doc.scrollWidth > doc.clientWidth + 1,
      bodyOverflow: body.scrollWidth > body.clientWidth + 1,
      scrollerFillsHost: scroller
        ? scroller.getBoundingClientRect().height >= document.getElementById("network-widget-host").clientHeight * 0.5
        : false,
    };
  }, networkName);
}