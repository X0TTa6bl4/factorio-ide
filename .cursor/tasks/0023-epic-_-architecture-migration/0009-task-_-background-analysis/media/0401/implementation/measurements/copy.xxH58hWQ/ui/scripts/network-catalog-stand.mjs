/**
 * Живой стенд панели «Сети» в каталоге (0008 CAT-01…CAT-04).
 */

import { createNetworkPanel } from "../widgets/network-panel/index.mjs";
import { networkPanelFixture } from "/src/modules/network-presentation/fixtures/index.mjs";
import {
  FIXTURE_SESSION,
  FIXTURE_SESSION_NEXT,
  dualBindingNavigationSnapshot,
  formatCatalogNavigateLine,
  freshOverviewSnapshot,
  oneValuePatchFromOverview,
  patchRemoveContributionAndAddNeighbor,
  patchRemoveContributionOnly,
  primarySignalKey,
} from "./network-catalog-stand-data.mjs";

const FIXTURE_BUTTON_SELECTOR = "[data-network-catalog-fixture]";
const COMMAND_BUTTON_SELECTOR = "[data-network-catalog-command]";
const STATUS_SELECTOR = "[data-network-catalog-stand-status]";
const HOST_SELECTOR = "[data-network-catalog-panel-host]";
const JOURNAL_SELECTOR = "[data-network-catalog-journal]";
const JOURNAL_LABEL_SELECTOR = "[data-network-catalog-journal-label]";

function serializeStatus(status) {
  if (!status) return { ok: false, status: "missing-status" };
  if (status.ok === false) {
    return {
      ok: false,
      status: status.status ?? status.field ?? "invalid",
      field: status.field,
    };
  }
  return {
    ok: true,
    status: status.status ?? "applied",
    field: status.field,
  };
}

function presentationKeys(snapshot) {
  const local = snapshot?.groups?.find((group) => group.key === "local")?.networks?.[0];
  const globalNet = snapshot?.groups?.find((group) => group.key === "global")?.networks?.[0];
  return {
    localNetworkKey: local?.networkKey ?? null,
    globalNetworkKey: globalNet?.networkKey ?? null,
  };
}

function statusLabel(statusCode) {
  if (statusCode === "needs-snapshot") {
    return "Нужен полный снимок: пропуск версии базы. Стенд восстановил текущую фикстуру.";
  }
  if (statusCode === "invalid") {
    return "Пакет обновления отклонён. Стенд восстановил текущую фикстуру.";
  }
  return `Ошибка стенда: ${statusCode}`;
}

function snapshotForFixtureName(name) {
  if (name === "dual-bindings") {
    return dualBindingNavigationSnapshot(1);
  }
  let snapshot = networkPanelFixture(name);
  if (name === "long-labels") {
    const signal = snapshot.groups?.[0]?.networks?.[0]?.signals?.[0];
    if (signal && signal.contributions.length === 0) {
      signal.contributions = [{ label: "src", signed: "+1", value: 1 }];
    }
  }
  return snapshot;
}

/**
 * @param {HTMLElement} standRoot элемент с data-network-catalog-stand
 */
export function mountNetworkCatalogStand(standRoot) {
  if (!standRoot || standRoot.dataset.networkCatalogMounted === "true") return;

  const host = standRoot.querySelector(HOST_SELECTOR);
  const statusEl = standRoot.querySelector(STATUS_SELECTOR);
  const journalEl = standRoot.querySelector(JOURNAL_SELECTOR);
  const journalLabelInput = standRoot.querySelector(JOURNAL_LABEL_SELECTOR);
  if (!host) return;

  let panel = null;
  let instanceId = crypto.randomUUID();
  let lastDestroyedInstanceId = null;
  let fixtureName = "";
  let pending = false;
  let setDataInvocations = 0;
  let recoveryCount = 0;
  let recovering = false;
  let lastAppliedVersion = 0;
  let lastSessionId = FIXTURE_SESSION;
  const anchors = new Map();
  const navigateJournal = [];
  const layoutJournal = [];
  let externalFocusRestore = false;

  function writeStatus(text) {
    if (statusEl) statusEl.textContent = text ?? "";
  }

  function journalLabelPrefix() {
    const text = journalLabelInput?.value ?? "";
    return text ? `${text} ` : "";
  }

  function appendJournalLine(text) {
    if (!journalEl) return;
    const item = document.createElement("li");
    item.dataset.networkCatalogJournalEntry = "true";
    item.textContent = text;
    journalEl.append(item);
  }

  function clearJournalDisplay() {
    journalEl?.replaceChildren();
    navigateJournal.length = 0;
    layoutJournal.length = 0;
  }

  function recordNavigate(target) {
    const payload = {
      targetKey: target.targetKey,
      sectionId: target.sectionId,
      view: target.view,
      port: target.port ?? null,
      bindingId: target.bindingId ?? null,
    };
    navigateJournal.push(structuredClone(payload));
    appendJournalLine(
      journalLabelPrefix() + formatCatalogNavigateLine(payload, { sessionId: lastSessionId }),
    );
  }

  function recordLayoutChange(payload) {
    layoutJournal.push(structuredClone(payload));
    appendJournalLine(
      `${journalLabelPrefix()}layout ${JSON.stringify(payload)}`,
    );
  }

  function bumpSnapshot(snapshot) {
    const snap = structuredClone(snapshot);
    if (lastAppliedVersion >= snap.version) {
      snap.version = lastAppliedVersion + 1;
      if (snap.runState === "current") {
        snap.tick = snap.version;
      } else {
        snap.tick = null;
      }
    }
    return snap;
  }

  function noteAppliedSnapshot(snap) {
    lastAppliedVersion = snap.version;
    lastSessionId = snap.sessionId;
  }

  function deliverSnapshot(snapshot, { countInvocation = true, setDataOptions } = {}) {
    const snap = bumpSnapshot(snapshot);
    const outcome = serializeStatus(panel.setData(snap, setDataOptions));
    if (outcome.ok) {
      noteAppliedSnapshot(snap);
      if (countInvocation) setDataInvocations += 1;
    }
    return outcome;
  }

  function applyPatchEnvelope(patchEnvelope) {
    const parsed = serializeStatus(panel.patch(patchEnvelope));
    if (parsed.ok) {
      lastAppliedVersion = patchEnvelope.version;
      lastSessionId = patchEnvelope.sessionId;
    } else if (parsed.status === "needs-snapshot" || parsed.status === "invalid") {
      writeStatus(statusLabel(parsed.status));
      recoverCurrentFixture();
    }
    return parsed;
  }

  function applyFixture(name) {
    if (!panel) return { ok: false, status: "panel-not-mounted" };
    if (name === fixtureName && host.querySelector(".fl-network-block")) {
      return { ok: true, status: "applied" };
    }
    pending = true;
    writeStatus("");
    try {
      const snapshot = snapshotForFixtureName(name);
      const outcome = deliverSnapshot(snapshot);
      if (!outcome.ok) {
        writeStatus(statusLabel(outcome.status));
        return outcome;
      }
      fixtureName = name;
      if (name === "long-labels") {
        const links = host.querySelector("details.fl-network-block__links");
        if (links) links.open = true;
      }
      if (name === "dual-bindings") {
        const localLinks = host.querySelector(
          ".fl-network-panel__group-body[data-signal-body='local'] details.fl-network-block__links",
        );
        if (localLinks) localLinks.open = true;
      }
      return outcome;
    } finally {
      pending = false;
    }
  }

  function recoverCurrentFixture() {
    if (!panel || recovering) return;
    recovering = true;
    try {
      const snap = snapshotForFixtureName(fixtureName);
      snap.sessionId = lastSessionId;
      snap.version = lastAppliedVersion;
      if (snap.runState === "current") {
        snap.tick = lastAppliedVersion;
      } else {
        snap.tick = null;
      }
      const outcome = serializeStatus(panel.setData(snap));
      if (outcome.ok) {
        setDataInvocations += 1;
        recoveryCount += 1;
      }
    } finally {
      recovering = false;
    }
  }

  function resetStand() {
    pending = true;
    writeStatus("");
    try {
      clearJournalDisplay();
      const snap = networkPanelFixture("overview");
      snap.sessionId = FIXTURE_SESSION_NEXT;
      snap.version = 1;
      snap.tick = 1;
      snap.runState = "current";
      const outcome = serializeStatus(panel.setData(snap, {
        confirmedSession: true,
        initialLayout: { groups: { global: false, local: true } },
      }));
      if (outcome.ok) {
        fixtureName = "overview";
        lastAppliedVersion = 1;
        lastSessionId = FIXTURE_SESSION_NEXT;
        setDataInvocations += 1;
      } else {
        writeStatus(statusLabel(outcome.status));
      }
    } finally {
      pending = false;
    }
  }

  function findBySignalKey(key) {
    return [...host.querySelectorAll("[data-signal-key]")]
      .find((node) => node.dataset.signalKey === key) ?? null;
  }

  let blockPanelFocusRestore = false;
  standRoot.addEventListener("focusin", (event) => {
    if (
      blockPanelFocusRestore
      && event.target instanceof Element
      && host.contains(event.target)
    ) {
      externalFocusEl?.focus({ preventScroll: true });
      return;
    }
    if (host.contains(event.target)) externalFocusRestore = false;
  });
  const externalFocusEl = standRoot.querySelector("[data-network-catalog-external-focus]");
  externalFocusEl?.addEventListener("focus", () => {
    externalFocusRestore = true;
  });

  function createStandPanel() {
    return createNetworkPanel({
      container: host,
      initialLayout: { groups: { global: true, local: true } },
      onNavigate: recordNavigate,
      onLayoutChange: (payload) => {
        if (payload?.groups) recordLayoutChange(payload);
      },
    });
  }

  function bootStandPanel() {
    panel = createStandPanel();
    const boot = applyFixture("overview");
    if (!boot.ok || !host.querySelector(".fl-network-block")) {
      writeStatus(boot.ok ? "Стенд: панель без сетей после overview" : statusLabel(boot.status));
    }
  }

  bootStandPanel();

  for (const button of standRoot.querySelectorAll(FIXTURE_BUTTON_SELECTOR)) {
    button.addEventListener("click", () => {
      const name = button.getAttribute("data-network-catalog-fixture");
      if (name) applyFixture(name);
    });
  }

  for (const button of standRoot.querySelectorAll(COMMAND_BUTTON_SELECTOR)) {
    let restoreExternalAfterCommand = false;
    button.addEventListener("pointerdown", () => {
      restoreExternalAfterCommand = document.activeElement?.matches("[data-network-catalog-external-focus]");
    });
    button.addEventListener("click", () => {
      const command = button.getAttribute("data-network-catalog-command");
      if (command === "clear-journal") {
        clearJournalDisplay();
        return;
      }
      if (command === "reset") {
        resetStand();
        return;
      }
      if (command === "add-remove") {
        blockPanelFocusRestore = restoreExternalAfterCommand;
        pending = true;
        try {
          const patch = patchRemoveContributionAndAddNeighbor(
            lastAppliedVersion,
            lastAppliedVersion + 1,
          );
          applyPatchEnvelope(patch);
        } finally {
          pending = false;
          if (restoreExternalAfterCommand) {
            externalFocusEl?.focus({ preventScroll: true });
          }
          queueMicrotask(() => {
            blockPanelFocusRestore = false;
          });
        }
      }
    });
  }

  function readStandLifecycleState() {
    return {
      mounted: standRoot.dataset.networkCatalogMounted === "true",
      panelAlive: panel !== null,
      lastDestroyedInstanceId,
    };
  }

  function remountStandPanel() {
    instanceId = crypto.randomUUID();
    fixtureName = "";
    pending = false;
    setDataInvocations = 0;
    recoveryCount = 0;
    recovering = false;
    lastAppliedVersion = 0;
    lastSessionId = FIXTURE_SESSION;
    anchors.clear();
    navigateJournal.length = 0;
    layoutJournal.length = 0;
    writeStatus("");
    clearJournalDisplay();
    bootStandPanel();
    standRoot.dataset.networkCatalogMounted = "true";
    window.__flNetworkCatalogTest.ready = true;
  }

  window.__flNetworkCatalogTest = {
    ready: true,
    readNetworkPanelModuleUrl() {
      return new URL("../widgets/network-panel/index.mjs", import.meta.url).pathname;
    },
    destroyStand() {
      if (!panel) {
        return { ok: false, status: "not-mounted" };
      }
      lastDestroyedInstanceId = instanceId;
      panel.destroy();
      panel = null;
      standRoot.dataset.networkCatalogMounted = "false";
      window.__flNetworkCatalogTest.ready = false;
      return { ok: true };
    },
    remountStand() {
      if (panel) {
        return { ok: false, reason: "panel-active" };
      }
      remountStandPanel();
      return { ok: true };
    },
    readStandLifecycle: readStandLifecycleState,
    readProbe() {
      const snapshot = snapshotForFixtureName(fixtureName || "overview");
      const keys = presentationKeys(snapshot);
      return {
        instanceId,
        fixtureName,
        localNetworkKey: keys.localNetworkKey,
        globalNetworkKey: keys.globalNetworkKey,
        pending,
        setDataInvocations,
        recoveryCount,
        sessionId: lastSessionId,
        version: lastAppliedVersion,
      };
    },
    readStandStatus() {
      return statusEl?.textContent ?? "";
    },
    readForbiddenRequests() {
      return [];
    },
    injectPatch(patchEnvelope) {
      if (!panel) return { ok: false, status: "panel-not-mounted" };
      return applyPatchEnvelope(patchEnvelope);
    },
    preparePatchBaseline(snapshot) {
      if (!panel) return { ok: false, error: "panel-not-mounted" };
      const snap = structuredClone(snapshot);
      if (snap.version <= lastAppliedVersion) {
        snap.version = lastAppliedVersion + 1;
        snap.tick = snap.version;
      }
      const parsed = deliverSnapshot(snap);
      if (!parsed.ok) {
        return { ok: false, error: parsed.status };
      }
      return { ok: true };
    },
    applyOneValuePatch() {
      if (!panel) return { ok: false, status: "panel-not-mounted" };
      const patch = oneValuePatchFromOverview(lastAppliedVersion, lastAppliedVersion + 1);
      return applyPatchEnvelope(patch);
    },
    applyFullRefresh() {
      if (!panel) return { ok: false, status: "panel-not-mounted" };
      const snap = freshOverviewSnapshot(lastAppliedVersion, 7);
      snap.sessionId = lastSessionId;
      return deliverSnapshot(snap);
    },
    deleteActiveContribution() {
      if (!panel) return { ok: false, status: "panel-not-mounted" };
      const patch = patchRemoveContributionOnly(lastAppliedVersion, lastAppliedVersion + 1);
      return applyPatchEnvelope(patch);
    },
    readNavigateJournal() {
      return navigateJournal.map((entry) => structuredClone(entry));
    },
    readLayoutJournal() {
      return layoutJournal.map((entry) => structuredClone(entry));
    },
    resetJournalAccumulators() {
      layoutJournal.length = 0;
    },
    rememberAnchors(keys) {
      for (const key of keys) {
        const node = findBySignalKey(key);
        if (node) anchors.set(key, node);
      }
    },
    anchorsAlive(keys) {
      return keys.every((key) => {
        const node = anchors.get(key);
        if (!node || !node.isConnected) return false;
        return findBySignalKey(key) === node;
      });
    },
    findBySignalKey,
    readUiProbe() {
      const scroller = host.querySelector(".fl-network-panel__scroll");
      const active = document.activeElement;
      return {
        scrollTop: scroller?.scrollTop ?? 0,
        activeTag: active?.tagName ?? "",
        activeId: active?.id ?? "",
        focusInWidget: Boolean(active instanceof Element && host.contains(active)),
        focusExternal: active instanceof Element
          && active.matches("[data-network-catalog-external-focus]"),
        focusFilterField: active?.classList?.contains("fl-input") === true
          && host.contains(active),
        focusNetworkLinksSummary: active instanceof Element
          && active.closest("details.fl-network-block__links")?.querySelector("summary") === active,
        activeSignalKey: active?.dataset?.signalKey
          ?? active?.closest("[data-signal-key]")?.dataset?.signalKey
          ?? null,
        activeDisclosure: active?.dataset?.signalDisclosure === "true"
          || active?.closest("[data-signal-disclosure]")?.dataset?.signalDisclosure === "true",
        activeSourceJump: active?.dataset?.sourceJump === "true",
        filterValue: host.querySelector(".fl-input")?.value ?? "",
        groupsOpen: ["local", "global"].map((key) => (
          document.getElementById(`nw-band-${key}`)?.open ?? false
        )),
        primaryValue: (() => {
          const row = findBySignalKey(primarySignalKey());
          return row?.querySelector(".fl-live-signals__value, strong")?.textContent?.trim() ?? "";
        })(),
      };
    },
  };

  standRoot.dataset.networkCatalogMounted = "true";
}