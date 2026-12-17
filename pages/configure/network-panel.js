/** Правая панель «Сети»: топология до прогона, значения и вклады при тике. */

import { annotateChannels } from "../../src/channel-view.js";

export function networkRowKey(network) {
  return JSON.stringify([
    network.id || "",
    network.scope || "",
    network.sectionId || "",
  ]);
}

/** Ключ раскрытия сигнала: publication из config-editor не несёт scope/sectionId. */
export function signalKey(network, signal) {
  const id = typeof network?.id === "string" ? network.id : "";
  if (id) {
    return JSON.stringify([
      id,
      signal.type || "",
      signal.name || "",
      signal.quality || "normal",
    ]);
  }
  return JSON.stringify([
    network.name || "",
    network.color || "",
    network.scope || "",
    network.sectionId || "",
    signal.type || "",
    signal.name || "",
    signal.quality || "normal",
  ]);
}

function connectionCaption(connection, scope) {
  if (scope === "global" && connection.sectionName) {
    return `${connection.sectionName} · ${connection.blockLabel}`;
  }
  return connection.blockLabel;
}

function resolveJumpTarget(connection, combinatorIndex) {
  if (!connection?.deviceId && !connection?.sectionId) return null;
  const entry = connection.deviceId
    ? combinatorIndex?.entries?.find((item) => item.deviceId === connection.deviceId)
    : null;
  const kind = entry?.kind ?? connection.kind ?? "";
  const view = kind === "event" || connection.view === "events"
    ? "events"
    : (connection.view ?? "code");
  const port = connection.directionLabel?.includes("Вход") ? "Вход" : "Выход";
  if (entry) {
    return {
      sectionId: connection.sectionId,
      view,
      range: entry.range ?? connection.range,
      name: entry.label ?? connection.blockLabel,
      address: connection.address ?? null,
      deviceId: connection.deviceId,
      kind,
      port,
    };
  }
  if (kind === "event" || view === "events" || (view === "code" && connection.range)) {
    return {
      sectionId: connection.sectionId,
      view,
      range: connection.range ?? null,
      name: connection.blockLabel ?? connection.sectionName ?? "",
      address: connection.address ?? null,
      deviceId: connection.deviceId ?? "",
      kind: kind || "event",
      port,
    };
  }
  return null;
}

function contributionText(value) {
  if (!Number.isInteger(value)) return String(value);
  if (value > 0) return `+${value}`;
  if (value < 0) return `\u2212${Math.abs(value)}`;
  return "0";
}

function wireSummary(network) {
  const summary = document.createElement("summary");
  const dot = document.createElement("span");
  dot.className = "fl-wire-dot";
  dot.dataset.color = network.color || "";
  dot.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.className = network.scope === "global" ? "fl-wire-name fl-wire-name--global" : "fl-wire-name";
  name.textContent = network.name;
  summary.append(dot, name);
  if (network.scope === "global") {
    const status = document.createElement("span");
    status.className = "fl-sr";
    status.textContent = "Глобальная сеть";
    summary.append(status);
  }
  return summary;
}

function connectionList(network, connections, scope, combinatorIndex, onJump) {
  const list = document.createElement("ul");
  list.className = "fl-network-panel__connections";
  list.setAttribute("aria-label", `Подключения к ${network.name}`);
  for (const connection of connections) {
    const line = document.createElement("li");
    const jump = document.createElement("button");
    jump.type = "button";
    jump.className = "fl-live-signals__jump";
    jump.dataset.connectionJump = "true";
    jump.textContent = connectionCaption(connection, scope);
    const directions = document.createElement("span");
    directions.textContent = connection.directionLabel || "";
    jump.setAttribute(
      "aria-label",
      `${connectionCaption(connection, scope)}, ${connection.directionLabel || "подключение"}`,
    );
    jump.addEventListener("click", () => {
      const row = resolveJumpTarget(connection, combinatorIndex);
      if (row) onJump(row);
    });
    line.append(jump, directions);
    list.append(line);
  }
  return list;
}

function sourceList(signal, key, onJump) {
  const list = document.createElement("dl");
  list.className = "fl-live-signals__sources";
  list.setAttribute("aria-label", `Вклады в ${signal.label}`);
  for (const source of signal.sources) {
    const line = document.createElement("div");
    const term = document.createElement("dt");
    const jump = document.createElement("button");
    jump.type = "button";
    jump.className = "fl-live-signals__jump";
    jump.dataset.sourceJump = "true";
    jump.dataset.signalKey = key;
    jump.dataset.deviceId = source.deviceId ?? "";
    jump.dataset.port = source.port ?? "";
    jump.textContent = source.label;
    const signed = contributionText(source.value);
    const place = [source.path, source.port].filter(Boolean).join(", ");
    jump.setAttribute("aria-label", place ? `${source.label}, ${place}, ${signed}` : `${source.label}, ${signed}`);
    jump.addEventListener("click", () => onJump(source));
    term.append(jump);
    const amount = document.createElement("dd");
    amount.textContent = signed;
    line.append(term, amount);
    list.append(line);
  }
  return list;
}

function signalTableRows(network, signal, key, open, runState, bundle, groupScope, { onJump, onSignalToggle, disclosureId }) {
  const rows = [];
  const expandable = signal.sources.length > 0;
  const row = document.createElement("tr");
  row.className = "fl-live-signals__row";
  row.dataset.network = network.name;
  row.dataset.color = network.color || "";
  row.dataset.scope = groupScope;
  row.dataset.signal = signal.label;
  row.dataset.channel = signal.name;
  row.dataset.type = signal.type;
  row.dataset.quality = signal.quality || "normal";
  if (runState === "current") row.dataset.value = String(signal.constant);
  row.dataset.run = runState;
  if (bundle) row.dataset.tick = String(bundle.tick);
  if (expandable) row.dataset.signalKey = key;

  const labelCell = document.createElement("td");
  labelCell.className = "fl-signal-id";
  const controls = expandable ? disclosureId(key) : "";
  if (expandable) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "fl-live-signals__toggle";
    button.dataset.signalDisclosure = "true";
    button.dataset.signalKey = key;
    button.setAttribute("aria-expanded", open ? "true" : "false");
    button.setAttribute("aria-controls", controls);
    const chevron = document.createElement("span");
    chevron.className = "fl-live-signals__chevron";
    chevron.setAttribute("aria-hidden", "true");
    const name = document.createElement("span");
    name.className = "fl-live-signals__name";
    name.textContent = signal.label;
    button.append(chevron, name);
    button.addEventListener("click", () => onSignalToggle(key, button, controls));
    labelCell.append(button);
  } else {
    labelCell.textContent = signal.label;
  }
  const valueCell = document.createElement("td");
  valueCell.className = "fl-live-signals__value";
  valueCell.textContent = runState === "current" ? String(signal.constant) : "—";
  row.append(labelCell, valueCell);
  rows.push(row);

  if (expandable) {
    const detail = document.createElement("tr");
    detail.className = "fl-live-signals__detail";
    detail.id = controls;
    detail.dataset.signalKey = key;
    detail.hidden = !open;
    const lead = document.createElement("td");
    const body = document.createElement("td");
    body.colSpan = 1;
    body.append(sourceList(signal, key, onJump));
    detail.append(lead, body);
    rows.push(detail);
  }
  return rows;
}

function bundleNetwork(bundle, network) {
  const list = bundle?.networks ?? [];
  const sameWire = (item) => item.name === network.name && (item.color || "") === (network.color || "");
  if (network.id) {
    const byId = list.find((item) => item.id === network.id);
    if (byId && sameWire(byId)) return byId;
  }
  const matches = list.filter(sameWire);
  if (matches.length === 1) return matches[0];
  if (network.sectionId) {
    const scoped = matches.find((item) => item.sectionId === network.sectionId);
    if (scoped) return scoped;
  }
  if (network.id) return list.find((item) => item.id === network.id);
  return matches[0];
}

function prepareSignals(network, bundle, runState, signalKey) {
  if (!bundle || runState !== "current") return [];
  const live = bundleNetwork(bundle, network);
  const raw = live?.signals ?? [];
  const flat = raw.map((signal) => ({
    ...signal,
    sources: Array.isArray(signal.sources) ? signal.sources : [],
  }));
  const annotated = annotateChannels(flat.map((signal) => ({
    type: signal.type,
    name: signal.name,
    quality: signal.quality,
    constant: signal.constant,
  })));
  return flat.map((signal, index) => {
    const view = annotated[index];
    return {
      ...signal,
      label: view.label,
      sources: signal.sources,
    };
  });
}

function signalMatchesFilter(signal, filter) {
  const needle = filter.toLowerCase();
  return signal.label.toLowerCase().includes(needle)
    || signal.type.toLowerCase().includes(needle)
    || signal.name.toLowerCase().includes(needle)
    || (typeof signal.quality === "string" && signal.quality.toLowerCase().includes(needle));
}

/** Совпадение имени сети оставляет все сигналы; иначе — только подходящие каналы. */
function visibleSignals(network, signals, filter) {
  if (!filter) return signals;
  if (network.name.toLowerCase().includes(filter.toLowerCase())) return signals;
  return signals.filter((signal) => signalMatchesFilter(signal, filter));
}

function renderNetworkNode({
  network,
  connections,
  bundle,
  runState,
  scope,
  filter,
  openSignals,
  closedNetworks,
  combinatorIndex,
  signalKey,
  disclosureId,
  onJump,
  onSignalToggle,
}) {
  const prepared = prepareSignals(network, bundle, runState, signalKey);
  const signals = visibleSignals(network, prepared, filter);
  if (filter) {
    const nameMatch = network.name.toLowerCase().includes(filter);
    if (!nameMatch && signals.length === 0) return null;
  }

  const node = document.createElement("details");
  node.className = "fl-network-panel__disclosure fl-live-signals__row";
  node.dataset.network = network.name;
  node.dataset.color = network.color || "";
  node.dataset.scope = scope;
  node.dataset.networkId = network.id || "";
  if (network.sectionId) node.dataset.sectionId = network.sectionId;
  node.dataset.run = runState;
  if (signals.length === 0) node.dataset.empty = "true";
  if (bundle) node.dataset.tick = String(bundle.tick);
  const key = networkRowKey(network);
  node.open = !closedNetworks.has(key);
  node.addEventListener("toggle", () => {
    if (node.open) closedNetworks.delete(key);
    else closedNetworks.add(key);
  });

  node.append(wireSummary(network));
  node.append(connectionList(network, connections, scope, combinatorIndex, onJump));

  const fragment = document.createDocumentFragment();
  fragment.append(node);

  if (signals.length === 0 && runState === "current") {
    const table = document.createElement("table");
    table.className = "fl-table fl-live-signals fl-network-panel__signals";
    table.dataset.networkPanel = network.name;
    const tbody = document.createElement("tbody");
    const row = document.createElement("tr");
    row.className = "fl-live-signals__row";
    row.dataset.network = network.name;
    row.dataset.scope = scope;
    row.dataset.color = network.color || "";
    row.dataset.empty = "true";
    row.dataset.run = runState;
    if (bundle) row.dataset.tick = String(bundle.tick);
    const labelCell = document.createElement("td");
    labelCell.className = "fl-signal-id";
    labelCell.textContent = "Нет сигналов";
    const valueCell = document.createElement("td");
    valueCell.className = "fl-live-signals__value";
    valueCell.textContent = "—";
    row.append(labelCell, valueCell);
    tbody.append(row);
    table.append(tbody);
    fragment.append(table);
  } else if (signals.length === 0 && runState !== "current") {
    const table = document.createElement("table");
    table.className = "fl-table fl-live-signals fl-network-panel__signals";
    table.dataset.networkPanel = network.name;
    const tbody = document.createElement("tbody");
    const row = document.createElement("tr");
    row.className = "fl-live-signals__row";
    row.dataset.network = network.name;
    row.dataset.scope = scope;
    row.dataset.color = network.color || "";
    row.dataset.quiet = "true";
    row.dataset.run = runState;
    const labelCell = document.createElement("td");
    labelCell.className = "fl-signal-id";
    const valueCell = document.createElement("td");
    valueCell.className = "fl-live-signals__value";
    row.append(labelCell, valueCell);
    tbody.append(row);
    table.append(tbody);
    fragment.append(table);
  } else if (signals.length > 0) {
    const table = document.createElement("table");
    table.className = "fl-table fl-live-signals fl-network-panel__signals";
    table.dataset.networkPanel = network.name;
    const tbody = document.createElement("tbody");
    for (const signal of signals) {
      const keySig = signalKey(network, signal);
      const open = openSignals.has(keySig);
      for (const signalRow of signalTableRows(network, signal, keySig, open, runState, bundle, scope, {
        onJump,
        onSignalToggle,
        disclosureId,
      })) {
        tbody.append(signalRow);
      }
    }
    table.append(tbody);
    fragment.append(table);
  }

  return fragment;
}

export function renderNetworkGroup({
  scope,
  networks,
  connections,
  bundle,
  runState,
  filter,
  emptyText,
  openSignals,
  closedNetworks,
  combinatorIndex,
  signalKey,
  disclosureId,
  onJump,
  onSignalToggle,
}) {
  const body = document.createDocumentFragment();
  const connectionMap = new Map();
  for (const row of connections) {
    if (!row?.networkId) continue;
    const list = connectionMap.get(row.networkId) ?? [];
    list.push(row);
    connectionMap.set(row.networkId, list);
  }
  let count = 0;
  for (const network of networks) {
    const node = renderNetworkNode({
      network,
      connections: connectionMap.get(network.id) ?? [],
      bundle,
      runState,
      scope,
      filter,
      openSignals,
      closedNetworks,
      combinatorIndex,
      signalKey,
      onJump,
      onSignalToggle,
      disclosureId,
    });
    if (node) {
      body.append(node);
      count += 1;
    }
  }
  if (count === 0) {
    const hint = document.createElement("p");
    hint.className = "fl-field__hint";
    hint.textContent = filter ? "Нет сигналов по фильтру" : (emptyText || "Нет сетей");
    body.append(hint);
  }
  return body;
}

export function partitionNetworks(topologyNetworks, activeSectionId) {
  const globalList = [];
  const localList = [];
  for (const network of topologyNetworks ?? []) {
    if (network.scope === "global") {
      globalList.push(network);
      continue;
    }
    if (network.scope !== "local" || network.sectionId === activeSectionId) {
      localList.push(network);
    }
  }
  return { globalList, localList };
}