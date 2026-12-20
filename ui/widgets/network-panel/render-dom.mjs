/** DOM панели «Сети» из снимка Presentation (раскладка 0020/0008). */

import { FILTER_EMPTY_HINT } from "./filter-match.mjs";

const PORT_IN_PATH = "M2 8h8m-3-3 3 3-3 3m6-8v10";
const PORT_OUT_PATH = "M3 3v10m3-5h8m-3-3 3 3-3 3";

function connectionDirections(connection) {
  const label = connection.directionLabel || "";
  return {
    in: label.includes("Вход") || (connection.directions ?? []).includes("in"),
    out: label.includes("Выход") || (connection.directions ?? []).includes("out"),
  };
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

function connectionPorts() {
  const ports = document.createElement("span");
  ports.className = "fl-network-block__ports";
  ports.append(portIcon("in"), portIcon("out"));
  return ports;
}

export function signalValueText(value, runState) {
  if (runState !== "current") return "—";
  if (value === null || value === undefined) return "—";
  return String(value);
}

export function wireLinksSummary(network, connectionCount, scope) {
  const summary = document.createElement("summary");
  const dot = document.createElement("span");
  dot.className = "fl-wire-dot";
  dot.dataset.color = network.color || "";
  dot.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.className = "fl-wire-name";
  if (scope === "global") name.classList.add("fl-wire-name--global");
  name.append(dot, document.createTextNode(network.label));
  const count = document.createElement("small");
  count.setAttribute("aria-label", `Подключений ${connectionCount}`);
  count.textContent = String(connectionCount);
  summary.append(name, count);
  const label = scope === "global"
    ? `Глобальная сеть ${network.label}, подключений ${connectionCount}`
    : `Сеть ${network.label}, подключений ${connectionCount}`;
  summary.setAttribute("aria-label", label);
  return summary;
}

function connectionIdentity(connection, scope, onNavigate) {
  const identity = document.createElement("span");
  identity.className = "fl-network-block__identity";
  const section = document.createElement("small");
  section.textContent = scope === "global" ? "Глобальный раздел" : "Раздел";
  identity.append(section);

  const target = connection.navigationTarget;
  if (target) {
    const jump = document.createElement("button");
    jump.type = "button";
    jump.className = "fl-live-signals__jump";
    jump.dataset.connectionJump = "true";
    jump.textContent = connection.blockLabel;
    const dirs = connection.directionLabel || "подключение";
    jump.setAttribute("aria-label", `${connection.blockLabel}, ${dirs}`);
    const activate = () => onNavigate(target);
    jump.addEventListener("click", activate);
    jump.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      activate();
    });
    identity.append(jump);
  } else {
    const label = document.createElement("span");
    label.textContent = connection.blockLabel;
    identity.append(label);
  }
  return identity;
}

export function connectionList(network, connections, scope, onNavigate) {
  const list = document.createElement("ul");
  list.className = "fl-network-panel__connections";
  list.setAttribute("aria-label", `Подключения к ${network.label}`);
  for (const connection of connections) {
    const line = document.createElement("li");
    line.append(
      connectionIdentity(connection, scope, onNavigate),
      connectionPorts(connection),
    );
    list.append(line);
  }
  return list;
}

function sourceList(signal, contributions, controlsId, onNavigate) {
  const list = document.createElement("dl");
  list.className = "fl-live-signals__sources";
  list.setAttribute("aria-label", `Вклады в ${signal.label}`);
  if (controlsId) list.id = controlsId;
  for (const source of contributions) {
    const line = document.createElement("div");
    const term = document.createElement("dt");
    const target = source.navigationTarget;
    const signed = source.signed ?? contributionText(source.value);
    if (target) {
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "fl-live-signals__jump";
      jump.dataset.sourceJump = "true";
      jump.dataset.signalKey = signal.signalKey;
      jump.textContent = source.label;
      jump.setAttribute("aria-label", `${source.label}, ${signed}`);
      const activate = () => onNavigate(target);
      jump.addEventListener("click", activate);
      jump.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        activate();
      });
      term.append(jump);
    } else {
      term.textContent = source.label;
    }
    const amount = document.createElement("dd");
    amount.textContent = signed;
    line.append(term, amount);
    list.append(line);
  }
  return list;
}

function renderFlatSignal(network, signal, scope, runState, tick) {
  const row = document.createElement("div");
  row.className = "fl-network-block__signal fl-network-block__signal-flat fl-live-signals__row";
  row.dataset.color = network.color || "";
  row.dataset.scope = scope;
  row.dataset.channel = signal.name;
  row.dataset.type = signal.type;
  row.dataset.quality = signal.quality || "normal";
  row.dataset.signalKey = signal.signalKey;
  row.dataset.run = runState;
  if (runState === "current" && Number.isInteger(signal.value)) row.dataset.value = String(signal.value);
  if (tick != null) row.dataset.tick = String(tick);

  const label = document.createElement("span");
  label.className = "fl-live-signals__name";
  label.textContent = signal.label;
  const value = document.createElement("strong");
  value.className = "fl-live-signals__value";
  value.textContent = signalValueText(signal.value, runState);
  row.append(label, value);
  return row;
}

function renderSignalDetails(network, signal, scope, runState, tick, open, controlsId, onNavigate, onSignalToggle) {
  const details = document.createElement("details");
  details.className = "fl-network-block__signal fl-network-panel__signal fl-live-signals__row";
  details.dataset.color = network.color || "";
  details.dataset.scope = scope;
  details.dataset.channel = signal.name;
  details.dataset.type = signal.type;
  details.dataset.quality = signal.quality || "normal";
  details.dataset.signalKey = signal.signalKey;
  details.dataset.run = runState;
  if (runState === "current" && Number.isInteger(signal.value)) details.dataset.value = String(signal.value);
  if (tick != null) details.dataset.tick = String(tick);
  details.open = open;

  const summary = document.createElement("summary");
  summary.dataset.signalDisclosure = "true";
  summary.dataset.signalKey = signal.signalKey;
  if (controlsId) {
    summary.setAttribute("aria-controls", controlsId);
    summary.setAttribute("aria-expanded", open ? "true" : "false");
  }
  const toggle = document.createElement("span");
  toggle.className = "fl-live-signals__toggle";
  const chevron = document.createElement("span");
  chevron.className = "fl-live-signals__chevron";
  chevron.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.className = "fl-live-signals__name";
  name.textContent = signal.label;
  toggle.append(chevron, name);
  const value = document.createElement("strong");
  value.className = "fl-live-signals__value";
  value.textContent = signalValueText(signal.value, runState);
  summary.append(toggle, value);

  const sync = () => {
    summary.setAttribute("aria-expanded", details.open ? "true" : "false");
    onSignalToggle(signal.signalKey, details.open);
  };
  details.addEventListener("toggle", sync);
  const flip = (event) => {
    event.preventDefault();
    event.stopPropagation();
    details.open = !details.open;
    sync();
  };
  summary.addEventListener("click", flip);
  summary.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    flip(event);
  });

  const contributions = signal.contributions ?? [];
  details.append(
    summary,
    sourceList(signal, contributions, controlsId, onNavigate),
  );
  return details;
}

export function renderSignalsColumn(network, signals, scope, runState, tick, openSignals, nextDisclosureId, onNavigate, onSignalToggle) {
  const column = document.createElement("div");
  column.className = "fl-network-block__signals";
  if (signals.length === 0) {
    const empty = document.createElement("div");
    empty.className = "fl-network-block__empty fl-live-signals__row";
    empty.setAttribute("aria-label", "Сигнал и значение отсутствуют");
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
    const open = openSignals.has(signal.signalKey);
    const contributions = signal.contributions ?? [];
    if (contributions.length > 0 || openSignals.has(signal.signalKey)) {
      const controlsId = nextDisclosureId();
      const details = renderSignalDetails(
        network,
        signal,
        scope,
        runState,
        tick,
        open,
        controlsId,
        onNavigate,
        onSignalToggle,
      );
      column.append(details);
    } else {
      column.append(renderFlatSignal(network, signal, scope, runState, tick));
    }
  }
  return column;
}

export function networkRowKey(network, scope) {
  return JSON.stringify([network.networkKey, scope, network.sectionId ?? ""]);
}

export function renderNetworkBlock({
  network,
  scope,
  runState,
  tick,
  connections,
  openNetworkLinks,
  openSignals,
  nextDisclosureId,
  onNavigate,
  onLinksToggle,
  onSignalToggle,
}) {
  const block = document.createElement("div");
  block.className = "fl-network-block fl-network-panel__block";
  block.dataset.color = network.color || "green";
  block.dataset.scope = scope;
  block.dataset.networkId = network.networkKey ?? "";
  block.dataset.network = network.label;
  if (network.sectionId) block.dataset.sectionId = network.sectionId;
  block.dataset.run = runState;
  if ((network.signals ?? []).length === 0) block.dataset.empty = "true";
  if (tick != null) block.dataset.tick = String(tick);
  block.setAttribute("role", "group");
  block.setAttribute("aria-label", network.label);

  const rowKey = networkRowKey(network, scope);
  const links = document.createElement("details");
  links.className = "fl-network-block__links fl-network-panel__disclosure";
  links.dataset.scope = scope;
  links.dataset.networkId = network.networkKey ?? "";
  const connectionRows = connections ?? network.connections ?? [];
  const hasNavigation = connectionRows.some((row) => row.navigationTarget)
    && (network.signals ?? []).length <= 1;
  links.open = openNetworkLinks.has(rowKey) || hasNavigation;
  if (links.open) onLinksToggle(rowKey, true);
  links.addEventListener("toggle", () => onLinksToggle(rowKey, links.open));
  links.append(
    wireLinksSummary(network, connectionRows.length, scope),
    connectionList(network, connectionRows, scope, onNavigate),
  );

  block.append(
    links,
    renderSignalsColumn(
      network,
      network.signals ?? [],
      scope,
      runState,
      tick,
      openSignals,
      nextDisclosureId,
      onNavigate,
      onSignalToggle,
    ),
  );
  return block;
}

export function renderGroupBody({
  scope,
  networks,
  runState,
  tick,
  openNetworkLinks,
  openSignals,
  nextDisclosureId,
  onNavigate,
  onLinksToggle,
  onSignalToggle,
  filterActive = false,
}) {
  const fragment = document.createDocumentFragment();
  for (const network of networks ?? []) {
    fragment.append(renderNetworkBlock({
      network,
      scope,
      runState,
      tick,
      openNetworkLinks,
      openSignals,
      nextDisclosureId,
      onNavigate,
      onLinksToggle,
      onSignalToggle,
    }));
  }
  if (filterActive && fragment.childElementCount === 0) {
    const hint = document.createElement("p");
    hint.className = "fl-field__hint";
    hint.textContent = FILTER_EMPTY_HINT;
    fragment.append(hint);
  }
  return fragment;
}