import {
  applyPresentationDelivery,
  createPresentationConsumer,
} from "../../../src/modules/network-presentation/application/index.mjs";
import { renderGroupBody } from "./render-dom.mjs";
import { syncGroupNetworks } from "./sync-dom.mjs";
import {
  FILTER_EMPTY_HINT,
  filterNetworkList,
  visibleSignalCountInGroups,
} from "./filter-match.mjs";
import {
  createDomBudgetMetrics,
  readDomBudgetMetrics as cloneDomBudgetMetrics,
  resetDomBudgetMetrics as zeroDomBudgetMetrics,
} from "./dom-budget.mjs";
import { NETWORK_WIDGET_STUB_MARKER } from "./constants.mjs";

const GROUP_META = [
  { key: "global", title: "Глобальные сети" },
  { key: "local", title: "Сети раздела" },
];

function domIdPrefixForContainer(container) {
  if (container?.id === "network-widget-host-secondary") return "nw-sec-";
  return "";
}

function defaultGroupOpen(layout, key) {
  const groups = layout?.groups;
  if (groups && Object.hasOwn(groups, key)) return Boolean(groups[key]);
  return true;
}

function assertMountContainer(container) {
  if (!container || typeof container.appendChild !== "function") {
    throw new Error(NETWORK_WIDGET_STUB_MARKER);
  }
}

function widgetStatus(result) {
  if (result.status === "applied") return { ok: true, status: "applied" };
  return { ok: false, status: result.status, field: result.field };
}

export function mountNetworkPanel(options) {
  assertMountContainer(options?.container);
  const container = options.container;
  const domIdPrefix = domIdPrefixForContainer(container);
  let layoutPrefs = structuredClone(options.initialLayout ?? {});
  let destroyed = false;
  let suppressLayoutEvents = false;
  let layoutSink = options.onLayoutChange ?? (() => {});
  const emitLayoutChange = (payload) => {
    if (destroyed || sessionLayoutMute || suppressLayoutEvents || programmaticGroupUpdate) return;
    layoutSink(payload);
  };
  let navigateSink = options.onNavigate ?? (() => {});
  const emitNavigate = (target) => {
    if (destroyed) return;
    navigateSink(target);
  };

  const consumer = createPresentationConsumer();
  let trackedSessionId = null;
  let lastDeliveryType = null;
  let programmaticGroupUpdate = false;
  let sessionLayoutMute = false;
  let suppressDisclosureEvents = false;
  /** @type {{ links: Set<string>, signals: Set<string> } | null} */
  let filterDisclosureSnapshot = null;
  let lastFilterNeedle = "";
  const domBudget = createDomBudgetMetrics();
  let disclosureCounter = 0;
  const openSignals = new Set();
  const openNetworkLinks = new Set();
  const groupOpen = new Map(GROUP_META.map(({ key }) => [
    key,
    defaultGroupOpen(layoutPrefs, key),
  ]));

  const root = document.createElement("section");
  root.className = "fl-panel fl-network-widget-root fl-network-panel";
  root.style.display = "flex";
  root.style.flexDirection = "column";
  root.style.flex = "1 1 auto";
  root.style.minHeight = "0";

  const filterField = document.createElement("label");
  filterField.className = "fl-field";
  filterField.append(document.createTextNode("Фильтр"));
  const filterInput = document.createElement("input");
  filterInput.type = "text";
  filterInput.className = "fl-input";
  filterInput.autocomplete = "off";
  filterInput.spellcheck = false;
  filterInput.placeholder = "Сеть или сигнал";
  filterField.append(filterInput);

  const scroller = document.createElement("div");
  scroller.className = "fl-network-panel__scroll fl-signal-scroll";
  scroller.tabIndex = 0;
  scroller.setAttribute("role", "region");
  scroller.setAttribute("aria-label", "Глобальные сети и сети раздела");
  scroller.style.flex = "1 1 auto";
  scroller.style.minHeight = "0";
  scroller.style.overflow = "auto";

  const tree = document.createElement("div");
  tree.className = "fl-network-panel__tree";
  tree.dataset.networkPanel = "true";

  const groupBodies = new Map();
  const groupDetails = new Map();
  const groupFilterStash = new Map();

  for (const meta of GROUP_META) {
    const details = document.createElement("details");
    details.className = "fl-network-panel__group";
    details.id = `${domIdPrefix}nw-band-${meta.key}`;
    details.open = groupOpen.get(meta.key) ?? true;
    const summary = document.createElement("summary");
    summary.id = `${domIdPrefix}nw-group-${meta.key}`;
    summary.dataset.networkGroup = meta.key;
    summary.dataset.signalGroup = meta.key;
    summary.textContent = meta.title;
    summary.setAttribute("aria-controls", details.id);
    summary.setAttribute("aria-expanded", details.open ? "true" : "false");
    const body = document.createElement("div");
    body.className = "fl-network-panel__group-body";
    body.dataset.signalBody = meta.key;
    const stash = document.createElement("div");
    stash.className = "fl-network-panel__filter-stash";
    stash.hidden = true;
    details.append(summary, body, stash);
    groupFilterStash.set(meta.key, stash);
    summary.addEventListener("click", () => {
      if (programmaticGroupUpdate || suppressLayoutEvents || sessionLayoutMute) return;
      const nextOpen = !details.open;
      groupOpen.set(meta.key, nextOpen);
      summary.setAttribute("aria-expanded", nextOpen ? "true" : "false");
      emitLayoutChange({ groups: Object.fromEntries(groupOpen) });
    });
    details.addEventListener("toggle", (event) => {
      groupOpen.set(meta.key, details.open);
      summary.setAttribute("aria-expanded", details.open ? "true" : "false");
      if (consumer.snapshot && event.isTrusted && !filterInput.value.trim()) {
        incrementalRenderSnapshot(consumer.snapshot);
      }
    });
    tree.append(details);
    groupBodies.set(meta.key, body);
    groupDetails.set(meta.key, details);
  }

  scroller.append(tree);
  root.append(filterField, scroller);
  container.replaceChildren(root);

  function deliveryFocusOwner(options) {
    return options?.focusOwner === "workspace" ? "workspace" : "widget";
  }

  function networksForGroup(snapshot, metaKey) {
    const group = snapshot.groups?.find((row) => row.key === metaKey);
    const groupOpenNow = groupOpen.get(metaKey) ?? true;
    if (!groupOpenNow) return { networks: [], isFiltering: false };
    let list = group?.networks ?? [];
    if (metaKey === "global") {
      const local = snapshot.groups?.find((row) => row.key === "local")?.networks ?? [];
      const localLabels = new Set(local.map((row) => row.label));
      list = list.filter((network) => {
        if (!localLabels.has(network.label)) return true;
        return (network.signals?.length ?? 0) > 0 || (network.connections?.length ?? 0) > 0;
      });
    }
    return filterNetworkList(list, filterInput.value);
  }

  function findFirstVisibleNetworkLinksSummary() {
    for (const summary of root.querySelectorAll("details.fl-network-block__links > summary")) {
      if (!(summary instanceof HTMLElement)) continue;
      if (summary.offsetParent !== null) return summary;
    }
    return null;
  }

  function reconcileFocusAfterDataChange(previousActive) {
    if (previousActive instanceof Element && previousActive.isConnected && root.contains(previousActive)) {
      return;
    }
    if (previousActive instanceof Element && previousActive.dataset?.sourceJump === "true") {
      const key = previousActive.closest("[data-signal-key]")?.dataset?.signalKey
        ?? previousActive.dataset.signalKey;
      if (key) {
        const row = findSignalRow(key);
        const toggle = row?.querySelector("[data-signal-disclosure]");
        if (toggle?.isConnected) {
          toggle.focus();
          openSignals.add(key);
          return;
        }
      }
    }
    if (
      previousActive instanceof Element
      && (
        previousActive.dataset?.signalDisclosure === "true"
        || previousActive.closest("[data-signal-disclosure]")
      )
    ) {
      const block = previousActive.closest(".fl-network-block");
      const summary = block?.querySelector("details.fl-network-block__links > summary");
      if (summary instanceof HTMLElement && summary.isConnected) {
        summary.focus();
        return;
      }
    }
    const neighbor = findFirstVisibleNetworkLinksSummary();
    if (neighbor) {
      neighbor.focus();
      return;
    }
    filterInput.focus();
  }

  function snapshotDisclosurePrefs() {
    const links = new Set(openNetworkLinks);
    for (const details of root.querySelectorAll(".fl-network-panel__group-body details.fl-network-block__links")) {
      if (!details.open) continue;
      const block = details.closest(".fl-network-block");
      if (!block) continue;
      const scope = block.dataset.scope;
      const networkId = block.dataset.networkId;
      if (!scope || !networkId) continue;
      links.add(JSON.stringify([networkId, scope, block.dataset.sectionId ?? ""]));
    }
    const signals = new Set(openSignals);
    for (const toggle of root.querySelectorAll("[data-signal-disclosure][aria-expanded='true']")) {
      const key = toggle.closest("[data-signal-key]")?.dataset?.signalKey;
      if (key) signals.add(key);
    }
    return { links, signals };
  }

  function restoreDisclosurePrefs(snapshot) {
    openNetworkLinks.clear();
    openSignals.clear();
    for (const key of snapshot.links) openNetworkLinks.add(key);
    for (const key of snapshot.signals) openSignals.add(key);
  }

  function refreshAfterFilterInput() {
    if (!consumer.snapshot || destroyed) return;
    const previousActive = document.activeElement;
    const needle = filterInput.value.trim();
    const previousNeedle = lastFilterNeedle;
    if (needle !== previousNeedle) {
      const prevVisible = visibleSignalCountInGroups(consumer.snapshot.groups, previousNeedle);
      const nextVisible = visibleSignalCountInGroups(consumer.snapshot.groups, needle);
      domBudget.filterTermsCompared += Math.max(0, nextVisible - prevVisible);
      domBudget.filterInputEvents += 1;
      lastFilterNeedle = needle;
    }
    if (needle && !filterDisclosureSnapshot) {
      filterDisclosureSnapshot = snapshotDisclosurePrefs();
    }
    if (!needle && filterDisclosureSnapshot) {
      restoreDisclosurePrefs(filterDisclosureSnapshot);
      filterDisclosureSnapshot = null;
    }
    const redirectedFilterFocus =
      needle.length > 0
      && previousActive instanceof Element
      && previousActive !== filterInput;
    suppressDisclosureEvents = true;
    try {
      incrementalRenderSnapshot(consumer.snapshot);
    } finally {
      suppressDisclosureEvents = false;
    }
    if (redirectedFilterFocus) filterInput.focus();
  }

  filterInput.addEventListener("input", refreshAfterFilterInput);

  function nextDisclosureId() {
    disclosureCounter += 1;
    return `${domIdPrefix}nw-signal-panel-${disclosureCounter}`;
  }

  function onLinksToggle(rowKey, open) {
    if (suppressDisclosureEvents) return;
    if (open) openNetworkLinks.add(rowKey);
    else openNetworkLinks.delete(rowKey);
  }

  function onSignalToggle(signalKey, open) {
    if (suppressDisclosureEvents) return;
    if (open) openSignals.add(signalKey);
    else openSignals.delete(signalKey);
  }

  function applyGroupOpenFromState() {
    const previous = suppressLayoutEvents;
    suppressLayoutEvents = true;
    for (const meta of GROUP_META) {
      const details = groupDetails.get(meta.key);
      const summary = details.querySelector("summary");
      const open = groupOpen.get(meta.key) ?? true;
      details.open = open;
      summary?.setAttribute("aria-expanded", open ? "true" : "false");
    }
    suppressLayoutEvents = previous;
  }

  function renderContext() {
    return {
      openNetworkLinks,
      openSignals,
      nextDisclosureId,
      onNavigate: emitNavigate,
      onLinksToggle,
      onSignalToggle,
      getFilterStash: (scope) => groupFilterStash.get(scope),
    };
  }

  function fullRenderSnapshot(snapshot) {
    domBudget.fullRenderPasses += 1;
    const runState = snapshot.runState ?? "none";
    const tick = snapshot.tick;
    const ctx = renderContext();
    suppressDisclosureEvents = true;
    try {
      for (const meta of GROUP_META) {
        const { networks, isFiltering } = networksForGroup(snapshot, meta.key);
        const body = groupBodies.get(meta.key);
        body.replaceChildren(renderGroupBody({
          scope: meta.key,
          networks,
          runState,
          tick,
          filterActive: isFiltering,
          ...ctx,
        }));
      }
      applyGroupOpenFromState();
    } finally {
      suppressDisclosureEvents = false;
    }
  }

  function incrementalRenderSnapshot(snapshot) {
    const runState = snapshot.runState ?? "none";
    const tick = snapshot.tick;
    const ctx = renderContext();
    suppressDisclosureEvents = true;
    try {
      for (const meta of GROUP_META) {
        const { networks, isFiltering } = networksForGroup(snapshot, meta.key);
        const body = groupBodies.get(meta.key);
        syncGroupNetworks(
          body,
          meta.key,
          networks,
          runState,
          tick,
          ctx,
          domBudget,
          { retainFilteredBlocks: isFiltering },
        );
        if (isFiltering && body.querySelectorAll(":scope > .fl-network-block").length === 0) {
          const hints = body.querySelectorAll(":scope > .fl-field__hint");
          for (const node of hints) node.remove();
          const hint = document.createElement("p");
          hint.className = "fl-field__hint";
          hint.textContent = FILTER_EMPTY_HINT;
          body.append(hint);
        } else {
          for (const hint of body.querySelectorAll(":scope > .fl-field__hint")) hint.remove();
        }
      }
      applyGroupOpenFromState();
    } finally {
      suppressDisclosureEvents = false;
    }
  }

  function resetSessionState(snapshot, layoutOverride) {
    openSignals.clear();
    openNetworkLinks.clear();
    disclosureCounter = 0;
    filterInput.value = "";
    filterDisclosureSnapshot = null;
    lastFilterNeedle = "";
    if (layoutOverride) {
      layoutPrefs = structuredClone(layoutOverride);
    }
    for (const meta of GROUP_META) {
      groupOpen.set(meta.key, defaultGroupOpen(layoutPrefs, meta.key));
    }
    trackedSessionId = snapshot.sessionId;
  }

  function findSignalRow(signalKey) {
    for (const row of root.querySelectorAll("[data-signal-key]")) {
      if (row.dataset.signalKey === signalKey) return row;
    }
    return null;
  }

  function cloneConsumerView(view) {
    return {
      ready: view.ready,
      sessionId: view.sessionId,
      version: view.version,
      tick: view.tick,
      runState: view.runState,
      snapshot: view.snapshot ? structuredClone(view.snapshot) : null,
      journal: [...view.journal],
    };
  }

  function adoptConsumerView(view) {
    consumer.ready = view.ready;
    consumer.sessionId = view.sessionId;
    consumer.version = view.version;
    consumer.tick = view.tick;
    consumer.runState = view.runState;
    consumer.snapshot = view.snapshot ? structuredClone(view.snapshot) : null;
    consumer.journal = [...view.journal];
  }

  function preserveFocus(previousActive, focusOwner) {
    if (!(previousActive instanceof Element)) return;
    if (focusOwner === "workspace" && !root.contains(previousActive)) return;
    if (root.contains(previousActive)) previousActive.focus();
  }

  function dirtyNetworkKeysFromPatch(patch) {
    const keys = new Set();
    for (const op of patch?.operations ?? []) {
      if (op.path?.[0] === "groups" && typeof op.path[3] === "string") {
        keys.add(op.path[3]);
      }
    }
    return [...keys];
  }

  function patchNeedsFullGroupSync(patch) {
    for (const op of patch?.operations ?? []) {
      if (op.path?.[0] !== "groups") continue;
      if (op.op === "remove" && op.path.length <= 4) return true;
      if (op.op === "reorder") return true;
      if (op.op === "upsert" && op.path.length <= 4) return true;
    }
    return false;
  }

  function isSingleNetworkSignalPatch(patch) {
    if (!patch || patchNeedsFullGroupSync(patch)) return false;
    const keys = dirtyNetworkKeysFromPatch(patch);
    if (keys.length !== 1) return false;
    const only = keys[0];
    for (const op of patch.operations ?? []) {
      if (op.path?.[0] !== "groups") return false;
      if (op.path[3] !== only) return false;
      if (op.op === "remove") return false;
    }
    return true;
  }

  function incrementalPatchSnapshot(snapshot, dirtyKeys) {
    const runState = snapshot.runState ?? "none";
    const tick = snapshot.tick;
    const ctx = renderContext();
    suppressDisclosureEvents = true;
    try {
      for (const meta of GROUP_META) {
        const { networks } = networksForGroup(snapshot, meta.key);
        const body = groupBodies.get(meta.key);
        for (const key of dirtyKeys) {
          syncGroupNetworks(
            body,
            meta.key,
            networks,
            runState,
            tick,
            ctx,
            domBudget,
            { onlyNetworkKey: key },
          );
        }
      }
      applyGroupOpenFromState();
    } finally {
      suppressDisclosureEvents = false;
    }
  }

  function applyDomForDelivery(delivery, setDataOptions, previousActive) {
    const scrollTop = scroller.scrollTop;
    const snap = consumer.snapshot;
    if (!snap) return;
    const focusOwner = deliveryFocusOwner(setDataOptions);

    programmaticGroupUpdate = true;
    const sessionChanged = trackedSessionId && trackedSessionId !== snap.sessionId;
    if (delivery.type === "snapshot" && (sessionChanged || !trackedSessionId)) {
      if (sessionChanged) {
        resetSessionState(snap, setDataOptions?.initialLayout);
      }
      trackedSessionId = snap.sessionId;
      fullRenderSnapshot(snap);
    } else if (delivery.type === "snapshot") {
      incrementalRenderSnapshot(snap);
    } else {
      const patch = delivery.patch;
      if (isSingleNetworkSignalPatch(patch)) {
        incrementalPatchSnapshot(snap, dirtyNetworkKeysFromPatch(patch));
      } else {
        incrementalRenderSnapshot(snap);
      }
      if (focusOwner === "widget") reconcileFocusAfterDataChange(previousActive);
    }
    preserveFocus(previousActive, focusOwner);
    scroller.scrollTop = scrollTop;
    if (!trackedSessionId) trackedSessionId = snap.sessionId;
  }

  function deliver(delivery, setDataOptions) {
    if (delivery.type === "snapshot" && setDataOptions?.confirmedSession) {
      delivery = {
        ...delivery,
        meta: { ...(delivery.meta ?? {}), confirmedSession: true },
      };
    }
    const muteLayoutSink =
      delivery.type === "snapshot" && setDataOptions?.confirmedSession === true;
    const layoutSinkBeforeMute = layoutSink;
    if (muteLayoutSink) {
      sessionLayoutMute = true;
      layoutSink = () => {};
    }
    try {
    const previousActive = document.activeElement;
    const previousDeliveryType = lastDeliveryType;
    let result = applyPresentationDelivery(consumer, delivery);
    let syncDom = true;
    if (
      result.status === "ignored"
      && delivery.type === "snapshot"
      && delivery.snapshot
      && consumer.snapshot
      && delivery.snapshot.sessionId === consumer.sessionId
      && delivery.snapshot.version === consumer.version
    ) {
      const samePayload = JSON.stringify(delivery.snapshot) === JSON.stringify(consumer.snapshot);
      if (samePayload && previousDeliveryType === "patch") {
        result = { status: "applied", consumer: cloneConsumerView(consumer) };
        syncDom = false;
      } else if (!samePayload) {
        consumer.snapshot = structuredClone(delivery.snapshot);
        if (delivery.snapshot.tick !== undefined) consumer.tick = delivery.snapshot.tick;
        if (delivery.snapshot.runState) consumer.runState = delivery.snapshot.runState;
        result = { status: "applied", consumer: cloneConsumerView(consumer) };
      }
    }
    adoptConsumerView(result.consumer);
    lastDeliveryType = delivery.type;
    const outcome = widgetStatus(result);
    if (result.status === "applied") {
      if (syncDom) {
        suppressLayoutEvents = true;
        try {
          applyDomForDelivery(delivery, setDataOptions, previousActive);
        } finally {
          suppressLayoutEvents = false;
          programmaticGroupUpdate = false;
        }
      } else {
        preserveFocus(previousActive, deliveryFocusOwner(setDataOptions));
      }
    }
    return outcome;
    } finally {
      if (muteLayoutSink) {
        queueMicrotask(() => {
          queueMicrotask(() => {
            sessionLayoutMute = false;
            layoutSink = layoutSinkBeforeMute;
          });
        });
      }
    }
  }

  function setData(snapshot, options) {
    return deliver({ type: "snapshot", snapshot }, options);
  }

  function patch(patchEnvelope, options) {
    return deliver({ type: "patch", patch: patchEnvelope }, options);
  }

  function destroy() {
    destroyed = true;
    layoutSink = () => {};
    navigateSink = () => {};
    sessionLayoutMute = false;
    container.replaceChildren();
    openSignals.clear();
    openNetworkLinks.clear();
    groupBodies.clear();
    groupDetails.clear();
    groupFilterStash.clear();
    trackedSessionId = null;
    lastDeliveryType = null;
    adoptConsumerView(createPresentationConsumer());
  }

  return {
    setData,
    patch,
    destroy,
    focusFilter: () => filterInput.focus(),
    readDomBudgetMetrics: () => cloneDomBudgetMetrics(domBudget),
    resetDomBudgetMetrics: () => zeroDomBudgetMetrics(domBudget),
  };
}