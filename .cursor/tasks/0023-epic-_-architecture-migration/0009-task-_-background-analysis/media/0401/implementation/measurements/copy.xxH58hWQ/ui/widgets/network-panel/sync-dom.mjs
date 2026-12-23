import {
  connectionList,
  networkRowKey,
  renderNetworkBlock,
  renderSignalsColumn,
  signalValueText,
  wireLinksSummary,
} from "./render-dom.mjs";

function findDirectChildBlock(parent, networkKey) {
  if (!parent) return null;
  for (const block of parent.querySelectorAll(":scope > .fl-network-block")) {
    if (block.dataset.networkId === networkKey) return block;
  }
  return null;
}

function resolveNetworkBlock(body, stash, networkKey) {
  return findDirectChildBlock(body, networkKey) ?? findDirectChildBlock(stash, networkKey);
}

function findSignalRow(root, signalKey) {
  for (const row of root.querySelectorAll(".fl-network-block__signal, .fl-network-block__signal-flat")) {
    if (row.dataset.signalKey === signalKey) return row;
  }
  return null;
}

function contributionCountInRow(row) {
  if (row.classList.contains("fl-network-block__signal-flat")) return 0;
  return row.querySelectorAll(".fl-live-signals__sources dt, dl dt").length;
}

function renderOneSignal(network, signal, scope, runState, tick, ctx) {
  const fragment = renderSignalsColumn(
    network,
    [signal],
    scope,
    runState,
    tick,
    ctx.openSignals,
    ctx.nextDisclosureId,
    ctx.onNavigate,
    ctx.onSignalToggle,
  );
  return fragment.firstElementChild;
}

function updateSignalRow(row, signal, runState, tick, budget) {
  row.dataset.run = runState;
  if (runState === "current" && Number.isInteger(signal.value)) {
    row.dataset.value = String(signal.value);
  } else {
    delete row.dataset.value;
  }
  if (tick != null) row.dataset.tick = String(tick);
  const valueEl = row.querySelector(".fl-live-signals__value, strong");
  if (valueEl) valueEl.textContent = signalValueText(signal.value, runState);
  if (budget) budget.signalRowsUpdated += 1;
}

function signalRowNeedsReplace(existing, signal) {
  const want = (signal.contributions ?? []).length;
  const have = contributionCountInRow(existing);
  if (want !== have) return true;
  if (want > 0 && existing.classList.contains("fl-network-block__signal-flat")) return true;
  if (want === 0 && existing.querySelector("[data-signal-disclosure]")) return true;
  return false;
}

function syncLinksSection(links, network, scope, connectionRows, onNavigate) {
  const wasOpen = links.open;
  links.replaceChildren(
    wireLinksSummary(network, connectionRows.length, scope),
    connectionList(network, connectionRows, scope, onNavigate),
  );
  links.open = wasOpen;
}

function syncSignalsColumn(column, network, scope, runState, tick, ctx, budget) {
  const signals = network.signals ?? [];
  const keepKeys = new Set(signals.map((row) => row.signalKey));
  for (const row of [...column.querySelectorAll(".fl-network-block__signal, .fl-network-block__signal-flat")]) {
    if (!keepKeys.has(row.dataset.signalKey)) row.remove();
  }
  for (const signal of signals) {
    const existing = findSignalRow(column, signal.signalKey);
    if (!existing) {
      column.append(renderOneSignal(network, signal, scope, runState, tick, ctx));
      continue;
    }
    if (signalRowNeedsReplace(existing, signal)) {
      const fresh = renderOneSignal(network, signal, scope, runState, tick, ctx);
      if (fresh?.tagName === "DETAILS") {
        fresh.open = existing.open ?? ctx.openSignals.has(signal.signalKey);
      }
      column.replaceChild(fresh, existing);
      if (budget) budget.signalRowsReplaced += 1;
      continue;
    }
    updateSignalRow(existing, signal, runState, tick, budget);
  }
}

export function syncNetworkBlock(block, network, scope, runState, tick, ctx, budget = null) {
  block.dataset.run = runState;
  if (tick != null) block.dataset.tick = String(tick);
  if ((network.signals ?? []).length === 0) block.dataset.empty = "true";
  else delete block.dataset.empty;

  const rowKey = networkRowKey(network, scope);
  const links = block.querySelector("details.fl-network-block__links");
  if (links) {
    const connectionRows = network.connections ?? [];
    const wasOpen = links.open;
    syncLinksSection(links, network, scope, connectionRows, ctx.onNavigate);
    if (ctx.openNetworkLinks.has(rowKey)) {
      links.open = true;
      ctx.openNetworkLinks.add(rowKey);
    } else {
      links.open = wasOpen;
    }
  }

  const signalsColumn = block.querySelector(".fl-network-block__signals");
  if (signalsColumn) syncSignalsColumn(signalsColumn, network, scope, runState, tick, ctx, budget);
}

function renderBlockIntoBody(body, network, scope, runState, tick, ctx) {
  const block = renderNetworkBlock({
    network,
    scope,
    runState,
    tick,
    openNetworkLinks: ctx.openNetworkLinks,
    openSignals: ctx.openSignals,
    nextDisclosureId: ctx.nextDisclosureId,
    onNavigate: ctx.onNavigate,
    onLinksToggle: ctx.onLinksToggle,
    onSignalToggle: ctx.onSignalToggle,
  });
  body.append(block);
  return block;
}

/**
 * @param {object} [options]
 * @param {string | null} [options.onlyNetworkKey]
 */
export function syncGroupNetworks(body, scope, networks, runState, tick, ctx, budget = null, options = {}) {
  const onlyNetworkKey = options.onlyNetworkKey ?? null;
  const retainFilteredBlocks = options.retainFilteredBlocks === true;
  const stash = retainFilteredBlocks ? ctx.getFilterStash?.(scope) : null;
  const list = networks ?? [];

  if (onlyNetworkKey) {
    const network = list.find((row) => row.networkKey === onlyNetworkKey);
    if (!network) return;
    let block = resolveNetworkBlock(body, stash, onlyNetworkKey);
    if (!block) {
      block = renderBlockIntoBody(body, network, scope, runState, tick, ctx);
    } else if (block.parentElement !== body) {
      body.append(block);
      syncNetworkBlock(block, network, scope, runState, tick, ctx, budget);
    } else {
      syncNetworkBlock(block, network, scope, runState, tick, ctx, budget);
    }
    if (budget) budget.networksSynced += 1;
    return;
  }

  if (budget) budget.allNetworksWalks += 1;

  const desiredKeys = new Set(list.map((row) => row.networkKey));
  for (const block of [...body.querySelectorAll(":scope > .fl-network-block")]) {
    if (desiredKeys.has(block.dataset.networkId)) continue;
    if (stash) {
      for (const jump of block.querySelectorAll("[data-source-jump], [data-connection-jump]")) {
        jump.remove();
      }
      stash.append(block);
    } else {
      block.remove();
    }
  }
  if (!retainFilteredBlocks && stash) {
    for (const block of [...stash.querySelectorAll(":scope > .fl-network-block")]) {
      if (!desiredKeys.has(block.dataset.networkId)) block.remove();
    }
  }

  const fragment = document.createDocumentFragment();
  for (const network of list) {
    let block = resolveNetworkBlock(body, stash, network.networkKey);
    if (!block) {
      block = renderNetworkBlock({
        network,
        scope,
        runState,
        tick,
        openNetworkLinks: ctx.openNetworkLinks,
        openSignals: ctx.openSignals,
        nextDisclosureId: ctx.nextDisclosureId,
        onNavigate: ctx.onNavigate,
        onLinksToggle: ctx.onLinksToggle,
        onSignalToggle: ctx.onSignalToggle,
      });
    } else {
      syncNetworkBlock(block, network, scope, runState, tick, ctx, budget);
    }
    fragment.append(block);
  }
  body.append(fragment);
}