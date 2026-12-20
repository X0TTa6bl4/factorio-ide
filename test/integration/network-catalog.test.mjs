/** Integration: живой стенд каталога network-connections-preview (0008 CAT-01…CAT-04). */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { startServer } from "../../dev/server.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  CAT_01_FIXTURE_SEQUENCE,
  CAT_02_VIEWPORTS,
  CATALOG_PREVIEW_HASH,
  CATALOG_PREVIEW_ID,
  NETWORK_CATALOG_TEST_PATH,
  NETWORK_PANEL_MODULE_URL,
  RUNNER_AREA,
} from "../fixtures/network-catalog/expected.mjs";
import {
  assertCatalogNetworkPanelSingleton,
  checkCatalogDocumentStructure,
  exerciseCatalogStandKeyboard,
} from "../fixtures/network-catalog/a11y-harness.mjs";
import {
  canonicalImportFromCatalogStandSource,
  canonicalImportFromIsolated,
} from "../fixtures/network-catalog/import-oracle.mjs";
import {
  CAT03_JOURNAL_HTML_PROBE,
  expectedBindingInPayload,
  expectedBindingOutPayload,
  expectedDualBindingJournalLinesWithLabel,
  FIXTURE_SESSION,
  FIXTURE_SESSION_NEXT,
  overviewPresentationAfterReset,
  SIGNAL_KEY_NEIGHBOR,
  SIGNAL_KEY_PRIMARY,
} from "../fixtures/network-catalog/actions-oracle.mjs";
import {
  expectedDomCountsForFixture,
  overviewPresentationKeys,
} from "../fixtures/network-catalog/catalog-oracle.mjs";
import {
  catalogStandReady,
  applyCatalogDeleteActiveContribution,
  applyCatalogFullRefresh,
  applyCatalogOneValuePatch,
  catalogAnchorsAlive,
  catalogRememberAnchors,
  clearCatalogJournalViaStand,
  focusCatalogExternalControl,
  fillCatalogJournalLabel,
  injectCatalogPatch,
  openCatalogDisclosures,
  openCatalogDualBindingLinks,
  openCatalogOverviewInteractions,
  openCatalogPreview,
  prepareCatalogPatchBaseline,
  readCatalogDisclosureProbe,
  readCatalogDocumentToken,
  readCatalogJournalLines,
  readCatalogLayoutJournal,
  readCatalogNavigateJournal,
  readCatalogPanelCounts,
  readCatalogProbe,
  readCatalogStandStatus,
  readCatalogUiProbe,
  readForbiddenCatalogRequests,
  resetCatalogStand,
  selectCatalogFixture,
  setCatalogViewport,
  toggleCatalogGlobalGroup,
  clickCatalogStandCommand,
  destroyCatalogStand,
  navigateCatalogHash,
  openCatalogSiblingDemo,
  readCatalogPanelInstanceCount,
  readCatalogStandLifecycle,
  readNetworkPanelModuleUrl,
  remountCatalogStand,
  waitCatalogPreviewLoaded,
} from "../fixtures/network-catalog/harness.mjs";
import {
  invalidPatchBadSignalField,
  patchBaseGapAtV2,
  snapshotV2WithNavigation,
} from "../fixtures/network-widget/patch-oracle.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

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

function registryEntry(testPath) {
  const { entries } = loadProjectTestRegistry(repoRoot);
  return entries.find((entry) => entry.path === testPath);
}

async function browserContext() {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  context.__flPort = port;
  return context;
}

test("реестр 0002 — network-catalog.test.mjs в области network-panel, профиль browser", () => {
  const entry = registryEntry(NETWORK_CATALOG_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${NETWORK_CATALOG_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
  assert.equal(entry.executionProfile, "browser");
  assert.equal(entry.level, "integration");
});

test("CAT-01.01 — из overview выбрать empty, no-signals, zero-total, ten-by-ten, long-labels и вернуться", { timeout: 300_000 }, async () => {
  const context = await browserContext();
  const overviewKeys = overviewPresentationKeys();
  try {
    const { page, errors } = await openCatalogPreview(context);
    const documentToken = await readCatalogDocumentToken(page);
    assert.ok(documentToken, "маркер документа");

    const initialProbe = await readCatalogProbe(page);
    assert.equal(initialProbe.fixtureName, "overview");
    const instanceId = initialProbe.instanceId;
    assert.ok(instanceId, "идентификатор экземпляра панели");

    const countsAfterLoad = await readCatalogPanelCounts(page);
    assert.equal(countsAfterLoad.previewUsesLegacyDemo, false, "нет статического fl-network-block-demo");
    assert.ok(countsAfterLoad.groups >= 2, "overview: две группы");

    for (const fixtureName of CAT_01_FIXTURE_SEQUENCE.slice(1)) {
      await selectCatalogFixture(page, fixtureName);
      const probe = await readCatalogProbe(page);
      assert.equal(probe.fixtureName, fixtureName);
      assert.equal(probe.instanceId, instanceId, `${fixtureName}: тот же экземпляр`);
      assert.equal(await readCatalogDocumentToken(page), documentToken, `${fixtureName}: тот же документ`);

      const forbidden = await readForbiddenCatalogRequests(page);
      assert.deepEqual(forbidden, [], `${fixtureName}: нет Worker/проекта/симуляции`);

      const dom = await readCatalogPanelCounts(page);
      assert.equal(dom.previewUsesLegacyDemo, false);
      const expected = expectedDomCountsForFixture(fixtureName);

      if (fixtureName === "empty") {
        assert.equal(dom.localBlocks, expected.localNetworkBlocks);
      }
      if (fixtureName === "no-signals") {
        assert.equal(dom.localBlocks, expected.localNetworkBlocks);
        assert.ok(dom.emptyPlaceholders >= 1, "no-signals: прочерк");
      }
      if (fixtureName === "zero-total") {
        assert.equal(dom.firstValue, expected.firstValueText);
      }
      if (fixtureName === "ten-by-ten") {
        assert.equal(dom.connections, expected.connectionRows);
        assert.equal(dom.signals, expected.signalRows);
      }
      if (fixtureName === "long-labels") {
        const blockLabel = await page.locator(
          "#network-connections-preview .fl-network-block__identity",
        ).first().innerText();
        assert.ok(blockLabel.length >= expected.minBlockLabelLength, "длинная подпись блока");
        const signalLabel = await page.locator(
          "#network-connections-preview [data-signal-disclosure], #network-connections-preview .fl-network-block__signal summary span",
        ).first().innerText();
        assert.ok(signalLabel.length >= Math.min(40, expected.minSignalNameLength), "длинная подпись сигнала");
      }
      if (fixtureName === "overview") {
        assert.equal(dom.localBlocks, expected.localNetworkBlocks);
        assert.equal(dom.globalBlocks, expected.globalNetworkBlocks);
        assert.equal(probe.localNetworkKey, overviewKeys.localNetworkKey);
        assert.equal(probe.globalNetworkKey, overviewKeys.globalNetworkKey);
      }
    }

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CAT-01.02 — раскрыть сеть и сигнал, пропуск базы и invalid: ошибка и одно setData без перезагрузки", { timeout: 300_000 }, async () => {
  const context = await browserContext();
  try {
    const { page, errors } = await openCatalogPreview(context);
    await selectCatalogFixture(page, "overview");
    const documentToken = await readCatalogDocumentToken(page);
    const instanceId = (await readCatalogProbe(page)).instanceId;

    await openCatalogDisclosures(page);
    const openBeforeFault = await readCatalogDisclosureProbe(page);
    assert.equal(openBeforeFault.linksOpen, true, "раскрытие сети");
    assert.equal(openBeforeFault.signalExpanded, true, "раскрытие сигнала");

    const baseline = snapshotV2WithNavigation();
    baseline.version = 2;
    baseline.tick = 2;
    const prepared = await prepareCatalogPatchBaseline(page, baseline);
    assert.equal(prepared.ok, true, `baseline: ${prepared.error ?? ""}`);

    for (const [label, patch, expectedStatus] of [
      ["base-gap", patchBaseGapAtV2(), "needs-snapshot"],
      ["invalid", invalidPatchBadSignalField(), "invalid"],
    ]) {
      const before = await readCatalogProbe(page);
      const gap = await injectCatalogPatch(page, patch);
      assert.equal(gap.status, expectedStatus, `${label}: статус patch`);

      const statusText = (await readCatalogStandStatus(page)).trim();
      assert.ok(statusText.length > 0, `${label}: ошибка видна в статусе стенда`);

      await page.waitForFunction((prevRecovery) => {
        const probe = window.__flNetworkCatalogTest?.readProbe?.();
        return probe
          && probe.instanceId === prevRecovery.instanceId
          && probe.fixtureName === "overview"
          && probe.recoveryCount > prevRecovery.recoveryCount
          && probe.pending === false;
      }, before, { timeout: 60_000 });

      const after = await readCatalogProbe(page);
      assert.equal(after.instanceId, instanceId);
      assert.equal(after.setDataInvocations, before.setDataInvocations + 1, `${label}: одно восстановление setData`);
      assert.equal(await readCatalogDocumentToken(page), documentToken);

      const disclosure = await readCatalogDisclosureProbe(page);
      assert.equal(disclosure.linksOpen, true, `${label}: раскрытие сети доступно`);
      assert.equal(disclosure.signalExpanded, true, `${label}: раскрытие сигнала доступно`);
    }

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CAT-02.01 — при 390 и 1440 px через стенд one-value и полное обновление сохраняют узлы и scroll", { timeout: 300_000 }, async () => {
  for (const viewport of CAT_02_VIEWPORTS) {
    const context = await browser.newContext();
    context.__flPort = port;
    try {
      const { page, errors } = await openCatalogPreview(context);
      await setCatalogViewport(page, viewport);
      await selectCatalogFixture(page, "overview");
      const instanceBefore = (await readCatalogProbe(page)).instanceId;
      await openCatalogOverviewInteractions(page);
      const before = await readCatalogUiProbe(page);
      assert.ok(before.scrollTop > 0, `${viewport.label}: ненулевой scrollTop`);
      await catalogRememberAnchors(page, [SIGNAL_KEY_PRIMARY, SIGNAL_KEY_NEIGHBOR]);

      const patchResult = await applyCatalogOneValuePatch(page);
      assert.equal(patchResult.ok, true, `${viewport.label}: patch ${patchResult.status ?? ""}`);
      assert.equal(patchResult.status, "applied");

      let probe = await readCatalogUiProbe(page);
      assert.equal(probe.primaryValue, "7", `${viewport.label}: значение после patch`);
      assert.equal(await catalogAnchorsAlive(page, [SIGNAL_KEY_PRIMARY, SIGNAL_KEY_NEIGHBOR]), true);
      assert.equal(probe.scrollTop, before.scrollTop);
      assert.equal(probe.activeSourceJump, true, `${viewport.label}: фокус на вкладе`);

      const fresh = await applyCatalogFullRefresh(page);
      assert.equal(fresh.status, "applied", `${viewport.label}: полное обновление`);
      probe = await readCatalogUiProbe(page);
      assert.equal(probe.primaryValue, "7");
      assert.equal(await catalogAnchorsAlive(page, [SIGNAL_KEY_PRIMARY, SIGNAL_KEY_NEIGHBOR]), true);
      assert.equal(probe.scrollTop, before.scrollTop);
      assert.equal(probe.activeSourceJump, true);

      const instanceAfter = (await readCatalogProbe(page)).instanceId;
      assert.equal(instanceAfter, instanceBefore, `${viewport.label}: без перемонтирования`);

      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("CAT-02.02 — удалить вклад через стенд; add-remove кнопкой без перехвата внешнего фокуса", { timeout: 300_000 }, async () => {
  const context = await browserContext();
  try {
    const { page, errors } = await openCatalogPreview(context);
    await selectCatalogFixture(page, "overview");
    await toggleCatalogGlobalGroup(page);
    await openCatalogOverviewInteractions(page);
    const beforeGroups = await readCatalogUiProbe(page);
    assert.deepEqual(beforeGroups.groupsOpen, [true, false], "глобальная группа свёрнута");
    await catalogRememberAnchors(page, [SIGNAL_KEY_NEIGHBOR]);

    const removed = await applyCatalogDeleteActiveContribution(page);
    assert.equal(removed.ok, true);
    assert.equal(removed.status, "applied");
    assert.equal(await page.locator("#network-connections-preview [data-source-jump]").count(), 0);
    const afterRemove = await readCatalogUiProbe(page);
    assert.equal(afterRemove.activeDisclosure, true, "фокус у родительского сигнала");
    assert.deepEqual(afterRemove.groupsOpen, [true, false]);
    assert.equal(await catalogAnchorsAlive(page, [SIGNAL_KEY_NEIGHBOR]), true);

    await focusCatalogExternalControl(page);
    assert.equal((await readCatalogUiProbe(page)).focusExternal, true);
    await clickCatalogStandCommand(page, "add-remove");
    await page.waitForFunction(() => {
      const probe = window.__flNetworkCatalogTest?.readProbe?.();
      return probe?.pending === false;
    }, undefined, { timeout: 60_000 });
    assert.equal((await readCatalogUiProbe(page)).focusExternal, true, "внешний фокус не перехвачен");
    assert.equal(await page.locator("#network-connections-preview [data-network='red_1']").count(), 1);
    const rowOrder = await page.evaluate(() => {
      const root = document.querySelector("#network-connections-preview .fl-network-panel__group-body[data-signal-body='local']");
      return [...root.querySelectorAll(".fl-network-block[data-network]")].map((el) => el.dataset.network);
    });
    assert.deepEqual(rowOrder, ["green_1", "red_1"]);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CAT-03.01 — две привязки Enter и клик, подпись с HTML: журнал и payload без навигации документа", { timeout: 300_000 }, async () => {
  const context = await browserContext();
  try {
    const { page, errors } = await openCatalogPreview(context);
    const documentToken = await readCatalogDocumentToken(page);
    await selectCatalogFixture(page, "dual-bindings");
    await openCatalogDualBindingLinks(page);
    await fillCatalogJournalLabel(page, CAT03_JOURNAL_HTML_PROBE);

    const outJump = page.locator("#network-connections-preview [data-connection-jump]", { hasText: "cat03-bind-out" });
    const inJump = page.locator("#network-connections-preview [data-connection-jump]", { hasText: "cat03-bind-in" });
    await outJump.focus();
    await page.keyboard.press("Enter");
    await inJump.click();

    const journal = await readCatalogNavigateJournal(page);
    assert.equal(journal.length, 2);
    assert.deepEqual(journal[0], expectedBindingOutPayload());
    assert.deepEqual(journal[1], expectedBindingInPayload());

    const lines = await readCatalogJournalLines(page);
    assert.deepEqual(
      lines,
      expectedDualBindingJournalLinesWithLabel(CAT03_JOURNAL_HTML_PROBE, FIXTURE_SESSION),
    );
    for (const line of lines) {
      assert.ok(line.includes(CAT03_JOURNAL_HTML_PROBE), "подпись в тексте журнала");
      assert.equal(line.includes("<script>"), false);
    }
    assert.equal(await page.locator("#network-connections-preview script").count(), 0);
    assert.equal(await readCatalogDocumentToken(page), documentToken);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CAT-03.02 — очистка журнала, смена группы, reset и один переход", { timeout: 300_000 }, async () => {
  const context = await browserContext();
  try {
    const { page, errors } = await openCatalogPreview(context);
    await selectCatalogFixture(page, "dual-bindings");
    await openCatalogDualBindingLinks(page);
    await page.locator("#network-connections-preview [data-connection-jump]").first().click();
    assert.equal((await readCatalogNavigateJournal(page)).length, 1);

    const panelBeforeClear = await readCatalogPanelCounts(page);
    const probeBeforeClear = await readCatalogProbe(page);
    await clearCatalogJournalViaStand(page);
    assert.deepEqual(await readCatalogNavigateJournal(page), []);
    assert.deepEqual(await readCatalogLayoutJournal(page), []);
    assert.deepEqual(await readCatalogPanelCounts(page), panelBeforeClear);
    assert.equal((await readCatalogProbe(page)).instanceId, probeBeforeClear.instanceId);

    await page.evaluate(() => window.__flNetworkCatalogTest.resetJournalAccumulators?.());
    await toggleCatalogGlobalGroup(page);
    const layout = await readCatalogLayoutJournal(page);
    assert.equal(layout.length, 1, "одно событие раскладки после смены группы");
    assert.deepEqual(await readCatalogNavigateJournal(page), []);

    await resetCatalogStand(page);
    await page.waitForFunction((sessionNext) => {
      const probe = window.__flNetworkCatalogTest?.readProbe?.();
      return probe?.fixtureName === "overview"
        && probe?.sessionId === sessionNext
        && probe?.version === 1
        && probe?.pending === false;
    }, FIXTURE_SESSION_NEXT, { timeout: 60_000 });
    const afterReset = await readCatalogProbe(page);
    const resetExpected = overviewPresentationAfterReset();
    assert.equal(afterReset.fixtureName, resetExpected.fixtureName);
    assert.equal(afterReset.sessionId, resetExpected.sessionId);
    assert.equal(afterReset.version, resetExpected.version);
    assert.deepEqual(await readCatalogNavigateJournal(page), []);
    assert.deepEqual(await readCatalogLayoutJournal(page), []);

    await selectCatalogFixture(page, "overview");
    await openCatalogOverviewInteractions(page);
    await page.locator("#network-connections-preview [data-connection-jump]").first().click();
    assert.equal((await readCatalogNavigateJournal(page)).length, 1);
    assert.equal((await readCatalogLayoutJournal(page)).length, 0);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CAT-04.01 — единый URL модуля, destroy/remount стенда и якорь network-connections-preview", { timeout: 300_000 }, async () => {
  const isolatedUrl = canonicalImportFromIsolated(repoRoot);
  const standUrl = canonicalImportFromCatalogStandSource(repoRoot);
  assert.equal(isolatedUrl, NETWORK_PANEL_MODULE_URL);
  assert.equal(standUrl, NETWORK_PANEL_MODULE_URL);

  const context = await browserContext();
  try {
    const { page, errors } = await openCatalogPreview(context);
    const browserModuleUrl = await readNetworkPanelModuleUrl(page);
    assert.equal(browserModuleUrl, NETWORK_PANEL_MODULE_URL);

    await assertCatalogNetworkPanelSingleton(page);
    assert.equal(await readCatalogPanelInstanceCount(page), 1);

    const firstProbe = await readCatalogProbe(page);
    const firstInstanceId = firstProbe.instanceId;

    const destroyResult = await destroyCatalogStand(page);
    assert.equal(destroyResult?.ok, true, `destroyStand: ${destroyResult?.reason ?? destroyResult?.status ?? "fail"}`);
    assert.equal(await readCatalogPanelInstanceCount(page), 0);
    const afterDestroy = await readCatalogStandLifecycle(page);
    assert.equal(afterDestroy?.mounted, false);
    assert.equal(afterDestroy?.panelAlive, false);
    assert.equal(afterDestroy?.lastDestroyedInstanceId, firstInstanceId);

    const remountResult = await remountCatalogStand(page);
    assert.equal(remountResult?.ok, true, `remountStand: ${remountResult?.reason ?? "fail"}`);
    await catalogStandReady(page);
    assert.equal(await readCatalogPanelInstanceCount(page), 1);
    await assertCatalogNetworkPanelSingleton(page);

    const secondProbe = await readCatalogProbe(page);
    assert.notEqual(secondProbe.instanceId, firstInstanceId);

    await openCatalogSiblingDemo(page, port);
    const siblingTable = page.locator("#live-signals-preview .fl-live-signals, #live-signals-preview table");
    assert.ok(await siblingTable.first().isVisible());

    await navigateCatalogHash(page, CATALOG_PREVIEW_HASH, port);
    await waitCatalogPreviewLoaded(page, CATALOG_PREVIEW_ID);
    await catalogStandReady(page);
    const preview = page.locator(`#${CATALOG_PREVIEW_ID}`);
    await preview.waitFor({ state: "visible" });
    assert.ok(await preview.locator(".fl-network-panel").isVisible());

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("CAT-04.02 — ui/tests/check.mjs и структура network-connections 390/1440", { timeout: 300_000 }, async () => {
  const checkSource = readFileSync(path.join(repoRoot, "ui/tests/check.mjs"), "utf8");
  assert.match(checkSource, /network-connections-preview/);
  assert.match(checkSource, /__flNetworkCatalogTest/);
  assert.match(checkSource, /network-connections-\$\{width\}/);

  const context = await browserContext();
  try {
    const { page, errors } = await openCatalogPreview(context);
    for (const viewport of CAT_02_VIEWPORTS) {
      await setCatalogViewport(page, viewport);
      await checkCatalogDocumentStructure(page);
      await assertCatalogNetworkPanelSingleton(page);
      await exerciseCatalogStandKeyboard(page);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});