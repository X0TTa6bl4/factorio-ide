/** Playwright-хелперы для живого стенда каталога network-connections-preview. */

import {
  CATALOG_PAGE_PATH,
  CATALOG_PREVIEW_ID,
  CATALOG_SIBLING_PREVIEW_ID,
} from "./expected.mjs";

export function installCatalogGuards(page) {
  return page.addInitScript(() => {
    const log = [];
    window.__flCatalogForbiddenLog = log;
    const NativeWorker = window.Worker;
    if (NativeWorker) {
      window.Worker = function workerGuard(...args) {
        log.push({ kind: "worker", detail: String(args[0] ?? "") });
        return new NativeWorker(...args);
      };
      window.Worker.prototype = NativeWorker.prototype;
    }
    const open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function guardedOpen(method, url, ...rest) {
      const text = String(url ?? "");
      if (/(?:worker|topology|analysis|\/api\/project|simulation)/i.test(text)) {
        log.push({ kind: "xhr", detail: text });
      }
      return open.call(this, method, url, ...rest);
    };
    if (!window.__flCatalogDocumentToken) {
      window.__flCatalogDocumentToken = crypto.randomUUID();
    }
  });
}

export function trackPageErrors(page, bucket) {
  page.on("pageerror", (error) => bucket.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) bucket.push(`${response.status()} ${response.url()}`);
  });
}

export async function openCatalogPreview(context) {
  const page = await context.newPage();
  const errors = [];
  trackPageErrors(page, errors);
  await installCatalogGuards(page);
  await page.goto(`http://127.0.0.1:${context.__flPort}${CATALOG_PAGE_PATH}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.dataset.uiReady === "true", undefined, { timeout: 120_000 });
  const preview = page.locator(`#${CATALOG_PREVIEW_ID}`);
  await preview.waitFor({ state: "visible", timeout: 60_000 });
  await page.waitForFunction(() => document.getElementById("network-connections-preview")?.dataset?.loaded === "true");
  await catalogStandReady(page);
  return { page, errors };
}

export async function catalogStandReady(page) {
  await page.waitForFunction(() => {
    const probe = window.__flNetworkCatalogTest;
    return probe && probe.ready === true;
  }, undefined, { timeout: 60_000 });
  await page.waitForSelector(`#${CATALOG_PREVIEW_ID} .fl-network-panel`, { timeout: 60_000 });
}

export async function selectCatalogFixture(page, name) {
  const button = page.locator(
    `#${CATALOG_PREVIEW_ID} [data-network-catalog-fixture="${name}"]`,
  );
  await button.waitFor({ state: "visible", timeout: 30_000 });
  await button.click();
  await page.waitForFunction((fixtureName) => {
    const probe = window.__flNetworkCatalogTest?.readProbe?.();
    return probe?.fixtureName === fixtureName && probe?.pending === false;
  }, name, { timeout: 60_000 });
}

export async function readCatalogProbe(page) {
  return page.evaluate(() => window.__flNetworkCatalogTest.readProbe());
}

export async function readCatalogStandStatus(page) {
  return page.evaluate(() => window.__flNetworkCatalogTest.readStandStatus());
}

export async function readForbiddenCatalogRequests(page) {
  return page.evaluate(() => {
    const fromProbe = window.__flNetworkCatalogTest?.readForbiddenRequests?.() ?? [];
    const fromGuard = window.__flCatalogForbiddenLog ?? [];
    return [...fromGuard, ...fromProbe];
  });
}

export async function readCatalogDocumentToken(page) {
  return page.evaluate(() => window.__flCatalogDocumentToken ?? null);
}

export async function readCatalogPanelCounts(page) {
  return page.evaluate(() => {
    const root = document.querySelector("#network-connections-preview .fl-network-panel");
    if (!root) return null;
    return {
      groups: root.querySelectorAll(".fl-network-panel__group").length,
      localBlocks: root.querySelectorAll(
        ".fl-network-panel__group-body[data-signal-body='local'] .fl-network-block",
      ).length,
      globalBlocks: root.querySelectorAll(
        ".fl-network-panel__group-body[data-signal-body='global'] .fl-network-block",
      ).length,
      connections: root.querySelectorAll(".fl-network-panel__connections li").length,
      signals: root.querySelectorAll(".fl-network-block__signal, .fl-network-block__signal-flat").length,
      emptyPlaceholders: root.querySelectorAll(".fl-network-block__empty").length,
      firstValue: (root.querySelector(
        ".fl-live-signals__value, .fl-network-block__signal strong, .fl-network-block__signal-flat strong",
      )?.textContent ?? "").trim(),
      previewUsesLegacyDemo: Boolean(
        document.querySelector("#network-connections-preview .fl-network-block-demo"),
      ),
    };
  });
}

export async function openCatalogDisclosures(page) {
  const panel = page.locator(`#${CATALOG_PREVIEW_ID} .fl-network-panel`);
  const links = panel.locator(".fl-network-block").first().locator("details.fl-network-block__links");
  await links.locator("summary").click();
  const signal = panel.locator("[data-signal-disclosure]").first();
  await signal.click();
  return { links, signal };
}

export async function readCatalogDisclosureProbe(page) {
  return page.evaluate(() => {
    const panel = document.querySelector("#network-connections-preview .fl-network-panel");
    const links = panel?.querySelector("details.fl-network-block__links");
    const signal = panel?.querySelector("[data-signal-disclosure]");
    return {
      linksOpen: Boolean(links?.open),
      signalExpanded: signal?.getAttribute("aria-expanded") === "true",
    };
  });
}

export async function injectCatalogPatch(page, patchEnvelope) {
  return page.evaluate(
    (patch) => window.__flNetworkCatalogTest.injectPatch(patch),
    patchEnvelope,
  );
}

export async function prepareCatalogPatchBaseline(page, snapshot) {
  return page.evaluate(
    (snap) => window.__flNetworkCatalogTest.preparePatchBaseline(snap),
    snapshot,
  );
}

export async function setCatalogViewport(page, viewport) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
}

export async function openCatalogOverviewInteractions(page) {
  const panel = page.locator(`#${CATALOG_PREVIEW_ID} .fl-network-panel`);
  const links = panel.locator(".fl-network-block[data-network='green_1'] details.fl-network-block__links").first();
  await links.locator("summary").click();
  const toggle = panel.locator("[data-signal-disclosure]").first();
  await toggle.click();
  const sourceJump = panel.locator("[data-source-jump]").first();
  await sourceJump.focus();
  await page.evaluate(() => {
    const scroller = document.querySelector("#network-connections-preview .fl-network-panel__scroll");
    if (scroller) scroller.scrollTop = 56;
  });
}

export async function readCatalogUiProbe(page) {
  return page.evaluate(() => window.__flNetworkCatalogTest.readUiProbe());
}

export async function catalogRememberAnchors(page, keys) {
  await page.evaluate((anchorKeys) => window.__flNetworkCatalogTest.rememberAnchors(anchorKeys), keys);
}

export async function catalogAnchorsAlive(page, keys) {
  return page.evaluate((anchorKeys) => window.__flNetworkCatalogTest.anchorsAlive(anchorKeys), keys);
}

export async function applyCatalogOneValuePatch(page) {
  return page.evaluate(() => window.__flNetworkCatalogTest.applyOneValuePatch());
}

export async function applyCatalogFullRefresh(page) {
  return page.evaluate(() => window.__flNetworkCatalogTest.applyFullRefresh());
}

export async function applyCatalogDeleteActiveContribution(page) {
  return page.evaluate(() => window.__flNetworkCatalogTest.deleteActiveContribution());
}

export async function clickCatalogStandCommand(page, command) {
  const button = page.locator(
    `#${CATALOG_PREVIEW_ID} [data-network-catalog-command="${command}"]`,
  );
  await button.waitFor({ state: "visible", timeout: 30_000 });
  await button.click();
}

export async function focusCatalogExternalControl(page) {
  const target = page.locator(`#${CATALOG_PREVIEW_ID} [data-network-catalog-external-focus]`);
  await target.waitFor({ state: "visible", timeout: 30_000 });
  await target.focus();
}

export async function readCatalogNavigateJournal(page) {
  return page.evaluate(() => window.__flNetworkCatalogTest.readNavigateJournal());
}

export async function readCatalogLayoutJournal(page) {
  return page.evaluate(() => window.__flNetworkCatalogTest.readLayoutJournal());
}

export async function readCatalogJournalLines(page) {
  return page.evaluate((previewId) => [
    ...document.querySelectorAll(`#${previewId} [data-network-catalog-journal-entry]`),
  ].map((node) => node.textContent ?? ""), CATALOG_PREVIEW_ID);
}

export async function fillCatalogJournalLabel(page, text) {
  const input = page.locator(`#${CATALOG_PREVIEW_ID} [data-network-catalog-journal-label]`);
  await input.waitFor({ state: "visible", timeout: 30_000 });
  await input.fill(text);
}

export async function clearCatalogJournalViaStand(page) {
  await clickCatalogStandCommand(page, "clear-journal");
}

export async function resetCatalogStand(page) {
  await clickCatalogStandCommand(page, "reset");
}

export async function toggleCatalogGlobalGroup(page) {
  await page.locator(`#${CATALOG_PREVIEW_ID} #nw-group-global`).click();
}

export async function openCatalogDualBindingLinks(page) {
  const panel = page.locator(`#${CATALOG_PREVIEW_ID} .fl-network-panel`);
  const links = panel.locator(".fl-network-block").first().locator("details.fl-network-block__links");
  await links.locator("summary").click();
}

export async function readNetworkPanelModuleUrl(page) {
  return page.evaluate(() => {
    if (typeof window.__flNetworkCatalogTest?.readNetworkPanelModuleUrl === "function") {
      return window.__flNetworkCatalogTest.readNetworkPanelModuleUrl();
    }
    return null;
  });
}

export async function destroyCatalogStand(page) {
  return page.evaluate(() => {
    if (typeof window.__flNetworkCatalogTest?.destroyStand !== "function") {
      return { ok: false, reason: "missing-destroyStand" };
    }
    return window.__flNetworkCatalogTest.destroyStand();
  });
}

export async function remountCatalogStand(page) {
  return page.evaluate(() => {
    if (typeof window.__flNetworkCatalogTest?.remountStand !== "function") {
      return { ok: false, reason: "missing-remountStand" };
    }
    return window.__flNetworkCatalogTest.remountStand();
  });
}

export async function readCatalogStandLifecycle(page) {
  return page.evaluate(() => {
    const api = window.__flNetworkCatalogTest;
    if (typeof api?.readStandLifecycle !== "function") {
      return null;
    }
    return api.readStandLifecycle();
  });
}

export async function navigateCatalogHash(page, hash, port) {
  const fragment = hash.startsWith("#") ? hash : `#${hash}`;
  await page.goto(`http://127.0.0.1:${port}/ui/index.html${fragment}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.dataset.uiReady === "true", undefined, { timeout: 120_000 });
}

export async function waitCatalogPreviewLoaded(page, previewId = CATALOG_PREVIEW_ID) {
  await page.waitForSelector(`#${previewId}`, { state: "visible", timeout: 60_000 });
  await page.waitForFunction((id) => document.getElementById(id)?.dataset?.loaded === "true", previewId, {
    timeout: 60_000,
  });
}

export async function readCatalogPanelInstanceCount(page) {
  return page.evaluate((previewId) => (
    document.querySelectorAll(`#${previewId} .fl-network-panel`).length
  ), CATALOG_PREVIEW_ID);
}

export async function openCatalogSiblingDemo(page, port) {
  await navigateCatalogHash(page, CATALOG_SIBLING_PREVIEW_ID, port);
  await waitCatalogPreviewLoaded(page, CATALOG_SIBLING_PREVIEW_ID);
}