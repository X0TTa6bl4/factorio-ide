/** UI Component: изолированный виджет «Сети» (0007 — UI-01…08). */

import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { startServer } from "../../dev/server.mjs";
import { loadProjectTestRegistry } from "../../dev/runner-test-registry.mjs";
import {
  NETWORK_WIDGET_STUB_MARKER,
  createNetworkPanel,
} from "../../ui/widgets/network-panel/index.mjs";
import {
  fixtureSnapshot,
  longLabelsSnapshotWithHtml,
  expectedTenByTenCounts,
  HTML_PROBE_LITERAL,
} from "../fixtures/network-widget/dom-oracle.mjs";
import {
  applyPatch,
  applySnapshot,
  anchorsAlive,
  armDeferredNavigateProbe,
  destroyPanel,
  mountSnapshot,
  openIsolatedHost,
  panelReady,
  readJournals,
  readLayoutProbe,
  readMutationLog,
  resetMutationLog,
  analyzeMutationBudget,
  resetDomBudgetMetrics,
  readDomBudgetMetrics,
  readSignalValue,
  scrollThousandTarget,
  readPanelArtifacts,
  readPanelDomIds,
  readUiProbe,
  readFilterProbe,
  readFocusinLog,
  readDisclosureStates,
  fillNetworkFilter,
  clearNetworkFilter,
  focusFilter,
  focusExternalWorkspace,
  focusSignalDisclosure,
  rememberAnchors,
  resetJournals,
  resetFocusinLog,
  startFocusinWatch,
  startMutationWatch,
  stopFocusinWatch,
} from "../fixtures/network-widget/harness.mjs";
import {
  SIGNAL_KEY_NEIGHBOR,
  SIGNAL_KEY_PRIMARY,
  ct05InvalidPackages,
  freshOverviewSnapshot,
  invalidPatchBadSignalField,
  nextSessionSnapshot,
  oneValuePatchFromOverview,
  overviewSnapshot,
  overviewWithTwinLocal,
  patchBaseGapAtV2,
  patchForeignSessionAtV2,
  patchRemoveContributionAndAddNeighbor,
  patchV10to11,
  patchV11to12,
  snapshotV2WithNavigation,
  snapshotV3WithUpdatedJump,
} from "../fixtures/network-widget/patch-oracle.mjs";
import {
  dualColorNavigationPatch,
  dualColorNavigationSnapshot,
  expectedNavigationGreen,
  expectedNavigationRed,
} from "../fixtures/network-widget/events-oracle.mjs";
import {
  THOUSAND_TARGET_NETWORK,
  assertDomBudgetMetrics,
  buildThousandWidgetScenario,
  expectedFilterControlBudget,
  expectedFilterRecheckCount,
  expectedPatchDomBudget,
} from "../fixtures/network-widget/dom-budget-oracle.mjs";
import {
  FILTER_EMPTY_HINT,
  identityCollisionFilterCases,
  identityCollisionSnapshot,
  twinGreenFilterCases,
  twinLocalGreenSnapshot,
} from "../fixtures/network-widget/filter-oracle.mjs";
import {
  patchRemoveCopperSignal,
  patchRemoveLocalNetwork,
} from "../fixtures/network-widget/focus-oracle.mjs";
import {
  NETWORK_WIDGET_TEST_PATH,
  RUNNER_AREA,
  VIEWPORTS,
} from "../fixtures/network-widget/expected.mjs";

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

async function browserContext(viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
  });
  context.__flPort = port;
  return context;
}

async function openOverviewInteractions(page) {
  const links = page.locator(".fl-network-block[data-network='green_1'] details.fl-network-block__links").first();
  await links.locator("summary").click();
  const toggle = page.locator("[data-signal-disclosure]").first();
  await toggle.click();
  const sourceJump = page.locator("[data-source-jump]").first();
  await sourceJump.focus();
  await page.evaluate(() => {
    const scroller = document.querySelector(".fl-network-panel__scroll");
    scroller.scrollTop = 56;
  });
}

test("реестр 0002 — network-widget.test.mjs в области network-panel, профиль browser", () => {
  const entry = registryEntry(NETWORK_WIDGET_TEST_PATH);
  assert.ok(entry, `нет записи реестра для ${NETWORK_WIDGET_TEST_PATH}`);
  assert.ok(entry.areas.includes(RUNNER_AREA));
  assert.equal(entry.executionProfile, "browser");
  assert.equal(entry.level, "ui-component");
});

test("контроль заглушки — createNetworkPanel бросает NETWORK_WIDGET_STUB_MARKER", () => {
  assert.throws(
    () => createNetworkPanel({ container: {} }),
    (error) => error instanceof Error && error.message === NETWORK_WIDGET_STUB_MARKER,
  );
});

test("UI-01.01 — на пустой странице при 390 и 1440 px overview: группы, раскрытия, ARIA и геометрия", { timeout: 240_000 }, async () => {
  const snapshot = fixtureSnapshot("overview");

  for (const viewport of VIEWPORTS) {
    const context = await browserContext(viewport);
    try {
      const { page, errors } = await openIsolatedHost(context, viewport);
      const mount = await mountSnapshot(page, snapshot);
      assert.equal(mount.ok, true, `mount overview @${viewport.label}: ${mount.error ?? ""}`);
      await panelReady(page);

      const groups = page.locator(".fl-network-panel__group");
      assert.equal(await groups.count(), 2, `@${viewport.label}: две группы`);
      assert.equal(await page.locator(".fl-network-panel__group[open]").count(), 2);

      const links = page.locator(".fl-network-block[data-network='green_1'] details.fl-network-block__links").first();
      const signalToggle = page.locator("[data-signal-disclosure]").first();
      assert.equal(await links.evaluate((node) => node.open), false);
      assert.equal(await signalToggle.getAttribute("aria-expanded"), "false");

      const beforeLinks = await readLayoutProbe(page);
      const firstSignalTopCollapsed = beforeLinks.firstSignalTop;
      assert.ok(firstSignalTopCollapsed != null);

      await links.locator("summary").click();
      assert.equal(await links.evaluate((node) => node.open), true);
      const afterLinks = await readLayoutProbe(page);
      assert.equal(afterLinks.firstSignalTop, firstSignalTopCollapsed, "раскрытие слева не сдвигает первый сигнал");

      const portIcons = await page.locator(".fl-network-block__port--in, .fl-network-block__port--out").count();
      assert.ok(portIcons >= 2, `@${viewport.label}: обе пиктограммы направлений`);

      await signalToggle.click();
      assert.equal(await signalToggle.getAttribute("aria-expanded"), "true");
      const afterSignal = await readLayoutProbe(page);
      assert.ok(afterSignal.signalRects.length >= 2);
      if (afterSignal.signalRects.length >= 2 && afterLinks.signalRects.length >= 2) {
        assert.ok(
          afterSignal.signalRects[1].top >= afterLinks.signalRects[1].top,
          "раскрытие сигнала сдвигает следующие строки",
        );
      }

      await signalToggle.focus();
      await page.keyboard.press("Enter");
      assert.equal(await signalToggle.getAttribute("aria-expanded"), "false");
      await signalToggle.focus();
      await page.keyboard.press(" ");
      assert.equal(await signalToggle.getAttribute("aria-expanded"), "true");

      const activeVisible = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
      assert.equal(activeVisible, true, "фокус на управляющем элементе видим");

      const linkSummary = links.locator("summary");
      const linkName = await linkSummary.getAttribute("aria-label");
      assert.ok(linkName && linkName.length > 0, "доступное имя раскрытия сети");
      const controls = await signalToggle.getAttribute("aria-controls");
      assert.ok(controls, "aria-controls у раскрытия сигнала");

      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test("UI-01.02 — empty, no-signals, zero-total: прочерк, ноль и вклады со знаками", { timeout: 180_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);

    for (const fixtureName of ["empty", "no-signals", "zero-total"]) {
      const snapshot = fixtureSnapshot(fixtureName);
      const mount = fixtureName === "empty"
        ? await mountSnapshot(page, snapshot)
        : await applySnapshot(page, snapshot);
      assert.equal(mount.ok, true, `${fixtureName}: ${mount.error ?? ""}`);
      await panelReady(page);

      if (fixtureName === "empty") {
        const localNetworks = await page.locator(".fl-network-panel__group-body[data-signal-body='local'] .fl-network-block").count();
        assert.equal(localNetworks, 0, "empty: нет локальных сетей");
      }

      if (fixtureName === "no-signals") {
        const emptyRow = page.locator(".fl-network-block__empty").first();
        await emptyRow.waitFor();
        const text = await emptyRow.innerText();
        assert.match(text, /—/, "no-signals: прочерк при отсутствии");
      }

      if (fixtureName === "zero-total") {
        const valueCell = page.locator(".fl-live-signals__value, .fl-network-block__signal strong").first();
        const valueText = (await valueCell.innerText()).trim();
        assert.equal(valueText, "0", "zero-total: ноль числом, не прочерк");
        const disclosure = page.locator("[data-signal-disclosure]").first();
        await disclosure.click();
        assert.equal(await disclosure.getAttribute("aria-expanded"), "true");
        const contributions = await page.locator(".fl-network-block__signal dl dd, .fl-network-block__signal [data-source-jump] + *").allInnerTexts();
        const joined = contributions.join(" ");
        assert.match(joined, /\+1/);
        assert.match(joined, /−1|-1/);
      }
    }

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-01.03 — ten-by-ten и long-labels на 390/1440: scroll, колонки, HTML как текст", { timeout: 300_000 }, async () => {
  const tenCounts = expectedTenByTenCounts();
  const longSnapshot = longLabelsSnapshotWithHtml();

  for (const viewport of VIEWPORTS) {
    const context = await browserContext(viewport);
    try {
      const { page, errors } = await openIsolatedHost(context, viewport);

      for (const [label, snapshot] of [
        ["ten-by-ten", fixtureSnapshot("ten-by-ten")],
        ["long-labels", longSnapshot],
      ]) {
        const mount = label === "ten-by-ten"
          ? await mountSnapshot(page, snapshot)
          : await applySnapshot(page, snapshot);
        assert.equal(mount.ok, true, `${label} @${viewport.label}: ${mount.error ?? ""}`);
        await panelReady(page);

        if (label === "ten-by-ten") {
          assert.equal(
            await page.locator(".fl-network-panel__connections li").count(),
            tenCounts.connections,
            "10 подключений",
          );
          assert.equal(
            await page.locator(".fl-network-block__signal, .fl-network-block__signal-flat").count(),
            tenCounts.signals,
            "10 сигналов",
          );
        }

        const metrics = await page.evaluate(() => {
          const scroller = document.querySelector(".fl-network-panel__scroll");
          const block = document.querySelector(".fl-network-block");
          const links = block?.querySelector(".fl-network-block__links");
          const signals = block?.querySelector(".fl-network-block__signals");
          const value = block?.querySelector(".fl-live-signals__value, .fl-network-block__signal strong");
          const borderStart = block ? getComputedStyle(block).borderInlineStartWidth : "";
          const borderColor = block ? getComputedStyle(block).borderInlineStartColor : "";
          const linksWidth = links?.getBoundingClientRect().width ?? 0;
          const signalsWidth = signals?.getBoundingClientRect().width ?? 0;
          const sectionLabel = block?.querySelector(".fl-network-block__identity small");
          const inPort = block?.querySelector(".fl-network-block__port--in");
          const outPort = block?.querySelector(".fl-network-block__port--out");
          return {
            scrollHeight: scroller?.scrollHeight ?? 0,
            clientHeight: scroller?.clientHeight ?? 0,
            scrolls: (scroller?.scrollHeight ?? 0) > (scroller?.clientHeight ?? 0) + 1,
            borderStart,
            borderColor,
            linksWider: linksWidth > signalsWidth + 4,
            valueAlign: value ? getComputedStyle(value).textAlign : "",
            hasSectionBeforeBlock: Boolean(sectionLabel),
            hasInPort: Boolean(inPort),
            hasOutPort: Boolean(outPort),
            hostInnerHTML: document.getElementById("network-widget-host")?.innerHTML ?? "",
            panelHeadings: [...document.querySelectorAll("#network-widget-host h1, #network-widget-host h2, #network-widget-host h3")].map((node) => node.textContent?.trim()),
          };
        });

        assert.equal(metrics.scrolls, label === "ten-by-ten", `${label}: общий scroll @${viewport.label}`);
        assert.ok(metrics.borderStart === "3px" || metrics.borderStart === "4px", "цветной левый край");
        assert.notEqual(metrics.borderColor, "", "задан цвет края");
        assert.equal(metrics.linksWider, true, "левая колонка шире правой");
        assert.equal(metrics.valueAlign, "end", "числа справа");
        assert.equal(metrics.hasSectionBeforeBlock, true, "подпись раздела перед блоком");
        assert.equal(metrics.hasInPort, true, "фиксированное место входа");
        assert.equal(metrics.hasOutPort, true, "фиксированное место выхода");
        assert.equal(metrics.panelHeadings.length, 0, "нет лишних заголовков в host");
        assert.equal(metrics.hostInnerHTML.includes("<script>"), false, "HTML в имени не интерпретируется");
        assert.equal(metrics.hostInnerHTML.includes(HTML_PROBE_LITERAL), false);
        if (label === "long-labels") {
          assert.match(await page.locator("#network-widget-host").innerText(), /evil|<script>/);
        }

        const probe = await readLayoutProbe(page);
        assert.equal(probe.documentOverflow, false);
        assert.equal(probe.bodyOverflow, false);
        assert.equal(probe.scrollContainsBothGroups, true);

        assert.deepEqual(errors, []);
      }
    } finally {
      await context.close();
    }
  }
});

test("UI-02.01 — overview: one-value patch и свежий снимок той же сессии сохраняют узлы и фокус", { timeout: 180_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    const mount = await mountSnapshot(page, overviewSnapshot(1));
    assert.equal(mount.ok, true, mount.status ?? "");
    await panelReady(page);
    await openOverviewInteractions(page);
    const before = await readUiProbe(page);
    assert.ok(before.scrollTop > 0, "ненулевой scrollTop");
    await rememberAnchors(page, [SIGNAL_KEY_PRIMARY, SIGNAL_KEY_NEIGHBOR]);

    const patchResult = await applyPatch(page, oneValuePatchFromOverview(1, 2));
    assert.equal(patchResult.ok, true, `patch: ${patchResult.status}`);
    assert.equal(patchResult.status, "applied");

    let probe = await readUiProbe(page);
    assert.equal(probe.primaryValue, "7");
    assert.equal(await anchorsAlive(page, [SIGNAL_KEY_PRIMARY, SIGNAL_KEY_NEIGHBOR]), true);
    assert.equal(probe.scrollTop, before.scrollTop);
    assert.equal(probe.activeSourceJump, true, "фокус в строке вклада");

    const fresh = await applySnapshot(page, freshOverviewSnapshot(2, 7));
    assert.equal(fresh.status, "applied");
    probe = await readUiProbe(page);
    assert.equal(probe.primaryValue, "7");
    assert.equal(await anchorsAlive(page, [SIGNAL_KEY_PRIMARY, SIGNAL_KEY_NEIGHBOR]), true);
    assert.equal(probe.scrollTop, before.scrollTop);
    assert.equal(probe.activeSourceJump, true);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-02.02 — add-remove: удаление активного вклада, сосед и другая группа", { timeout: 180_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    const mount = await mountSnapshot(page, overviewSnapshot(1));
    assert.equal(mount.ok, true);
    await panelReady(page);
    await page.locator("#nw-group-global").click();
    await openOverviewInteractions(page);
    const beforeGroups = await readUiProbe(page);
    assert.deepEqual(beforeGroups.groupsOpen, [true, false], "глобальная группа свёрнута");
    await rememberAnchors(page, [SIGNAL_KEY_NEIGHBOR]);

    const patchResult = await applyPatch(page, patchRemoveContributionAndAddNeighbor(1, 2));
    assert.equal(patchResult.ok, true);
    assert.equal(patchResult.status, "applied");

    assert.equal(await page.locator("[data-source-jump]").count(), 0, "активный вклад удалён");
    assert.equal(await page.locator("[data-network='red_1']").count(), 1, "сосед добавлен");
    const probe = await readUiProbe(page);
    assert.equal(probe.activeDisclosure, true, "фокус у родительского сигнала");
    assert.deepEqual(probe.groupsOpen, [true, false], "состояние другой группы");
    assert.equal(await anchorsAlive(page, [SIGNAL_KEY_NEIGHBOR]), true);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-03.01 — v2: ignored / needs-snapshot без мутаций и callbacks", { timeout: 180_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    const v2 = snapshotV2WithNavigation();
    const mount = await mountSnapshot(page, v2);
    assert.equal(mount.ok, true);
    await panelReady(page);
    const jump = page.locator("[data-connection-jump]").first();
    await jump.focus();
    const before = await readUiProbe(page);
    await resetJournals(page);
    await startMutationWatch(page);

    const duplicate = await applySnapshot(page, structuredClone(v2));
    assert.equal(duplicate.status, "ignored");
    assert.equal((await readMutationLog(page)).length, 0);

    const gap = await applyPatch(page, patchBaseGapAtV2());
    assert.equal(gap.status, "needs-snapshot");
    assert.equal((await readMutationLog(page)).length, 0);

    const foreignPatch = await applyPatch(page, patchForeignSessionAtV2());
    assert.equal(foreignPatch.status, "needs-snapshot");
    assert.equal((await readMutationLog(page)).length, 0);

    const foreignSnap = await applySnapshot(page, {
      ...nextSessionSnapshot(),
      version: 5,
    });
    assert.equal(foreignSnap.status, "ignored");
    assert.equal((await readMutationLog(page)).length, 0);

    const after = await readUiProbe(page);
    assert.equal(after.activeTag, before.activeTag);
    assert.deepEqual(await readJournals(page), { navigate: [], layoutChange: [] });

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-03.02 — invalid без мутаций, затем applied и одно навигационное событие", { timeout: 180_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    const mount = await mountSnapshot(page, snapshotV2WithNavigation());
    assert.equal(mount.ok, true);
    await panelReady(page);
    await startMutationWatch(page);

    const invalid = await applyPatch(page, invalidPatchBadSignalField());
    assert.equal(invalid.ok, false);
    assert.equal(invalid.status, "invalid");
    assert.equal((await readMutationLog(page)).length, 0);

    const fresh = await applySnapshot(page, snapshotV3WithUpdatedJump());
    assert.equal(fresh.status, "applied");
    await resetJournals(page);
    await page.locator("[data-connection-jump]").click();
    const journals = await readJournals(page);
    assert.equal(journals.navigate.length, 1);
    assert.equal(journals.navigate[0].targetKey, "tgt-ui03-jump-v3");
    assert.equal(journals.layoutChange.length, 0);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-07.01 — v10→12: поздний снимок ignored, CT-05 invalid, состояние v12", { timeout: 240_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    const v10 = overviewWithTwinLocal(10);
    const mount = await mountSnapshot(page, v10);
    assert.equal(mount.ok, true);
    await panelReady(page);

    for (const patch of [patchV10to11(), patchV11to12()]) {
      const result = await applyPatch(page, patch);
      assert.equal(result.status, "applied", `patch v${patch.version}`);
    }

    await page.locator(".fl-network-block[data-network='green_1'] details.fl-network-block__links summary").first().click();
    await page.locator("[data-signal-disclosure]").first().click();
    const toggle = page.locator("[data-signal-disclosure]").first();
    await toggle.focus();
    await rememberAnchors(page, [SIGNAL_KEY_PRIMARY]);
    const before = await readUiProbe(page);
    assert.equal(before.primaryValue, "12");
    await resetJournals(page);

    const late = await applySnapshot(page, overviewWithTwinLocal(10));
    assert.equal(late.status, "ignored");

    const snapAt12 = overviewWithTwinLocal(12);
    snapAt12.groups[0].networks[0].signals[0].value = 12;
    for (const badPatch of ct05InvalidPackages(snapAt12)) {
      await startMutationWatch(page);
      const bad = await applyPatch(page, badPatch);
      assert.equal(bad.status, "invalid", `CT-05 пакет v${badPatch.version}`);
      assert.equal((await readMutationLog(page)).length, 0);
    }

    const after = await readUiProbe(page);
    assert.equal(after.primaryValue, "12");
    assert.equal(after.displayVersion, "12");
    assert.equal(await anchorsAlive(page, [SIGNAL_KEY_PRIMARY]), true);
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    assert.deepEqual(await readJournals(page), { navigate: [], layoutChange: [] });

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-07.02 — подтверждённая next-session сбрасывает строки и фильтр", { timeout: 180_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    const mount = await mountSnapshot(page, overviewSnapshot(12), {
      initialLayout: { groups: { global: true, local: true } },
    });
    assert.equal(mount.ok, true);
    await panelReady(page);
    await page.locator(".fl-network-block[data-network='green_1'] details.fl-network-block__links summary").first().click();
    await page.locator("[data-signal-disclosure]").first().click();
    await page.locator(".fl-input").fill("green");
    await resetJournals(page);

    const confirmed = await applySnapshot(page, nextSessionSnapshot(), {
      confirmedSession: true,
      initialLayout: { groups: { global: false, local: true } },
    });
    assert.equal(confirmed.status, "applied");

    const probe = await readUiProbe(page);
    assert.equal(probe.filterValue, "");
    assert.equal(await page.locator("[data-signal-disclosure][aria-expanded='true']").count(), 0);
    assert.equal(await page.locator(".fl-network-block__links[open]").count(), 0);
    assert.deepEqual(probe.groupsOpen, [true, false]);
    assert.deepEqual(await readJournals(page), { navigate: [], layoutChange: [] });

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

async function openGreenLinksInHost(page, hostSelector = "#network-widget-host") {
  await page.locator(`${hostSelector} .fl-network-block[data-network='green_1'] details.fl-network-block__links summary`).first().click();
}

test("UI-04.01 — два экземпляра: patch, red клавиатурой, green кликом, журналы NAV-05", { timeout: 240_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    const snap = dualColorNavigationSnapshot(1);
    assert.equal((await mountSnapshot(page, snap)).ok, true);
    assert.equal((await mountSnapshot(page, snap, { instance: "secondary" })).ok, true);
    await panelReady(page);
    await page.waitForFunction(() => (
      document.querySelector("#network-widget-host-secondary [data-network-panel='true']")
    ));

    const patch12 = dualColorNavigationPatch(1, 2);
    assert.equal((await applyPatch(page, patch12, "primary")).status, "applied");
    assert.equal((await applyPatch(page, patch12, "secondary")).status, "applied");
    const repeat = await applyPatch(page, structuredClone(patch12), "primary");
    assert.equal(repeat.status, "ignored");

    const domIds = await readPanelDomIds(page);
    assert.equal(domIds.unique, true, `дубли id: ${domIds.ids.join(", ")}`);

    await resetJournals(page, "primary");
    await resetJournals(page, "secondary");
    await openGreenLinksInHost(page, "#network-widget-host");

    const redJump = page.locator("#network-widget-host [data-connection-jump]", { hasText: "A1-red" });
    await redJump.focus();
    await page.keyboard.press("Enter");

    await page.locator("#network-widget-host [data-connection-jump]", { hasText: "A1-green" }).click();

    const primaryJournal = await readJournals(page, "primary");
    assert.equal(primaryJournal.navigate.length, 2);
    assert.deepEqual(primaryJournal.navigate[0], expectedNavigationRed());
    assert.deepEqual(primaryJournal.navigate[1], expectedNavigationGreen());
    assert.deepEqual(await readJournals(page, "secondary"), { navigate: [], layoutChange: [] });

    const afterSecondClick = await readJournals(page, "primary");
    assert.equal(afterSecondClick.navigate.length, 2, "подписки не размножаются");

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-04.02 — destroy с отложенной работой и повторный монтаж", { timeout: 240_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    assert.equal((await mountSnapshot(page, dualColorNavigationSnapshot(1))).ok, true);
    await panelReady(page);
    await openGreenLinksInHost(page);
    await armDeferredNavigateProbe(page, "primary");

    await destroyPanel(page, "primary");
    await destroyPanel(page, "primary");

    const artifacts = await readPanelArtifacts(page, "primary");
    assert.equal(artifacts.hasPanel, false);
    assert.equal(artifacts.orphanJumps, 0);

    assert.equal((await mountSnapshot(page, dualColorNavigationSnapshot(1))).ok, true);
    await panelReady(page);
    await resetJournals(page, "primary");
    await openGreenLinksInHost(page);
    await page.locator("#network-widget-host [data-connection-jump]", { hasText: "A1-green" }).click();
    assert.equal((await readJournals(page, "primary")).navigate.length, 1);

    assert.equal((await mountSnapshot(page, dualColorNavigationSnapshot(1), { instance: "secondary" })).ok, true);
    await page.waitForFunction(() => (
      document.querySelector("#network-widget-host-secondary [data-network-panel='true']")
    ));
    await openGreenLinksInHost(page, "#network-widget-host-secondary");
    await page.locator("#network-widget-host-secondary [data-connection-jump]", { hasText: "A1-green" }).click();
    assert.equal((await readJournals(page, "secondary")).navigate.length, 1);
    assert.equal((await readJournals(page, "primary")).navigate.length, 1);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-04.03 — onLayoutChange только от пользователя, не от setData/patch/сессии", { timeout: 240_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    assert.equal((await mountSnapshot(page, dualColorNavigationSnapshot(1), {
      initialLayout: { groups: { global: true, local: true } },
    })).ok, true);
    await panelReady(page);
    await resetJournals(page);

    await page.locator("#network-widget-host #nw-group-global").click();
    const afterToggle = await readJournals(page);
    assert.equal(afterToggle.layoutChange.length, 1);
    assert.deepEqual(afterToggle.layoutChange[0].groups, { global: false, local: true });
    assert.equal(afterToggle.navigate.length, 0);

    await applySnapshot(page, dualColorNavigationSnapshot(1));
    assert.equal((await readJournals(page)).layoutChange.length, 1);

    const patch = dualColorNavigationPatch(1, 2);
    assert.equal((await applyPatch(page, patch)).status, "applied");
    assert.equal((await readJournals(page)).layoutChange.length, 1);

    await resetJournals(page);
    await applySnapshot(page, nextSessionSnapshot(), {
      confirmedSession: true,
      initialLayout: { groups: { global: false, local: true } },
    });
    assert.deepEqual(await readJournals(page), { navigate: [], layoutChange: [] });

    const storageKeys = await page.evaluate(() => sessionStorage.length + localStorage.length);
    assert.equal(storageKeys, 0);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-05.01 — identity-collision: фильтр по сети, каналу и filterTerms без смешения соседей", { timeout: 240_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    assert.equal((await mountSnapshot(page, identityCollisionSnapshot())).ok, true);
    await panelReady(page);

    for (const filterCase of identityCollisionFilterCases) {
      await fillNetworkFilter(page, filterCase.term);
      const probe = await readFilterProbe(page);
      assert.deepEqual(
        probe.signalKeys.sort(),
        [...filterCase.keys].sort(),
        `терм «${filterCase.term}» (identity-collision)`,
      );
    }

    assert.equal((await mountSnapshot(page, twinLocalGreenSnapshot())).ok, true);
    await panelReady(page);
    for (const filterCase of twinGreenFilterCases) {
      await fillNetworkFilter(page, filterCase.term);
      const probe = await readFilterProbe(page);
      assert.deepEqual(
        probe.signalKeys.sort(),
        [...filterCase.keys].sort(),
        `терм «${filterCase.term}» (twin green_1)`,
      );
      for (const block of probe.blocks) {
        const expected = filterCase.perNetwork?.[block.networkId] ?? [];
        assert.deepEqual(
          block.signalKeys.sort(),
          [...expected].sort(),
          `сеть ${block.networkId} при «${filterCase.term}»`,
        );
      }
    }

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-05.02 — отсутствующий терм: пустое состояние и восстановление раскрытий", { timeout: 180_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    assert.equal((await mountSnapshot(page, identityCollisionSnapshot())).ok, true);
    await panelReady(page);
    await page.locator(".fl-network-block details.fl-network-block__links summary").first().click();
    const before = await readFilterProbe(page);
    const disclosuresBefore = await readDisclosureStates(page);
    assert.equal(before.signalKeys.length, 2);

    await fillNetworkFilter(page, "zzzz-no-match-term");
    const emptyProbe = await readFilterProbe(page);
    assert.equal(emptyProbe.signalKeys.length, 0);
    assert.equal(emptyProbe.emptyHints.includes(FILTER_EMPTY_HINT), true);

    await clearNetworkFilter(page);
    const restored = await readFilterProbe(page);
    assert.deepEqual(restored.signalKeys.sort(), before.signalKeys.sort());
    assert.deepEqual(restored.orderNetworkIds, before.orderNetworkIds);
    assert.deepEqual(await readDisclosureStates(page), disclosuresBefore);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-06.01 — 1000 сетей: patch канала, счётчики DOM и MutationObserver", { timeout: 360_000 }, async () => {
  const scenario = await buildThousandWidgetScenario();
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    const mount = await mountSnapshot(page, scenario.mountSnapshot);
    assert.equal(mount.ok, true, mount.status ?? "");
    await panelReady(page);
    const domStats = await page.evaluate(() => {
      const blocks = [...document.querySelectorAll(".fl-network-panel__group-body > .fl-network-block")];
      return {
        rowCount: blocks.length,
        uniqueNetworkIds: new Set(blocks.map((node) => node.dataset.networkId)).size,
      };
    });
    assert.equal(domStats.uniqueNetworkIds, 1000, "1000 уникальных сетей в DOM");
    assert.equal(
      domStats.rowCount,
      1000,
      "без лишних копий блоков сети (rowCount === unique)",
    );

    await scrollThousandTarget(page, THOUSAND_TARGET_NETWORK);
    const before = await readUiProbe(page);
    assert.ok(before.scrollTop > 0, "ненулевой scrollTop");
    await rememberAnchors(page, scenario.neighborSignalKeys);

    await startMutationWatch(page);
    await resetDomBudgetMetrics(page);

    const patchResult = await applyPatch(page, scenario.valuePatch);
    assert.equal(patchResult.status, "applied");

    assertDomBudgetMetrics(await readDomBudgetMetrics(page), expectedPatchDomBudget());

    const mutation = await analyzeMutationBudget(
      page,
      scenario.targetSignalKey,
      THOUSAND_TARGET_NETWORK,
    );
    assert.equal(mutation.foreignChildList, 0, "нет childList на чужих сетях");
    assert.equal(mutation.foreignNetworkTouches, 0, "нет мутаций вне целевого пути");
    assert.ok(mutation.onTarget > 0, "мутации затрагивают целевую строку/сеть");

    assert.equal(await readSignalValue(page, scenario.targetSignalKey), scenario.expectedDisplay);
    assert.equal(await anchorsAlive(page, scenario.neighborSignalKeys), true);

    const after = await readUiProbe(page);
    assert.equal(after.scrollTop, before.scrollTop);
    assert.equal(after.focusInWidget, true);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-06.02 — фильтр активен: patch, контроль filterTerms, повтор версии без мутаций", { timeout: 360_000 }, async () => {
  const scenario = await buildThousandWidgetScenario();
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    assert.equal((await mountSnapshot(page, scenario.mountSnapshot)).ok, true);
    await panelReady(page);

    await fillNetworkFilter(page, scenario.activeFilter);
    const narrowProbe = await readFilterProbe(page);
    assert.ok(narrowProbe.signalKeys.includes(scenario.targetSignalKey));

    await scrollThousandTarget(page, THOUSAND_TARGET_NETWORK);
    const before = await readUiProbe(page);
    await rememberAnchors(page, scenario.neighborSignalKeys);

    await startMutationWatch(page);
    await resetDomBudgetMetrics(page);
    const patchResult = await applyPatch(page, scenario.valuePatch);
    assert.equal(patchResult.status, "applied");
    assertDomBudgetMetrics(await readDomBudgetMetrics(page), expectedPatchDomBudget());

    await resetMutationLog(page);
    await resetDomBudgetMetrics(page);
    const widenCount = expectedFilterRecheckCount(
      scenario.mountSnapshot,
      scenario.activeFilter,
      scenario.filterWidenTerm,
    );
    assert.ok(widenCount > 0, "контроль: расширение фильтра затрагивает новые термы");
    const visibleBefore = narrowProbe.signalKeys.length;
    await fillNetworkFilter(page, scenario.filterWidenTerm);
    const wideProbe = await readFilterProbe(page);
    assert.ok(wideProbe.signalKeys.length > visibleBefore, "контроль: DOM отражает расширение фильтра");
    assertDomBudgetMetrics(
      await readDomBudgetMetrics(page),
      expectedFilterControlBudget(widenCount),
    );

    await resetMutationLog(page);
    const repeat = await applyPatch(page, scenario.valuePatch);
    assert.equal(repeat.status, "ignored", "повтор той же версии");
    assert.equal((await readMutationLog(page)).length, 0);

    assert.equal(await anchorsAlive(page, scenario.neighborSignalKeys), true);
    assert.equal((await readUiProbe(page)).scrollTop, before.scrollTop);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-08.01 — удаление вклада, сигнала и сети: фокус у родителя, сети, соседа или фильтра", { timeout: 240_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    assert.equal((await mountSnapshot(page, overviewSnapshot(1))).ok, true);
    await panelReady(page);
    await openOverviewInteractions(page);
    await page.locator("[data-source-jump]").first().focus();
    const patchContribution = await applyPatch(page, patchRemoveContributionAndAddNeighbor(1, 2));
    assert.equal(patchContribution.status, "applied");
    let probe = await readUiProbe(page);
    assert.equal(probe.activeDisclosure, true, "вклад удалён — фокус у родительского сигнала");

    await focusSignalDisclosure(page, SIGNAL_KEY_NEIGHBOR);
    const patchSignal = await applyPatch(page, patchRemoveCopperSignal(2, 3));
    assert.equal(patchSignal.status, "applied");
    probe = await readUiProbe(page);
    assert.equal(probe.focusNetworkLinksSummary, true, "сигнал удалён — фокус у сети green_1");

    const patchNetwork = await applyPatch(page, patchRemoveLocalNetwork(3, 4));
    assert.equal(patchNetwork.status, "applied");
    probe = await readUiProbe(page);
    const redSummary = page.locator(".fl-network-block[data-network='red_1'] details.fl-network-block__links summary");
    assert.equal(await redSummary.count(), 1);
    assert.equal(probe.focusNetworkLinksSummary, true, "локальная сеть удалена — ближайший контрол соседней сети");
    assert.equal(
      await page.evaluate(() => document.activeElement?.closest(".fl-network-block")?.dataset?.network),
      "red_1",
    );

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-08.02 — фильтр скрывает цель, focusFilter и внешний фокус при обновлении", { timeout: 180_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    assert.equal((await mountSnapshot(page, overviewSnapshot(1))).ok, true);
    await panelReady(page);
    await openOverviewInteractions(page);
    await page.locator("[data-source-jump]").first().focus();

    await fillNetworkFilter(page, "copper");
    let probe = await readUiProbe(page);
    assert.equal(probe.focusFilterField, true, "скрытие цели фильтром переводит фокус в поле фильтра");
    assert.equal(await page.locator("[data-source-jump]").count(), 0);

    await focusFilter(page);
    probe = await readUiProbe(page);
    assert.equal(probe.focusFilterField, true, "focusFilter() оставляет фокус в фильтре");

    await focusExternalWorkspace(page);
    probe = await readUiProbe(page);
    assert.equal(probe.focusExternal, true);
    await applySnapshot(page, overviewSnapshot(1), { focusOwner: "workspace" });
    probe = await readUiProbe(page);
    assert.equal(probe.focusExternal, true, "обновление при внешнем фокусе не перехватывает фокус виджетом");

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

test("UI-08.03 — focusOwner workspace: без локального fallback при удалении цели", { timeout: 180_000 }, async () => {
  const context = await browserContext(VIEWPORTS[1]);
  try {
    const { page, errors } = await openIsolatedHost(context, VIEWPORTS[1]);
    assert.equal((await mountSnapshot(page, overviewSnapshot(1))).ok, true);
    await panelReady(page);
    await openOverviewInteractions(page);
    await page.locator("[data-source-jump]").first().focus();
    await startFocusinWatch(page);
    await resetFocusinLog(page);

    const patch = await applyPatch(page, patchRemoveContributionAndAddNeighbor(1, 2), {
      focusOwner: "workspace",
    });
    assert.equal(patch.status, "applied");
    const focusLog = await readFocusinLog(page);
    const localFallback = focusLog.filter((row) => row.signalDisclosure || row.filterInput);
    assert.equal(localFallback.length, 0, "локальный fallback не вызывает focusin на disclosure/фильтр");
    await stopFocusinWatch(page);

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});