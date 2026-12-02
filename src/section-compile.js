/** Сборка всех разделов проекта в одну схему. Активный раздел и порядок дерева на прогон не влияют. */

import { compareText } from "./compare.js";
import { buildPrepared, checkConfiguration } from "./config-check.js";
import { signalContributors } from "./signal-contributors.js";
import { Circuit } from "./circuit.js";
import { publishCount } from "./channel-view.js";
import { ConfigError } from "./errors.js";
import { EventCombinator } from "./event.js";
import { compileBoundSources } from "./event-script.js";
import { parseNetworkName } from "./network-document.js";
import { focusDraftSection, retypeDraftSection } from "./project-sections.js";
import { Signal } from "./signal-profile.js";

const SECTION_TYPES = new Set(["section", "global-section"]);

function numericId(id) {
  const number = Number(String(id).replace(/^[a-z]+/u, ""));
  return Number.isSafeInteger(number) ? number : 0;
}

function compareId(left, right) {
  return numericId(left) - numericId(right) || compareText(left, right);
}

function walk(nodes, visit, trail = []) {
  for (const node of nodes ?? []) {
    const next = [...trail, node];
    visit(node, next);
    if (Array.isArray(node?.children)) walk(node.children, visit, next);
  }
}

export function countProjectSections(tree) {
  let count = 0;
  walk(tree, (node) => {
    if (SECTION_TYPES.has(node?.type)) count += 1;
  });
  return count;
}

export function sectionPath(tree, id) {
  let found = "";
  walk(tree, (node, trail) => {
    if (found || node?.id !== id) return;
    found = trail.map((item) => item.name).filter((name) => typeof name === "string" && name !== "").join(" / ");
  });
  return found;
}

function listSections(tree) {
  const sections = [];
  walk(tree, (node) => {
    if (SECTION_TYPES.has(node?.type)) sections.push(node);
  });
  sections.sort((left, right) => compareId(left.id, right.id));
  return sections;
}

function lineOf(text, range) {
  if (!range || !Number.isInteger(range.start)) return null;
  const start = Math.max(0, Math.min(text.length, range.start));
  return text.slice(0, start).split("\n").length;
}

function copyRange(range) {
  if (!range || !Number.isInteger(range.start)) return null;
  return { start: range.start, end: Number.isInteger(range.end) ? range.end : range.start };
}

function placeOf(path, line) {
  if (path && line) return `${path}, строка ${line}`;
  if (path) return path;
  if (line) return `Строка ${line}`;
  return "";
}

function annotate(section, path, item, text) {
  const range = copyRange(item.range);
  const line = item.line ?? lineOf(text, range);
  return {
    code: item.code,
    message: item.message,
    field: item.field ?? null,
    expected: item.expected ?? null,
    received: item.received ?? null,
    related: Array.isArray(item.related) ? item.related.slice() : [],
    links: Array.isArray(item.links) ? item.links.map((link) => ({ ...link })) : [],
    range,
    binding: item.binding ?? "document",
    precise: item.precise === true,
    block: item.block ?? null,
    view: item.view ?? "code",
    phase: item.phase ?? null,
    sectionId: section.id,
    sectionName: section.name,
    path,
    line,
    place: placeOf(path, line),
  };
}

function issue(section, path, text, code, message, extra = {}) {
  return annotate(section, path, {
    code,
    message,
    field: extra.field ?? extra.block ?? null,
    expected: extra.expected ?? null,
    range: extra.range ?? null,
    binding: extra.binding ?? "block",
    precise: Boolean(extra.range),
    block: extra.block ?? null,
    view: extra.view ?? "code",
    line: extra.line ?? null,
  }, text);
}

function statementOf(checked, name) {
  return checked.statements.find((statement) => statement.type === "device" && statement.name === name) ?? null;
}

function materialSections(snapshot) {
  const tree = Array.isArray(snapshot?.tree) ? snapshot.tree : null;
  if (!tree) return { tree: null, sections: [] };
  const sections = listSections(tree).map((section) => {
    const active = snapshot.active === section.id;
    const scheme = active && typeof snapshot.scheme === "string" ? snapshot.scheme : (section.scheme ?? "");
    const book = active && snapshot.book ? snapshot.book : (section.book ?? null);
    const scenario = active && snapshot.scenario ? snapshot.scenario : (section.scenario ?? null);
    return {
      id: section.id,
      type: section.type,
      name: section.name,
      scheme: typeof scheme === "string" ? scheme : "",
      book,
      scenario,
    };
  });
  return { tree, sections };
}

function wireNameOf(binding) {
  if (typeof binding?.network === "string" && binding.network !== "") return binding.network;
  if (typeof binding?.port === "string" && binding.port !== "") return binding.port;
  return "";
}

function blocksOf(book) {
  if (!book || typeof book !== "object" || Array.isArray(book) || !Array.isArray(book.blocks)) return [];
  return book.blocks.filter((block) => block && typeof block === "object");
}

function matchSources(section, events) {
  const blocks = blocksOf(section.book);
  const used = new Set();
  const matched = events.map((event) => {
    let block = blocks.find((item, index) => item.name === event.name && !used.has(index));
    let index = block ? blocks.indexOf(block) : -1;
    if (!block && events.length === 1 && blocks.length === 1) {
      block = blocks[0];
      index = 0;
    }
    if (block) used.add(index);
    return { event, block };
  });
  const dangling = blocks.filter((block, index) => !used.has(index));
  let legacy = null;
  if (blocks.length === 0 && events.length === 1 && typeof section.scenario?.source === "string") {
    legacy = section.scenario.source;
  }
  return { matched, dangling, legacy };
}

function bindingUses(section, path, checked, events) {
  const diagnostics = [];
  const uses = [];
  const { matched, dangling, legacy } = matchSources(section, events);
  for (const block of dangling) {
    diagnostics.push(issue(
      section,
      path,
      section.scheme,
      "missing-block",
      `Сценарий хранится без блока ${block.name ?? block.id ?? ""}`.trim(),
      { block: block.name ?? block.id ?? null, view: "events" },
    ));
  }
  const scripts = [];
  for (const pair of matched) {
    const statement = statementOf(checked, pair.event.name);
    const range = statement?.range ?? null;
    const source = pair.block
      ? (typeof pair.block.source === "string" ? pair.block.source : "")
      : (legacy ?? "");
    const bindings = [];
    const seen = new Set();
    const stored = pair.block && Array.isArray(pair.block.bindings) ? pair.block.bindings : [];
    stored.forEach((binding, index) => {
      const name = wireNameOf(binding);
      const parsed = parseNetworkName(name);
      const color = binding?.color;
      if (!parsed || (color !== "red" && color !== "green") || parsed.color !== color) {
        diagnostics.push(issue(
          section,
          path,
          section.scheme,
          parsed ? "wrong-color" : "invalid-name",
          parsed
            ? `Цвет привязки ${name} не совпадает с именем провода`
            : `Привязка ${name || index + 1} не называет провод red_* или green_*`,
          { block: pair.event.name, range, field: pair.event.name },
        ));
        return;
      }
      const key = `${binding.direction}:${color}:${name}`;
      if (seen.has(key) || (binding.direction !== "in" && binding.direction !== "out")) {
        diagnostics.push(issue(
          section,
          path,
          section.scheme,
          binding.direction === "in" || binding.direction === "out" ? "duplicate-binding" : "invalid-binding",
          `Привязка ${name} повторяется или не имеет направления`,
          { block: pair.event.name, range, field: pair.event.name },
        ));
        return;
      }
      seen.add(key);
      uses.push({ name, color });
      bindings.push({
        id: typeof binding.id === "string" && binding.id !== "" ? binding.id : `b${bindings.length + 1}`,
        direction: binding.direction,
        port: typeof binding.port === "string" && binding.port !== "" ? binding.port : name,
        network: name,
        color,
      });
    });
    scripts.push({
      name: pair.event.name,
      kind: "event",
      source,
      bindings,
      range,
    });
  }
  return { diagnostics, uses, scripts };
}

function portUses(checked) {
  const uses = [];
  for (const name of checked.referenced ?? []) {
    const parsed = parseNetworkName(name);
    if (!parsed) continue;
    uses.push({ name, color: parsed.color });
  }
  return uses;
}

function colorNameKey(color, name) {
  return `${color}\u0000${name}`;
}

function emptyPlan() {
  return { globals: [], wires: [], devices: [], events: [] };
}

function buildPlan(bundles) {
  const globalOwners = new Map();
  for (const bundle of bundles) {
    if (!bundle.valid || bundle.section.type !== "global-section") continue;
    for (const use of bundle.uses) {
      const key = colorNameKey(use.color, use.name);
      const owners = globalOwners.get(key) ?? [];
      if (!owners.includes(bundle.section.id)) owners.push(bundle.section.id);
      globalOwners.set(key, owners);
    }
  }
  for (const owners of globalOwners.values()) owners.sort(compareId);

  const globals = [...globalOwners.entries()].map(([key, sections]) => {
    const split = key.indexOf("\u0000");
    return { color: key.slice(0, split), name: key.slice(split + 1), sections };
  }).sort((left, right) => compareText(left.color, right.color) || compareText(left.name, right.name));

  const localWires = [];
  const seenLocal = new Set();
  for (const bundle of bundles) {
    if (!bundle.valid) continue;
    for (const use of bundle.uses) {
      if (globalOwners.has(colorNameKey(use.color, use.name))) continue;
      const key = `${bundle.section.id}\u0000${colorNameKey(use.color, use.name)}`;
      if (seenLocal.has(key)) continue;
      seenLocal.add(key);
      localWires.push({
        sectionId: bundle.section.id,
        color: use.color,
        name: use.name,
      });
    }
  }
  localWires.sort((left, right) => (
    compareId(left.sectionId, right.sectionId)
    || compareText(left.color, right.color)
    || compareText(left.name, right.name)
  ));

  const taken = new Set(globals.map((wire) => wire.name));
  const wires = globals.map((wire) => ({
    scope: "global",
    color: wire.color,
    name: wire.name,
    sections: wire.sections.slice(),
    sectionId: null,
    engineName: wire.name,
  }));
  for (const wire of localWires) {
    const suffix = wire.name.slice(wire.color.length + 1);
    let engineName = taken.has(wire.name) ? `${wire.color}_${wire.sectionId}_${suffix}` : wire.name;
    let extra = 2;
    while (taken.has(engineName)) {
      engineName = `${wire.color}_${wire.sectionId}_${suffix}_${extra}`;
      extra += 1;
    }
    taken.add(engineName);
    wires.push({
      scope: "local",
      color: wire.color,
      name: wire.name,
      sections: [wire.sectionId],
      sectionId: wire.sectionId,
      engineName,
    });
  }
  wires.forEach((wire, index) => {
    wire.id = `n${index + 1}`;
  });
  return { globals, wires, devices: [], events: [] };
}

function sameList(left, right) {
  if (left.length !== right.length) return false;
  return left.every((item, index) => item === right[index]);
}

export function compareWirePlans(before, after) {
  const left = new Map((before?.wires ?? []).map((wire) => [colorNameKey(wire.color, wire.name) + (wire.scope === "global" ? "" : `\u0000${wire.sectionId}`), wire]));
  const right = new Map((after?.wires ?? []).map((wire) => [colorNameKey(wire.color, wire.name) + (wire.scope === "global" ? "" : `\u0000${wire.sectionId}`), wire]));
  const names = new Map();
  for (const wire of [...(before?.wires ?? []), ...(after?.wires ?? [])]) {
    names.set(colorNameKey(wire.color, wire.name), { color: wire.color, name: wire.name });
  }
  const affected = [];
  for (const entry of [...names.values()].sort((one, two) => compareText(one.color, two.color) || compareText(one.name, two.name))) {
    const key = colorNameKey(entry.color, entry.name);
    const beforeWires = [...left.values()].filter((wire) => colorNameKey(wire.color, wire.name) === key);
    const afterWires = [...right.values()].filter((wire) => colorNameKey(wire.color, wire.name) === key);
    const beforeScope = beforeWires.some((wire) => wire.scope === "global")
      ? "global"
      : (beforeWires.length > 0 ? "local" : "absent");
    const afterScope = afterWires.some((wire) => wire.scope === "global")
      ? "global"
      : (afterWires.length > 0 ? "local" : "absent");
    const beforeSections = [...new Set(beforeWires.flatMap((wire) => wire.sections))].sort(compareId);
    const afterSections = [...new Set(afterWires.flatMap((wire) => wire.sections))].sort(compareId);
    if (beforeScope === afterScope && sameList(beforeSections, afterSections) && beforeWires.length === afterWires.length) continue;
    affected.push({
      color: entry.color,
      name: entry.name,
      before: beforeScope,
      after: afterScope,
      beforeSections,
      afterSections,
    });
  }
  return affected;
}

const PORT_FACE = {
  red_input: { direction: "in", port: "Вход", color: "red" },
  green_input: { direction: "in", port: "Вход", color: "green" },
  red_output: { direction: "out", port: "Выход", color: "red" },
  green_output: { direction: "out", port: "Выход", color: "green" },
};

function sectionNames(tree) {
  const names = new Map();
  walk(tree, (node) => {
    if (SECTION_TYPES.has(node?.type) && typeof node.id === "string") names.set(node.id, node.name ?? node.id);
  });
  return names;
}

function blankTypeGroups() {
  return { becomeGlobal: [], becomeLocal: [], stayGlobal: [] };
}

function connectionRows(bundle) {
  const rows = [];
  for (const item of bundle.devices ?? []) {
    const statement = item.name ? statementOf(bundle.checked, item.name) : null;
    for (const [field, face] of Object.entries(PORT_FACE)) {
      const value = item.config?.[field];
      if (!value || value.__mark !== "network" || typeof value.name !== "string") continue;
      rows.push({
        sectionId: bundle.section.id,
        path: bundle.path,
        block: item.name || face.port,
        kind: item.kind,
        direction: face.direction,
        port: face.port,
        name: value.name,
        color: face.color,
        view: "code",
        range: copyRange(statement?.range),
      });
    }
  }
  for (const script of bundle.scripts ?? []) {
    for (const binding of script.bindings ?? []) {
      if (typeof binding.network !== "string" || binding.network === "") continue;
      rows.push({
        sectionId: bundle.section.id,
        path: bundle.path,
        block: script.name || "Событие",
        kind: "event",
        direction: binding.direction === "in" ? "in" : "out",
        port: binding.direction === "in" ? "Вход" : "Выход",
        name: binding.network,
        color: binding.color,
        view: "events",
        range: copyRange(script.range),
      });
    }
  }
  return rows;
}

/** Провода одного раздела и подключения, которые их задают. Сеть в списке одна. */
export function projectWireCatalog(snapshot, sectionId) {
  const inspected = inspectSections(snapshot, {});
  const names = sectionNames(inspected.tree);
  const rows = [];
  for (const bundle of inspected.bundles ?? []) {
    if (!bundle.valid) continue;
    rows.push(...connectionRows(bundle));
  }
  const own = new Set(rows.filter((row) => row.sectionId === sectionId).map((row) => `${row.color}\u0000${row.name}`));
  const byKey = new Map();
  for (const row of rows) {
    const key = `${row.color}\u0000${row.name}`;
    if (!own.has(key)) continue;
    const shared = inspected.plan.wires.find((item) => (
      item.scope === "global" && item.color === row.color && item.name === row.name
    ));
    if (!shared && row.sectionId !== sectionId) continue;
    let wire = byKey.get(key);
    if (!wire) {
      wire = {
        color: row.color,
        name: row.name,
        scope: shared ? "global" : "local",
        owners: (shared?.sections ?? []).map((id) => ({
          id,
          name: names.get(id) ?? id,
          path: sectionPath(inspected.tree, id),
        })),
        uses: [],
      };
      byKey.set(key, wire);
    }
    wire.uses.push({
      sectionId: row.sectionId,
      path: row.path,
      block: row.block,
      kind: row.kind,
      direction: row.direction,
      port: row.port,
      view: row.view,
      range: row.range,
    });
  }
  const wires = [...byKey.values()].sort((left, right) => (
    compareText(left.name, right.name) || compareText(left.color, right.color)
  ));
  for (const wire of wires) {
    wire.uses.sort((left, right) => (
      compareText(left.path, right.path) || compareText(left.block, right.block) || compareText(left.port, right.port)
    ));
  }
  return {
    ok: inspected.diagnostics.length === 0,
    diagnostics: inspected.diagnostics.map((item) => ({ ...item })),
    wires,
  };
}

/** Группы предпросмотра смены типа. Отмена не вызывает эту функцию с записью. */
export function previewTypeChange(snapshot, sectionId, type) {
  const before = previewSectionWires(snapshot);
  if (!before.ok) return { ok: false, diagnostics: before.diagnostics, groups: blankTypeGroups() };
  let drafted = null;
  try {
    drafted = retypeDraftSection(snapshot, sectionId, type);
  } catch (error) {
    return {
      ok: false,
      diagnostics: [],
      groups: blankTypeGroups(),
      message: error instanceof Error ? error.message : "Тип раздела не меняется",
    };
  }
  if (!drafted) return { ok: false, diagnostics: [], groups: blankTypeGroups(), message: "Тип раздела не меняется" };
  const after = previewSectionWires(drafted);
  if (!after.ok) return { ok: false, diagnostics: after.diagnostics, groups: blankTypeGroups() };
  const names = sectionNames(snapshot?.tree);
  const label = (id) => names.get(id) ?? id;
  const groups = blankTypeGroups();
  for (const item of compareWirePlans(before.plan, after.plan)) {
    const sections = (item.after === "absent" ? item.beforeSections : item.afterSections).map(label);
    const row = { color: item.color, name: item.name, sections, others: [] };
    if (item.after === "global" && item.before !== "global") groups.becomeGlobal.push(row);
    else if (item.before === "global" && item.after !== "global") groups.becomeLocal.push(row);
    else if (item.before === "global" && item.after === "global") {
      row.others = item.afterSections.filter((id) => id !== sectionId).map(label);
      groups.stayGlobal.push(row);
    }
  }
  return { ok: true, diagnostics: [], groups };
}

function sourceRecords(section) {
  const blocks = blocksOf(section.book).map((block) => ({
    name: block.name ?? "",
    source: typeof block.source === "string" ? block.source : "",
    bindings: (Array.isArray(block.bindings) ? block.bindings : []).map((binding) => ({
      direction: binding?.direction ?? "",
      port: binding?.port ?? "",
      network: wireNameOf(binding),
      color: binding?.color ?? "",
    })).sort((left, right) => compareText(`${left.direction}:${left.color}:${left.network}`, `${right.direction}:${right.color}:${right.network}`)),
  })).sort((left, right) => compareText(left.name, right.name) || compareText(left.source, right.source));
  const scenario = section.scenario && typeof section.scenario === "object" ? {
    source: section.scenario.source ?? "",
    everyTick: section.scenario.everyTick === true,
    inputChanged: section.scenario.inputChanged === true,
    stateText: section.scenario.stateText ?? "",
    timeoutMs: section.scenario.timeoutMs ?? "",
  } : null;
  return { blocks, scenario };
}

export function sectionSourceKey(snapshot) {
  const { sections } = materialSections(snapshot ?? {});
  return JSON.stringify(sections.map((section) => ({
    id: section.id,
    type: section.type,
    scheme: section.scheme,
    ...sourceRecords(section),
  })));
}

function inspectSections(snapshot, options) {
  const profile = options.profile ?? "base";
  const { tree, sections } = materialSections(snapshot ?? {});
  const diagnostics = [];
  if (!tree) {
    diagnostics.push({
      code: "invalid-project",
      message: "Нет дерева разделов",
      field: null,
      expected: "tree",
      received: null,
      related: [],
      links: [],
      range: null,
      binding: "document",
      precise: false,
      block: null,
      view: "code",
      phase: null,
      sectionId: null,
      sectionName: "",
      path: "",
      line: null,
      place: "",
    });
    return { diagnostics, plan: emptyPlan(), bundles: [], revision: sectionSourceKey(snapshot ?? {}) };
  }
  const bundles = [];
  for (const section of sections) {
    const path = sectionPath(tree, section.id);
    const checked = checkConfiguration(section.scheme, profile);
    const own = checked.diagnostics.map((item) => annotate(section, path, item, section.scheme));
    if (own.length > 0) {
      diagnostics.push(...own);
      bundles.push({ section, path, checked, valid: false, uses: [], scripts: [], devices: [] });
      continue;
    }
    const events = checked.prepared.filter((item) => item.kind === "event" && item.name);
    const bindings = bindingUses(section, path, checked, events);
    if (bindings.diagnostics.length > 0) {
      diagnostics.push(...bindings.diagnostics);
      bundles.push({ section, path, checked, valid: false, uses: [], scripts: [], devices: [] });
      continue;
    }
    const uses = [...portUses(checked), ...bindings.uses];
    bundles.push({
      section,
      path,
      checked,
      valid: true,
      uses,
      scripts: bindings.scripts,
      devices: checked.prepared,
    });
  }
  const plan = buildPlan(bundles);
  let deviceNumber = 1;
  const devices = [];
  const eventPlan = [];
  for (const bundle of bundles) {
    if (!bundle.valid) continue;
    bundle.assigned = [];
    for (const item of bundle.devices) {
      const id = `d${deviceNumber}`;
      deviceNumber += 1;
      const record = {
        id,
        sectionId: bundle.section.id,
        name: item.name ?? null,
        kind: item.kind,
      };
      bundle.assigned.push(record);
      devices.push(record);
      const script = bundle.scripts.find((entry) => entry.name === item.name);
      if (item.kind === "event" && script) {
        eventPlan.push({
          id,
          sectionId: bundle.section.id,
          name: item.name,
          source: script.source,
          bindings: script.bindings,
          range: script.range,
          path: bundle.path,
          section: bundle.section,
        });
      }
    }
  }
  plan.devices = devices;
  plan.outputs = outputLinks(bundles, plan.wires);
  plan.events = eventPlan.map((event) => ({
    id: event.id,
    sectionId: event.sectionId,
    name: event.name,
    source: event.source,
    bindings: event.bindings.map((binding) => ({ ...binding })),
  }));

  const engineHref = options.engineHref ?? "./index.js";
  if (eventPlan.length > 0) {
    const compiled = compileBoundSources(eventPlan.map((event) => ({
      id: event.id,
      source: event.source,
    })), engineHref);
    if (!compiled.ok) {
      const event = eventPlan.find((item) => item.id === compiled.block) ?? eventPlan[0];
      diagnostics.push(issue(
        event.section,
        event.path,
        event.section.scheme,
        compiled.code,
        compiled.message,
        { block: event.name, range: event.range, view: "events" },
      ));
    } else {
      plan.scripts = compiled;
    }
  } else {
    plan.scripts = { ok: true, mode: "plain", blocks: [], moduleSource: "" };
  }
  return { diagnostics, plan, bundles, tree, revision: sectionSourceKey(snapshot ?? {}), eventPlan };
}

function networkMap(bundle, wires) {
  const map = new Map();
  for (const use of bundle.uses) {
    const global = wires.find((wire) => wire.scope === "global" && wire.color === use.color && wire.name === use.name);
    const local = wires.find((wire) => (
      wire.scope === "local"
      && wire.sectionId === bundle.section.id
      && wire.color === use.color
      && wire.name === use.name
    ));
    const wire = global ?? local;
    if (!wire?.network) continue;
    map.set(use.name, wire.network);
  }
  return map;
}

function scriptClass(source) {
  const body = source.trim().replace(/^export\s+/u, "return ");
  return new Function("EventCombinator", "Signal", body)(EventCombinator, Signal);
}

function adoptScript(circuit, deviceId, source) {
  const previous = circuit.devices.find((device) => circuit.deviceId(device) === deviceId);
  const next = new (scriptClass(source))({
    red_input: previous.red_input,
    green_input: previous.green_input,
    red_output: previous.red_output,
    green_output: previous.green_output,
    run: previous.runMode,
    state: previous.state,
  });
  circuit.replaceDevice(previous, next);
}

function buildCircuit(bundles, plan, options) {
  const circuit = new Circuit({
    profile: options.profile ?? "base",
    seed: options.seed ?? 1,
  });
  for (const wire of plan.wires) {
    wire.network = circuit.defineNetwork(wire.engineName, wire.id);
  }
  const added = [];
  for (const bundle of bundles) {
    if (!bundle.valid) continue;
    const built = buildPrepared(bundle.checked.prepared, bundle.checked.peers, networkMap(bundle, plan.wires), bundle.checked.groups);
    built.devices.forEach((item, index) => {
      const id = bundle.assigned[index].id;
      circuit.add(item.device, id);
      added.push({ id, device: item.device, kind: bundle.assigned[index].kind, name: item.name });
    });
    for (const link of built.links) circuit.setPeers(link.event, { receiver: link.receiver });
  }
  for (const event of plan.events) {
    const device = added.find((item) => item.id === event.id)?.device;
    if (!device || event.bindings.length === 0) continue;
    const bindings = [];
    for (const binding of event.bindings) {
      const wire = resolvedWire(plan.wires, event, binding);
      if (!wire) continue;
      bindings.push({
        id: binding.id,
        direction: binding.direction,
        port: binding.port,
        networkId: wire.id,
        network: binding.network,
        color: binding.color,
      });
    }
    if (bindings.length > 0) circuit.setEventBindings(device, bindings);
  }
  if (options.adoptScripts !== false) {
    for (const event of plan.events) {
      if (typeof event.source !== "string" || event.source.trim() === "") continue;
      adoptScript(circuit, event.id, event.source);
    }
  }
  return circuit;
}

function resolvedWire(wires, event, binding) {
  return wires.find((wire) => (
    wire.color === binding.color
    && wire.name === binding.network
    && (wire.scope === "global" || wire.sectionId === event.sectionId)
  )) ?? null;
}

function fieldRange(statement, field) {
  const found = statement?.object?.fields?.find((item) => item.name === field);
  if (found?.range) return copyRange(found.range);
  if (statement?.range) return copyRange(statement.range);
  return null;
}

function statementFor(checked, item, seen) {
  const statements = Array.isArray(checked?.statements) ? checked.statements : [];
  if (item.name) {
    return statements.find((statement) => statement.type === "device" && statement.name === item.name) ?? null;
  }
  const index = seen.get(item.kind) ?? 0;
  seen.set(item.kind, index + 1);
  const matches = statements.filter((statement) => (
    statement.type === "device" && statement.kind === item.kind && !statement.name
  ));
  return matches[index] ?? null;
}

function outputLinks(bundles, wires) {
  const links = [];
  for (const bundle of bundles) {
    if (!bundle.valid || !Array.isArray(bundle.assigned)) continue;
    const seen = new Map();
    (bundle.devices ?? []).forEach((item, index) => {
      const assigned = bundle.assigned[index];
      if (!assigned) return;
      const statement = statementFor(bundle.checked, item, seen);
      for (const field of ["red_output", "green_output"]) {
        const value = item.config?.[field];
        if (!value || value.__mark !== "network" || typeof value.name !== "string") continue;
        const color = field.startsWith("red") ? "red" : "green";
        const wire = resolvedWire(wires, { sectionId: bundle.section.id }, { color, network: value.name });
        if (!wire) continue;
        links.push({
          deviceId: assigned.id,
          sectionId: bundle.section.id,
          path: bundle.path,
          name: item.name ?? null,
          kind: item.kind,
          port: field,
          bindingId: null,
          networkId: wire.id,
          color,
          view: "code",
          range: fieldRange(statement, field),
        });
      }
    });
    for (const script of bundle.scripts ?? []) {
      const assigned = bundle.assigned.find((record) => record.kind === "event" && record.name === script.name);
      if (!assigned) continue;
      const statement = statementOf(bundle.checked, script.name);
      for (const binding of script.bindings ?? []) {
        if (binding.direction !== "out") continue;
        const wire = resolvedWire(wires, { sectionId: bundle.section.id }, binding);
        if (!wire) continue;
        links.push({
          deviceId: assigned.id,
          sectionId: bundle.section.id,
          path: bundle.path,
          name: script.name ?? null,
          kind: "event",
          port: binding.port,
          bindingId: binding.id,
          networkId: wire.id,
          color: binding.color,
          view: "events",
          range: statement?.range ? copyRange(statement.range) : null,
        });
      }
    }
  }
  return links;
}

function publicPlan(plan) {
  return {
    globals: plan.globals.map((wire) => ({ color: wire.color, name: wire.name, sections: wire.sections.slice() })),
    wires: plan.wires.map((wire) => ({
      scope: wire.scope,
      color: wire.color,
      name: wire.name,
      sections: wire.sections.slice(),
      sectionId: wire.sectionId,
      engineName: wire.engineName,
      id: wire.id,
    })),
    devices: plan.devices.map((device) => ({ ...device })),
    outputs: (plan.outputs ?? []).map((item) => ({
      ...item,
      range: item.range ? { ...item.range } : null,
    })),
    events: plan.events.map((event) => ({
      id: event.id,
      sectionId: event.sectionId,
      name: event.name,
      source: event.source,
      bindings: event.bindings.map((binding) => ({
        ...binding,
        networkId: resolvedWire(plan.wires, event, binding)?.id ?? null,
      })),
    })),
  };
}

function finish(inspected, options, circuit) {
  const plan = publicPlan(inspected.plan);
  const scripts = inspected.plan.scripts ?? { ok: true, mode: "plain", blocks: [], moduleSource: "" };
  return {
    ok: inspected.diagnostics.length === 0 && Boolean(circuit || options.build === false),
    diagnostics: inspected.diagnostics,
    plan,
    comparison: options.previous ? compareWirePlans(options.previous, plan) : [],
    revision: inspected.revision,
    circuit,
    devices: plan.devices,
    events: plan.events,
    mode: scripts.mode ?? "plain",
    moduleSource: scripts.moduleSource ?? "",
    blocks: Array.isArray(scripts.blocks) ? scripts.blocks.map((block) => ({ ...block })) : [],
  };
}

export function previewSectionWires(snapshot, options = {}) {
  const inspected = inspectSections(snapshot, options);
  return finish(inspected, { ...options, build: false }, null);
}

export function compileProjectSections(snapshot, options = {}) {
  const inspected = inspectSections(snapshot, options);
  if (inspected.diagnostics.length > 0 || options.build === false) {
    return finish(inspected, options, null);
  }
  try {
    const circuit = buildCircuit(inspected.bundles, inspected.plan, options);
    return finish(inspected, options, circuit);
  } catch (error) {
    const section = inspected.bundles.find((bundle) => bundle.valid)?.section;
    const path = section ? sectionPath(inspected.tree, section.id) : "";
    const diagnostic = error instanceof ConfigError
      ? issue(
        section ?? { id: null, name: "" },
        path,
        section?.scheme ?? "",
        error.code,
        error.message,
        { binding: "document" },
      )
      : issue(
        section ?? { id: null, name: "" },
        path,
        section?.scheme ?? "",
        "invalid-project",
        error instanceof Error ? error.message : "Сборка разделов не выполнена",
        { binding: "document" },
      );
    inspected.diagnostics.push(diagnostic);
    return finish(inspected, options, null);
  }
}

export function openSectionIssue(snapshot, diagnostic) {
  const sectionId = diagnostic?.sectionId ?? null;
  const next = sectionId ? focusDraftSection(snapshot, sectionId) : null;
  return {
    snapshot: next,
    sectionId,
    path: diagnostic?.path ?? "",
    line: diagnostic?.line ?? null,
    range: copyRange(diagnostic?.range),
    block: diagnostic?.block ?? null,
  };
}

function signalRows(simulation, network) {
  if (!network) return [];
  return simulation.present(network).map(publishCount);
}

export function createSectionRun(options = {}) {
  const profile = options.profile ?? "base";
  const seed = options.seed ?? 1;
  const engineHref = options.engineHref ?? "./index.js";
  let live = null;
  let stale = null;
  let staleExplain = null;
  let generation = 0;

  function capture(current) {
    const simulation = current.simulation;
    return {
      tick: simulation.tick,
      history: simulation.historyTicks().length,
      revision: current.compiled.revision,
      networks: current.compiled.plan.wires.map((wire) => {
        const network = current.compiled.circuit.networks.find((item) => item.id === wire.id);
        return {
          id: wire.id,
          name: wire.name,
          engineName: wire.engineName,
          color: wire.color,
          sectionId: wire.sectionId,
          scope: wire.scope,
          sections: wire.sections.slice(),
          signals: signalRows(simulation, network),
        };
      }),
    };
  }

  async function stop(current) {
    if (!current?.stop) return;
    await Promise.resolve(current.stop()).catch(() => {});
  }

  return {
    get sourceKey() {
      return live?.compiled.revision ?? null;
    },
    get publication() {
      return live ? capture(live) : null;
    },
    get staleRun() {
      return stale;
    },
    contributors(query) {
      const source = live
        ? { snapshot: live.simulation.capture(), outputs: live.compiled.plan.outputs ?? [] }
        : staleExplain;
      if (!source?.snapshot) return null;
      return signalContributors(source.snapshot, source.outputs, query);
    },
    check(snapshot) {
      const compiled = compileProjectSections(snapshot, {
        profile,
        seed,
        engineHref,
        build: false,
        adoptScripts: false,
        previous: live?.compiled.plan ?? null,
      });
      return {
        ok: compiled.ok,
        diagnostics: compiled.diagnostics,
        plan: compiled.plan,
        comparison: compiled.comparison,
        revision: compiled.revision,
      };
    },
    focus(snapshot, id) {
      return focusDraftSection(snapshot, id);
    },
    openIssue(snapshot, diagnostic) {
      return openSectionIssue(snapshot, diagnostic);
    },
    async launch(snapshot, hooks = {}) {
      const compiled = compileProjectSections(snapshot, {
        profile,
        seed,
        engineHref: hooks.engineHref ?? engineHref,
        adoptScripts: typeof hooks.open === "function" ? false : options.adoptScripts !== false,
        previous: live?.compiled.plan ?? null,
      });
      if (!compiled.ok || !compiled.circuit) {
        return {
          applied: false,
          diagnostics: compiled.diagnostics,
          comparison: compiled.comparison,
          publication: live ? capture(live) : null,
          staleRun: stale,
          revision: compiled.revision,
        };
      }
      const token = ++generation;
      let opened = null;
      try {
        if (typeof hooks.open === "function" && compiled.mode === "worker") {
          opened = await hooks.open(compiled);
          if (!opened?.simulation) throw new ConfigError("invalid-executor", "Исполнитель сценария не открыл прогон");
        } else {
          opened = { simulation: await compiled.circuit.createSimulation(), stop: null };
        }
      } catch (error) {
        await Promise.resolve(opened?.stop?.()).catch(() => {});
        if (token !== generation) return { applied: false, stale: true, revision: compiled.revision };
        return {
          applied: false,
          diagnostics: compiled.diagnostics,
          code: error instanceof Error ? error.code : undefined,
          message: error instanceof Error ? error.message : "Запуск не выполнен",
          publication: live ? capture(live) : null,
          staleRun: stale,
          revision: compiled.revision,
        };
      }
      if (token !== generation) {
        await Promise.resolve(opened.stop?.()).catch(() => {});
        return { applied: false, stale: true, revision: compiled.revision };
      }
      const previous = live;
      live = {
        simulation: opened.simulation,
        compiled,
        stop: typeof opened.stop === "function" ? opened.stop : null,
        generation: token,
      };
      stale = null;
      staleExplain = null;
      await stop(previous);
      return {
        applied: true,
        tick: opened.simulation.tick,
        revision: compiled.revision,
        comparison: compiled.comparison,
        publication: capture(live),
      };
    },
    async step() {
      const current = live;
      if (!current) return { applied: false, reason: "no-run", revision: null };
      await current.simulation.step();
      if (live !== current) return { applied: false, stale: true, revision: current.compiled.revision };
      return { applied: true, tick: current.simulation.tick, revision: current.compiled.revision };
    },
    async back() {
      const current = live;
      if (!current) return { applied: false, reason: "no-run", revision: null };
      try {
        await current.simulation.back();
      } catch (error) {
        if (live !== current) return { applied: false, stale: true, revision: current.compiled.revision };
        return {
          applied: false,
          revision: current.compiled.revision,
          code: error?.code,
          message: error instanceof Error ? error.message : "",
        };
      }
      if (live !== current) return { applied: false, stale: true, revision: current.compiled.revision };
      return { applied: true, tick: current.simulation.tick, revision: current.compiled.revision };
    },
    async reset() {
      const current = live;
      if (!current) return { applied: false, reason: "no-run", revision: null };
      await current.simulation.reset();
      if (live !== current) return { applied: false, stale: true, revision: current.compiled.revision };
      stale = null;
      return { applied: true, tick: current.simulation.tick, revision: current.compiled.revision };
    },
    retire() {
      if (!live) return { retired: false, publication: null, staleRun: stale };
      stale = capture(live);
      staleExplain = {
        snapshot: live.simulation.capture(),
        outputs: live.compiled.plan.outputs ?? [],
      };
      const previous = live;
      live = null;
      void stop(previous);
      return { retired: true, publication: null, staleRun: stale };
    },
  };
}
