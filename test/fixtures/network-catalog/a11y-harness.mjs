/** Структура документа и клавиатура превью network-connections (CAT-04.02, подмножество ui/tests/check.mjs). */

import assert from "node:assert/strict";
import { CATALOG_PREVIEW_ID } from "./expected.mjs";

export async function checkCatalogDocumentStructure(page) {
  const problem = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
    const broken = [];
    for (const attribute of ["for", "aria-labelledby", "aria-describedby", "aria-controls"]) {
      document.querySelectorAll(`[${attribute}]`).forEach((element) => {
        for (const id of element.getAttribute(attribute).split(/\s+/)) {
          if (id && !document.getElementById(id)) broken.push(`${attribute}=${id}`);
        }
      });
    }
    return {
      duplicates,
      broken,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  assert.deepEqual(problem, {
    duplicates: [],
    broken: [],
    overflow: false,
  });
}

export async function assertCatalogNetworkPanelSingleton(page) {
  const counts = await page.evaluate((previewId) => {
    const root = document.getElementById(previewId);
    return {
      panels: root?.querySelectorAll(".fl-network-panel").length ?? 0,
      legacyDemo: root?.querySelectorAll(".fl-network-block-demo").length ?? 0,
    };
  }, CATALOG_PREVIEW_ID);
  assert.equal(counts.panels, 1);
  assert.equal(counts.legacyDemo, 0);
}

export async function exerciseCatalogStandKeyboard(page) {
  const preview = `#${CATALOG_PREVIEW_ID}`;
  const emptyFixture = page.locator(`${preview} [data-network-catalog-fixture="empty"]`);
  await emptyFixture.waitFor({ state: "visible" });
  await emptyFixture.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => {
    const probe = window.__flNetworkCatalogTest?.readProbe?.();
    return probe?.fixtureName === "empty" && probe?.pending === false;
  }, undefined, { timeout: 60_000 });

  const summary = page.locator(`${preview} .fl-network-panel details.fl-network-block__links summary`).first();
  if (await summary.count() === 0) return;
  await summary.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => {
    const panel = document.querySelector("#network-connections-preview .fl-network-panel");
    const links = panel?.querySelector("details.fl-network-block__links");
    return Boolean(links?.open);
  }, undefined, { timeout: 30_000 });

  const toggle = page.locator(`${preview} [data-signal-disclosure]`).first();
  if (await toggle.count() === 0) return;
  await toggle.focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => {
    const panel = document.querySelector("#network-connections-preview .fl-network-panel");
    const node = panel?.querySelector("[data-signal-disclosure]");
    return node?.getAttribute("aria-expanded") === "true";
  }, undefined, { timeout: 30_000 });
}