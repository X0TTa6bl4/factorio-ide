/** Правая панель «Сети»: топология до прогона, значения и вклады при тике. */

import { annotateChannels } from "../../src/channel-view.js";

const PORT_IN_PATH = "M2 8h8m-3-3 3 3-3 3m6-8v10";
const PORT_OUT_PATH = "M3 3v10m3-5h8m-3-3 3 3-3 3";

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

function connectionDirections(connection) {
  const label = connection.directionLabel || "";
  return {
    in: label.includes("Вход"),
    out: label.includes("Выход"),
  };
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

function portIcon(kind) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("role", "img");
  svg.classList.add(kind === "in" ? "fl-network-block__port--in" : "fl-network-block__port--out");
  svg.setAttribute("aria-label", kind === "in" ? "Вход" : "Выход");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", kind === "in" ? PORT_IN_PATH : PORT_OUT_PATH);
  svg.append(path);
  return svg;
}

function connectionPorts(connection) {
  const ports = document.createElement("span");
  ports.className = "fl-network-block__ports";
  const { in: hasIn, out: hasOut } = connectionDirections(connection);
  if (hasIn) ports.append(portIcon("in"));
  if (hasOut) ports.append(portIcon("out"));
  if (!hasIn && !hasOut) ports.append(document.createElement("span"));
  return ports;
}

function connectionIdentity(connection, scope, combinatorIndex, onJump) {
  const identity = document.createElement("span");
  identity.className = "fl-network-block__identity";
  if (scope === "global" && connection.sectionName) {
    const section = document.createElement("small");
    section.textContent = connection.sectionName;
    identity.append(section);
  } else if (connection.sectionName && scope !== "global") {
    const section = document.createElement("small");
    section.textContent = connection.sectionName;
    identity.append(section);
  }
  const jumpTarget = resolveJumpTarget(connection, combinatorIndex);
  if (jumpTarget) {
    const jump = document.createElement("button");
    jump.type = "button";
    jump.className = "fl-live-signals__jump";
    jump.dataset.connectionJump = "true";
    jump.textContent = connection.blockLabel;
    const dirs = connection.directionLabel || "подключение";
    jump.setAttribute("aria-label", `${connection.blockLabel}, ${dirs}`);
    jump.addEventListener("click", () => onJump(jumpTarget));
    identity.append(jump);
  } else {
    const label = document.createElement("span");
    label.textContent = connection.blockLabel;
    identity.append(label);
  }
  return identity;
}

function connectionList(network, connections, scope, combinatorIndex, onJump) {
  const list = document.createElement("ul");
  list.className = "fl-network-panel__connections";
  list.setAttribute("aria-label", `Подключения к ${network.name}`);
  for (const connection of connections) {
    const line = document.createElement("li");
    line.append(
      connectionIdentity(connection, scope, combinatorIndex, onJump),
      connectionPorts(connection),
    );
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

function signalValueText(signal, runState) {
  if (runState !== "current") return "—";
  return String(signal.constant);
}

function wireLinksSummary(network, connectionCount) {
  const summary = document.createElement("summary");
  const dot = document.createElement("span");
  dot.className = "fl-wire-dot";
  dot.dataset.color = network.color || "";
  dot.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.className = "fl-wire-name";
  if (network.scope === "global") name.classList.add("fl-wire-name--global");
  name.append(dot, document.createTextNode(network.name));
  const count = document.createElement("small");
  count.setAttribute("aria-label", `Подключений ${connectionCount}`);
  count.textContent = String(connectionCount);
  summary.append(name, count);
  if (network.scope === "global") {
    summary.setAttribute("aria-label", `Глобальная сеть ${network.name}, подключений ${connectionCount}`);
  }
  return summary;
}

function decorateSignalNode(node, network, signal, key, runState, bundle, groupScope) {
  node.dataset.network = network.name;
  node.dataset.color = network.color || "";
  node.dataset.scope = groupScope;
  node.dataset.signal = signal.label;
  node.dataset.channel = signal.name;
  node.dataset.type = signal.type;
  node.dataset.quality = signal.quality || "normal";
  node.dataset.signalKey = key;
  if (runState === "current") node.dataset.value = String(signal.constant);
  node.dataset.run = runState;
  if (bundle) node.dataset.tick = String(bundle.tick);
}

function renderFlatSignal(network, signal, key, runState, bundle, scope) {
  const row = document.createElement("div");
  row.className = "fl-network-block__signal fl-network-block__signal-flat fl-live-signals__row";
  decorateSignalNode(row, network, signal, key, runState, bundle, scope);
  const label = document.createElement("span");
  label.className = "fl-live-signals__name";
  label.textContent = signal.label;
  const value = document.createElement("strong");
  value.className = "fl-live-signals__value";
  value.textContent = signalValueText(signal, runState);
  row.append(label, value);
  return row;
}

function renderSignalDetails(network, signal, key, open, runState, bundle, scope, { onJump, onSignalToggle, disclosureId }) {
  const details = document.createElement("details");
  details.className = "fl-network-block__signal fl-network-panel__signal fl-live-signals__row";
  decorateSignalNode(details, network, signal, key, runState, bundle, scope);
  details.open = open;
  const summary = document.createElement("summary");
  const controls = disclosureId?.(key) ?? "";
  const toggle = document.createElement("span");
  toggle.className = "fl-live-signals__toggle";
  toggle.dataset.signalDisclosure = "true";
  toggle.dataset.signalKey = key;
  toggle.setAttribute("role", "button");
  toggle.tabIndex = 0;
  if (controls) {
    toggle.setAttribute("aria-controls", controls);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  const chevron = document.createElement("span");
  chevron.className = "fl-live-signals__chevron";
  chevron.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.className = "fl-live-signals__name";
  name.textContent = signal.label;
  toggle.append(chevron, name);
  const value = document.createElement("strong");
  value.className = "fl-live-signals__value";
  value.textContent = signalValueText(signal, runState);
  summary.append(toggle, value);
  const syncExpanded = () => {
    toggle.setAttribute("aria-expanded", details.open ? "true" : "false");
    onSignalToggle(key, details);
  };
  details.addEventListener("toggle", syncExpanded);
  const flip = (event) => {
    event.preventDefault();
    event.stopPropagation();
    details.open = !details.open;
    toggle.setAttribute("aria-expanded", details.open ? "true" : "false");
  };
  toggle.addEventListener("click", flip);
  toggle.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    flip(event);
  });
  summary.addEventListener("click", (event) => {
    if (event.target instanceof HTMLElement && event.target.closest("[data-signal-disclosure]")) {
      event.preventDefault();
    }
  });
  const sources = sourceList(signal, key, onJump);
  if (controls) sources.id = controls;
  details.append(summary, sources);
  return details;
}

function renderSignalsColumn(network, signals, runState, bundle, scope, openSignals, handlers, disclosureId) {
  const column = document.createElement("div");
  column.className = "fl-network-block__signals";
  if (signals.length === 0) {
    const empty = document.createElement("div");
    empty.className = "fl-network-block__empty fl-live-signals__row";
    empty.setAttribute("aria-label", "Сигнал и значение отсутствуют");
    empty.dataset.network = network.name;
    empty.dataset.color = network.color || "";
    empty.dataset.scope = scope;
    empty.dataset.empty = "true";
    if (runState !== "current") empty.dataset.quiet = "true";
    const left = document.createElement("span");
    left.textContent = "—";
    const right = document.createElement("span");
    right.textContent = "—";
    empty.append(left, right);
    column.append(empty);
    return column;
  }
  for (const signal of signals) {
    const keySig = signalKey(network, signal);
    const open = openSignals.has(keySig);
    if (signal.sources.length > 0) {
      column.append(renderSignalDetails(network, signal, keySig, open, runState, bundle, scope, { ...handlers, disclosureId }));
    } else {
      column.append(renderFlatSignal(network, signal, keySig, runState, bundle, scope));
    }
  }
  return column;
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

function networkBlockSelector(scope, networkId) {
  return `div.fl-network-block[data-scope="${scope}"][data-network-id="${networkId}"]`;
}

function renderNetworkNode({
  network,
  connections,
  bundle,
  runState,
  scope,
  filter,
  openSignals,
  openNetworkLinks,
  combinatorIndex,
  signalKey,
  onJump,
  onSignalToggle,
  disclosureId,
}) {
  const prepared = prepareSignals(network, bundle, runState, signalKey);
  const signals = visibleSignals(network, prepared, filter);
  if (filter) {
    const nameMatch = network.name.toLowerCase().includes(filter);
    if (!nameMatch && signals.length === 0) return null;
  }

  const block = document.createElement("div");
  block.className = "fl-network-block fl-network-panel__block";
  block.dataset.color = network.color || "green";
  block.dataset.scope = scope;
  block.dataset.networkId = network.id || "";
  block.dataset.network = network.name;
  if (network.sectionId) block.dataset.sectionId = network.sectionId;
  block.dataset.run = runState;
  if (signals.length === 0) block.dataset.empty = "true";
  if (bundle) block.dataset.tick = String(bundle.tick);
  block.setAttribute("role", "group");
  block.setAttribute("aria-label", network.name);

  const rowKey = networkRowKey(network);
  const links = document.createElement("details");
  links.className = "fl-network-block__links fl-network-panel__disclosure";
  links.dataset.network = network.name;
  links.dataset.color = network.color || "";
  links.dataset.scope = scope;
  links.dataset.networkId = network.id || "";
  if (network.sectionId) links.dataset.sectionId = network.sectionId;
  links.open = openNetworkLinks.has(rowKey);
  links.addEventListener("toggle", () => {
    if (links.open) openNetworkLinks.add(rowKey);
    else openNetworkLinks.delete(rowKey);
  });

  links.append(
    wireLinksSummary(network, connections.length),
    connectionList(network, connections, scope, combinatorIndex, onJump),
  );

  block.append(
    links,
    renderSignalsColumn(network, signals, runState, bundle, scope, openSignals, { onJump, onSignalToggle }, disclosureId),
  );
  return block;
}

function updateConnectionJump(button, connection, combinatorIndex, onJump) {
  const jumpTarget = resolveJumpTarget(connection, combinatorIndex);
  button.onclick = jumpTarget ? () => onJump(jumpTarget) : null;
}

function sectionLabelText(connection, scope) {
  if (scope === "global" && connection.sectionName) return connection.sectionName;
  if (connection.sectionName && scope !== "global") return connection.sectionName;
  return "";
}

function refreshConnectionLine(line, connection, scope, combinatorIndex, onJump) {
  const identity = line.querySelector(".fl-network-block__identity");
  const ports = line.querySelector(".fl-network-block__ports");
  if (!identity || !ports) return false;
  const sectionText = sectionLabelText(connection, scope);
  let section = identity.querySelector("small");
  if (sectionText) {
    if (!section) {
      section = document.createElement("small");
      identity.prepend(section);
    }
    section.textContent = sectionText;
  } else if (section) section.remove();

  const jumpTarget = resolveJumpTarget(connection, combinatorIndex);
  let jump = identity.querySelector("button[data-connection-jump]");
  const plain = identity.querySelector(":scope > span:not(small)");
  if (jumpTarget) {
    if (!jump) {
      plain?.remove();
      jump = document.createElement("button");
      jump.type = "button";
      jump.className = "fl-live-signals__jump";
      jump.dataset.connectionJump = "true";
      identity.append(jump);
    }
    jump.textContent = connection.blockLabel;
    const dirs = connection.directionLabel || "подключение";
    jump.setAttribute("aria-label", `${connection.blockLabel}, ${dirs}`);
    updateConnectionJump(jump, connection, combinatorIndex, onJump);
  } else {
    jump?.remove();
    const label = plain ?? document.createElement("span");
    label.textContent = connection.blockLabel;
    if (!plain) identity.append(label);
  }

  const { in: hasIn, out: hasOut } = connectionDirections(connection);
  let inIcon = ports.querySelector(".fl-network-block__port--in");
  let outIcon = ports.querySelector(".fl-network-block__port--out");
  if (hasIn && !inIcon) {
    inIcon = portIcon("in");
    ports.prepend(inIcon);
  } else if (!hasIn && inIcon) inIcon.remove();
  if (hasOut && !outIcon) {
    outIcon = portIcon("out");
    ports.append(outIcon);
  } else if (!hasOut && outIcon) outIcon.remove();
  return true;
}

function refreshConnectionsList(links, connections, scope, combinatorIndex, onJump) {
  if (!(links instanceof HTMLElement)) return;
  const focused = document.activeElement;
  const focusedInList = focused instanceof HTMLElement
    && focused.matches("[data-connection-jump]")
    && links.contains(focused)
    ? focused
    : null;
  let list = links.querySelector(".fl-network-panel__connections");
  const network = {
    name: links.dataset.network ?? "",
    color: links.dataset.color ?? "",
    id: links.dataset.networkId ?? "",
  };
  const count = links.querySelector("summary small");
  if (count) {
    count.textContent = String(connections.length);
    count.setAttribute("aria-label", `Подключений ${connections.length}`);
  }
  if (!list) {
    links.append(connectionList(network, connections, scope, combinatorIndex, onJump));
    return;
  }
  const rows = [...list.children];
  const focusIndex = focusedInList ? rows.findIndex((row) => row.contains(focusedInList)) : -1;
  if (rows.length !== connections.length) {
    list.replaceWith(connectionList(network, connections, scope, combinatorIndex, onJump));
    if (focusIndex >= 0) {
      const nextList = links.querySelector(".fl-network-panel__connections");
      const nextJump = nextList?.children[focusIndex]?.querySelector("[data-connection-jump]");
      nextJump?.focus();
    }
    return;
  }
  for (let index = 0; index < connections.length; index += 1) {
    const connection = connections[index];
    const line = rows[index];
    if (!refreshConnectionLine(line, connection, scope, combinatorIndex, onJump)) {
      const jump = line?.querySelector("button[data-connection-jump]");
      if (jump) {
        jump.textContent = connection.blockLabel;
        const dirs = connection.directionLabel || "подключение";
        jump.setAttribute("aria-label", `${connection.blockLabel}, ${dirs}`);
        updateConnectionJump(jump, connection, combinatorIndex, onJump);
      }
    }
  }
  if (focusedInList && links.contains(focusedInList)) focusedInList.focus();
}

function syncSignalNode(node, network, signal, key, bundle, runState, onJump) {
  const valueNode = node.querySelector(".fl-live-signals__value");
  if (valueNode) valueNode.textContent = signalValueText(signal, runState);
  if (runState === "current") node.dataset.value = String(signal.constant);
  if (bundle) node.dataset.tick = String(bundle.tick);
  const detail = node.matches("details") ? node : null;
  if (detail) {
    let list = detail.querySelector(".fl-live-signals__sources");
    const sourceCount = signal.sources.length;
    const rowCount = list ? list.children.length : 0;
    if (!list || rowCount !== sourceCount) {
      const controls = detail.querySelector("[data-signal-disclosure]")?.getAttribute("aria-controls") || "";
      list?.remove();
      const fresh = sourceList(signal, key, onJump);
      if (controls) fresh.id = controls;
      detail.append(fresh);
      list = fresh;
    }
    const amounts = [...list.querySelectorAll("dd")];
    signal.sources.forEach((source, index) => {
      if (amounts[index]) amounts[index].textContent = contributionText(source.value);
      const jump = amounts[index]?.previousElementSibling?.querySelector?.("[data-source-jump]")
        ?? list.querySelectorAll("[data-source-jump]")[index];
      if (jump) {
        jump.dataset.deviceId = source.deviceId ?? "";
        jump.dataset.port = source.port ?? "";
        jump.onclick = () => onJump(source);
      }
    });
  }
}

function ensureSignalsColumn(block, network, signals, bundle, runState, scope, openSignals, signalKey, handlers, disclosureId) {
  let column = block.querySelector(".fl-network-block__signals");
  if (!column) {
    column = renderSignalsColumn(network, signals, runState, bundle, scope, openSignals, handlers, disclosureId);
    block.append(column);
    return;
  }
  const empty = column.querySelector(".fl-network-block__empty");
  if (signals.length === 0) {
    if (!empty) {
      column.replaceChildren();
      const placeholder = document.createElement("div");
      placeholder.className = "fl-network-block__empty fl-live-signals__row";
      placeholder.setAttribute("aria-label", "Сигнал и значение отсутствуют");
      placeholder.dataset.network = network.name;
      placeholder.dataset.color = network.color || "";
      placeholder.dataset.scope = scope;
      placeholder.dataset.empty = "true";
      if (runState !== "current") placeholder.dataset.quiet = "true";
      const left = document.createElement("span");
      left.textContent = "—";
      const right = document.createElement("span");
      right.textContent = "—";
      placeholder.append(left, right);
      column.append(placeholder);
    } else {
      for (const child of [...column.children]) {
        if (child !== empty) child.remove();
      }
      if (runState !== "current") empty.dataset.quiet = "true";
      else delete empty.dataset.quiet;
    }
    return;
  }
  empty?.remove();
  const { onJump, onSignalToggle } = handlers;
  const live = new Set();
  for (const signal of signals) {
    const key = signalKey(network, signal);
    live.add(key);
    let node = [...column.children].find((item) => item.dataset.signalKey === key);
    if (!node) {
      if (signal.sources.length > 0) {
        node = renderSignalDetails(
          network,
          signal,
          key,
          openSignals.has(key),
          runState,
          bundle,
          scope,
          { onJump, onSignalToggle, disclosureId },
        );
      } else {
        node = renderFlatSignal(network, signal, key, runState, bundle, scope);
      }
      column.append(node);
    } else if (signal.sources.length > 0 && !node.matches("details")) {
      node.replaceWith(renderSignalDetails(
        network,
        signal,
        key,
        openSignals.has(key),
        runState,
        bundle,
        scope,
        { onJump, onSignalToggle, disclosureId },
      ));
    } else {
      syncSignalNode(node, network, signal, key, bundle, runState, onJump);
    }
  }
  for (const child of [...column.children]) {
    if (child.dataset.signalKey && !live.has(child.dataset.signalKey)) child.remove();
  }
}

/** Обновляет значения сигналов и вкладов при тике без пересоздания блоков. */
function networkMatchesFilter(network, bundle, runState, filter, signalKey) {
  if (!filter) return true;
  const prepared = prepareSignals(network, bundle, runState, signalKey);
  const signals = visibleSignals(network, prepared, filter);
  const nameMatch = network.name.toLowerCase().includes(filter);
  return nameMatch || signals.length > 0;
}

export function syncSignalRunValues(container, options) {
  if (!container || options.runState !== "current" || !options.bundle) return;
  const {
    scope,
    networks,
    filter,
    bundle,
    runState,
    signalKey,
    onJump,
    onSignalToggle,
    openSignals,
    disclosureId,
  } = options;
  const handlers = { onJump, onSignalToggle, signalKey, disclosureId };
  for (const network of networks ?? []) {
    if (filter && !networkMatchesFilter(network, bundle, runState, filter, signalKey)) continue;
    const block = container.querySelector(networkBlockSelector(scope, network.id));
    if (!block) continue;
    if (bundle) block.dataset.tick = String(bundle.tick);
    const prepared = prepareSignals(network, bundle, runState, signalKey);
    const signals = visibleSignals(network, prepared, filter);
    ensureSignalsColumn(block, network, signals, bundle, runState, scope, openSignals, signalKey, handlers, disclosureId);
  }
}

/**
 * Обновляет подключения сетей без пересоздания раскрытий и столбца сигналов.
 */
export function syncNetworkGroupBody(container, options) {
  if (!container) return { replaced: true, patched: 0 };
  const {
    scope,
    networks,
    connections,
    combinatorIndex,
    onJump,
    filter,
    emptyText,
  } = options;
  const connectionMap = new Map();
  for (const row of connections ?? []) {
    if (!row?.networkId) continue;
    const list = connectionMap.get(row.networkId) ?? [];
    list.push(row);
    connectionMap.set(row.networkId, list);
  }
  let visible = 0;
  const liveIds = new Set();
  for (const network of networks ?? []) {
    const prepared = options.bundle && options.runState === "current"
      ? prepareSignals(network, options.bundle, options.runState, options.signalKey)
      : [];
    const signalList = visibleSignals(network, prepared, filter);
    if (filter) {
      const nameMatch = network.name.toLowerCase().includes(filter);
      if (!nameMatch && signalList.length === 0) continue;
    }
    liveIds.add(network.id);
    visible += 1;
    let block = container.querySelector(networkBlockSelector(scope, network.id));
    if (!block) {
      container.replaceChildren(renderNetworkGroup(options));
      return { replaced: true, patched: 0 };
    }
    const links = block.querySelector("details.fl-network-block__links");
    const summaryName = links?.querySelector(".fl-wire-name");
    if (summaryName && summaryName.textContent !== network.name) summaryName.textContent = network.name;
    refreshConnectionsList(
      links,
      connectionMap.get(network.id) ?? [],
      scope,
      combinatorIndex,
      onJump,
    );
    block.dataset.run = options.runState ?? "";
    if (signalList.length === 0) block.dataset.empty = "true";
    else delete block.dataset.empty;
    ensureSignalsColumn(
      block,
      network,
      signalList,
      options.bundle ?? null,
      options.runState,
      scope,
      options.openSignals,
      options.signalKey,
      { onJump: options.onJump, onSignalToggle: options.onSignalToggle },
      options.disclosureId,
    );
  }
  for (const node of [...container.querySelectorAll(`div.fl-network-block[data-scope="${scope}"]`)]) {
    if (!liveIds.has(node.dataset.networkId ?? "")) node.remove();
  }
  if (visible === 0) {
    container.replaceChildren(renderNetworkGroup(options));
    return { replaced: true, patched: 0 };
  }
  const hints = [...container.querySelectorAll(":scope > .fl-field__hint")];
  for (const hint of hints) hint.remove();
  return { replaced: false, patched: visible };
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
  openNetworkLinks,
  combinatorIndex,
  signalKey,
  onJump,
  onSignalToggle,
  disclosureId,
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
      openNetworkLinks,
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