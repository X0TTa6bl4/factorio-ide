/** Сборка всех разделов проекта в одну схему. Идентификаторы и провода не зависят от активного раздела и порядка дерева. Порядок фаз событий следует дереву и исходнику. */

import { compareText } from "./compare.js";
import { indexCombinators } from "./combinator-index.js";
import { buildEditorTopology } from "./editor-topology.js";
import { createSectionBundleCache, inspectSectionBundle } from "./config-incremental.js";
import { buildPrepared, checkConfiguration, resetConfigurationCheckCount } from "./config-check.js";
import { describeNetworkSignals, signalContributors } from "./signal-contributors.js";
import { Circuit } from "./circuit.js";
import { ConfigError } from "./errors.js";
import { bindDeclaredFields, EventCombinator, Network } from "./event.js";
import { cloneConfigJson } from "./json-value.js";
import { declaredFieldBindings, parseEventDeclarations, rewriteDeclarationHeaders } from "./event-declarations.js";
import { addressPrelude } from "./event-addresses.js";
import { compileBoundSources, compileScenarioSource } from "./event-script.js";
import { parseNetworkName } from "./network-document.js";
import { findTreeNode, focusDraftSection, isSectionName, retypeDraftSection } from "./project-sections.js";
import { Signal } from "./signal-profile.js";
import {
  publicationAfterBack,
  publicationAfterLaunch,
  publicationAfterStep,
  publicationCaptureView,
  publicationMarkStale,
  publicationRetireView,
} from "./modules/publications/application/publication-delta.mjs";
import { noteMainBudgetMetric } from "./analysis-budget-metrics.js";

const SECTION_TYPES = new Set(["section", "global-section"]);

const sectionBundleCache = createSectionBundleCache();
let inspectMemoKey = "";
let inspectMemoResult = null;
let inspectSectionsCalls = 0;
let inspectSectionsWork = 0;

/** Сколько раз вызван inspectSections (включая попадания в мемо). */
export function inspectSectionsCount() {
  return inspectSectionsCalls;
}

/** Сколько раз выполнен полный проход inspectSectionsImpl. */
export function inspectSectionsWorkCount() {
  return inspectSectionsWork;
}

export function resetInspectSectionsMemo() {
  inspectMemoKey = "";
  inspectMemoResult = null;
  resetConfigurationCheckCount();
}

export function resetSectionBundleCache() {
  sectionBundleCache.clear();
}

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

/** Имена и пути разделов по обходу дерева (фазы, кэш UI, топология). */
export function treeSectionLayoutKey(tree) {
  if (!Array.isArray(tree)) return "";
  const rows = [];
  walk(tree, (node) => {
    if (!SECTION_TYPES.has(node?.type)) return;
    const id = String(node.id ?? "");
    rows.push({
      id,
      name: typeof node.name === "string" ? node.name : "",
      path: sectionPath(tree, id),
    });
  });
  return JSON.stringify(rows);
}

function phaseOrderOf(tree, bundles) {
  const bySection = new Map();
  for (const bundle of bundles) {
    if (Array.isArray(bundle.phaseIds) && bundle.phaseIds.length > 0) {
      bySection.set(bundle.section.id, bundle.phaseIds.slice());
    }
  }
  const order = [];
  walk(tree, (node) => {
    if (!SECTION_TYPES.has(node?.type)) return;
    const ids = bySection.get(node.id);
    if (ids) order.push(...ids);
  });
  return order;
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
    const listed = Array.isArray(section.networks) ? section.networks : [];
    return {
      id: section.id,
      type: section.type,
      name: section.name,
      scheme: typeof scheme === "string" ? scheme : "",
      book,
      scenario,
      networks: listed.map((item) => ({
        name: item?.name,
        color: item?.color,
        ...(Object.hasOwn(item ?? {}, "ownerSectionId") ? { ownerSectionId: item.ownerSectionId } : {}),
      })),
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

const SECTION_CLASS = /export[ \t]+class[ \t]+[A-Za-z_$][\w$]*[ \t]+extends[ \t]+EventCombinator\b/;

function sectionScenarioSpec(section, engineHref = "./index.js") {
  const source = section.scenario?.source;
  if (typeof source !== "string" || !SECTION_CLASS.test(source)) return null;
  const checked = compileScenarioSource(source, engineHref);
  if (!checked.ok) return { ok: false, code: checked.code, message: checked.message };
  const text = section.scenario?.stateText;
  let state = {};
  if (typeof text === "string" && text.trim() !== "") {
    try {
      state = cloneConfigJson(JSON.parse(text));
    } catch {
      return { ok: false, code: "invalid-state", message: "Начальное состояние не является JSON" };
    }
  }
  return { ok: true, source, state };
}

export function attachSectionScenario(circuit, scenario, networkNames) {
  if (circuit.devices.some((device) => device instanceof EventCombinator)) {
    return { ok: true, attached: false };
  }
  const source = typeof scenario?.source === "string" ? scenario.source : "";
  if (!SECTION_CLASS.test(source)) return { ok: true, attached: false };
  const spec = sectionScenarioSpec({ scenario: { source, stateText: scenario?.stateText ?? "" } });
  if (!spec?.ok) return spec ?? { ok: false, code: "invalid-script", message: "Сценарий раздела не собран" };
  const device = new EventCombinator({
    state: spec.state,
  });
  const id = circuit.reserveDeviceId();
  circuit.add(device, id);
  const names = [];
  for (const network of circuit.networks) names.push(network.name);
  for (const name of networkNames ?? []) {
    if (typeof name === "string" && name !== "" && !names.includes(name)) names.push(name);
  }
  const catalog = [];
  for (const name of names) {
    if (!parseNetworkName(name)) continue;
    const network = circuit.networks.find((item) => item.name === name) ?? circuit.network(name);
    catalog.push({ name, network });
  }
  if (catalog.length > 0) circuit.setEventNetworks(device, catalog);
  return { ok: true, attached: true, id, source: spec.source };
}

function eventCatalog(circuit, networkNames) {
  const names = [];
  for (const network of circuit.networks) names.push(network.name);
  for (const name of networkNames ?? []) {
    if (typeof name === "string" && name !== "" && !names.includes(name)) names.push(name);
  }
  const catalog = [];
  for (const name of names) {
    if (!parseNetworkName(name)) continue;
    const network = circuit.networks.find((item) => item.name === name) ?? circuit.network(name);
    catalog.push({ name, network });
  }
  return catalog;
}

export function attachSectionDeclarations(circuit, scenario, networkNames, address = {}) {
  if (circuit.devices.some((device) => device instanceof EventCombinator)) {
    return { ok: true, attached: false, devices: [] };
  }
  const source = typeof scenario?.source === "string" ? scenario.source : "";
  const parsed = parseEventDeclarations(source);
  if (parsed.kind !== "declarations") return { ok: true, attached: false, devices: [] };
  if (!parsed.ok) {
    const item = parsed.diagnostics[0];
    return { ok: false, code: item.code, message: item.message, diagnostics: parsed.diagnostics };
  }
  const catalog = eventCatalog(circuit, networkNames);
  const sectionName = typeof address.sectionName === "string" ? address.sectionName : "";
  const devices = [];
  for (const declaration of parsed.declarations) {
    const device = new EventCombinator({
      state: cloneConfigJson(declaration.state ?? {}),
    });
    const id = circuit.reserveDeviceId();
    circuit.add(device, id);
    if (isSectionName(sectionName)) {
      circuit.setEventAddress(device, {
        sectionName,
        blockName: declaration.name,
        fields: declaration.fieldNames ?? [],
        publicFields: declaration.publicFields ?? [],
      });
    }
    if (catalog.length > 0) circuit.setEventNetworks(device, catalog);
    devices.push({
      id,
      name: declaration.name,
      range: declaration.header,
      startLine: declaration.startLine,
      lineCount: declaration.lineCount,
    });
  }
  return { ok: true, attached: true, source, devices };
}

function declaredUses(section) {
  const uses = [];
  for (const item of section.networks ?? []) {
    const parsed = parseNetworkName(item?.name);
    if (!parsed || item.color !== parsed.color) continue;
    uses.push({ name: item.name, color: parsed.color });
  }
  return uses;
}

function sectionsInTreeOrder(tree) {
  const ids = [];
  walk(tree, (node) => {
    if (SECTION_TYPES.has(node?.type)) ids.push(node.id);
  });
  return ids;
}

function savedNetworkOwners(tree) {
  const owners = new Map();
  walk(tree, (node) => {
    if (!SECTION_TYPES.has(node?.type)) return;
    for (const item of node.networks ?? []) {
      const key = colorNameKey(item.color, item.name);
      if (typeof item.ownerSectionId === "string" && !owners.has(key)) {
        owners.set(key, item.ownerSectionId);
      }
    }
  });
  return owners;
}

function sortedByTreeOrder(ids, orderIndex) {
  return [...ids].sort((left, right) => (
    (orderIndex.get(left) ?? Number.MAX_SAFE_INTEGER) - (orderIndex.get(right) ?? Number.MAX_SAFE_INTEGER)
    || compareId(left, right)
  ));
}

function identStart(char) {
  return /[A-Za-z_$]/u.test(char ?? "");
}

function identChar(char) {
  return /[A-Za-z0-9_$]/u.test(char ?? "");
}

function networkMentions(text) {
  const found = [];
  const source = typeof text === "string" ? text : "";
  let index = 0;
  let state = "code";
  let exprDepth = 0;
  while (index < source.length) {
    if (state === "line") {
      if (source[index] === "\n") state = "code";
      index += 1;
      continue;
    }
    if (state === "block") {
      if (source.startsWith("*/", index)) {
        state = "code";
        index += 2;
        continue;
      }
      index += 1;
      continue;
    }
    if (state === "single" || state === "double" || state === "template") {
      const quote = state === "single" ? "'" : state === "double" ? "\"" : "`";
      if (source[index] === "\\") {
        index += 2;
        continue;
      }
      if (source[index] === quote) state = "code";
      else if (state === "template" && source.startsWith("${", index)) {
        state = "expr";
        exprDepth = 1;
        index += 2;
        continue;
      } else if ((state === "single" || state === "double") && source[index] === "\n") state = "code";
      index += 1;
      continue;
    }
    if (source.startsWith("//", index)) {
      state = "line";
      index += 2;
      continue;
    }
    if (source.startsWith("/*", index)) {
      state = "block";
      index += 2;
      continue;
    }
    if (source[index] === "'") {
      state = "single";
      index += 1;
      continue;
    }
    if (source[index] === "\"") {
      state = "double";
      index += 1;
      continue;
    }
    if (source[index] === "`") {
      state = "template";
      index += 1;
      continue;
    }
    if (state === "expr") {
      if (source[index] === "{") exprDepth += 1;
      if (source[index] === "}") {
        exprDepth -= 1;
        if (exprDepth === 0) {
          state = "template";
          index += 1;
          continue;
        }
      }
    }
    if ((state === "code" || state === "expr") && identStart(source[index])) {
      const start = index;
      index += 1;
      while (index < source.length && identChar(source[index])) index += 1;
      if (source.slice(start, index) === "Network" && source[index] === ".") {
        const nameStart = index + 1;
        let cursor = nameStart;
        if (identStart(source[cursor])) {
          cursor += 1;
          while (cursor < source.length && identChar(source[cursor])) cursor += 1;
          found.push({ name: source.slice(nameStart, cursor), range: { start, end: cursor } });
          index = cursor;
        }
      }
      continue;
    }
    index += 1;
  }
  return found;
}

function scenarioTexts(section) {
  const texts = [];
  const seen = new Set();
  const push = (text, block) => {
    if (typeof text !== "string" || text === "" || seen.has(text)) return;
    seen.add(text);
    texts.push({ text, block });
  };
  push(section.scenario?.source, null);
  for (const block of blocksOf(section.book)) push(block.source, block.name ?? block.id ?? null);
  return texts;
}

/** Тексты сценария для плана проводов: без висячих блоков книги после смены схемы. */
function scenarioReferenceTexts(section, bundle) {
  const texts = [];
  const seen = new Set();
  const push = (text) => {
    if (typeof text !== "string" || text === "" || seen.has(text)) return;
    seen.add(text);
    texts.push({ text });
  };
  const checked = bundle?.checked ?? null;
  if (!checked) {
    push(section.scenario?.source);
    return texts;
  }
  const events = (checked.prepared ?? []).filter((item) => item.kind === "event" && item.name);
  const { matched, legacy } = matchSources(section, events);
  if (events.length === 0) {
    push(section.scenario?.source);
    return texts;
  }
  for (const pair of matched) {
    const source = pair.block
      ? (typeof pair.block.source === "string" ? pair.block.source : "")
      : (legacy ?? "");
    push(source);
  }
  if (matched.length === 0 && events.length === 1 && typeof legacy === "string") push(legacy);
  return texts;
}

function nameInText(text, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9_$])${escaped}(?![A-Za-z0-9_$])`, "u").test(text);
}

const PORT_FACE = {
  red_input: { direction: "in", port: "Вход", color: "red" },
  green_input: { direction: "in", port: "Вход", color: "green" },
  red_output: { direction: "out", port: "Выход", color: "red" },
  green_output: { direction: "out", port: "Выход", color: "green" },
};

export function portNetworkMentions(text) {
  const found = [];
  const source = typeof text === "string" ? text : "";
  for (const [field, face] of Object.entries(PORT_FACE)) {
    const re = new RegExp(`${field}\\s*:\\s*((?:red|green)_[A-Za-z0-9_]+)`, "gu");
    let match = re.exec(source);
    while (match) {
      const name = match[1];
      const parsed = parseNetworkName(name);
      if (parsed && parsed.color === face.color) {
        found.push({ name, color: parsed.color, field });
      }
      match = re.exec(source);
    }
  }
  return found;
}

function diagnoseUndeclaredGlobals(sections, tree, plan, diagnostics) {
  const wires = (plan?.wires ?? []).filter((wire) => wire.scope === "global" && wire.declared === false);
  if (wires.length === 0) return;
  const byName = new Map(wires.map((wire) => [wire.name, wire]));
  const schemeBroken = new Set();
  for (const item of diagnostics) {
    if (item.sectionId && item.view !== "events") schemeBroken.add(item.sectionId);
  }
  for (const section of sections) {
    const path = sectionPath(tree, section.id);
    const written = schemeBroken.has(section.id) ? section.scheme : "";
    for (const source of scenarioTexts(section)) {
      for (const mention of networkMentions(source.text)) {
        const wire = byName.get(mention.name);
        if (!wire) continue;
        if (written && nameInText(written, mention.name)) continue;
        diagnostics.push(issue(
          section,
          path,
          source.text,
          "undeclared-global-network",
          `Глобальная сеть ${mention.name} не объявлена`,
          {
            view: "events",
            range: mention.range,
            block: source.block,
            field: mention.name,
            binding: "value",
          },
        ));
      }
    }
    if (schemeBroken.has(section.id)) {
      for (const use of portNetworkMentions(section.scheme)) {
        const wire = byName.get(use.name);
        if (!wire || wire.color !== use.color) continue;
        diagnostics.push(issue(
          section,
          path,
          section.scheme,
          "undeclared-global-network",
          `Глобальная сеть ${use.name} не объявлена`,
          {
            view: "code",
            field: use.field,
            block: use.field,
          },
        ));
      }
      continue;
    }
    const checked = checkConfiguration(section.scheme, "base");
    for (const item of checked.prepared ?? []) {
      if (item.kind === "event" || !item.config) continue;
      const statement = statementOf(checked, item.name);
      for (const [field, face] of Object.entries(PORT_FACE)) {
        const value = item.config?.[field];
        if (!value || value.__mark !== "network" || typeof value.name !== "string") continue;
        const wire = byName.get(value.name);
        if (!wire || wire.color !== face.color) continue;
        diagnostics.push(issue(
          section,
          path,
          section.scheme,
          "undeclared-global-network",
          `Глобальная сеть ${value.name} не объявлена`,
          {
            view: "code",
            range: copyRange(statement?.object?.fields?.find((entry) => entry.name === field)?.range ?? statement?.range),
            block: item.name ?? face.port,
            field,
          },
        ));
      }
    }
    for (const block of blocksOf(section.book)) {
      if (!Array.isArray(block.bindings)) continue;
      for (const binding of block.bindings) {
        const name = wireNameOf(binding);
        const wire = byName.get(name);
        if (!wire) continue;
        const event = checked.prepared.find((entry) => entry.kind === "event" && entry.name === block.name);
        const statement = event ? statementOf(checked, event.name) : null;
        diagnostics.push(issue(
          section,
          path,
          section.scheme,
          "undeclared-global-network",
          `Глобальная сеть ${name} не объявлена`,
          {
            view: "events",
            range: copyRange(statement?.range),
            block: block.name ?? block.id ?? null,
            field: block.name ?? null,
          },
        ));
      }
    }
  }
}

function diagnoseNetworkMentions(sections, tree, plan, diagnostics) {
  const schemeBroken = new Set();
  for (const item of diagnostics) {
    if (item.sectionId && item.view !== "events") schemeBroken.add(item.sectionId);
  }
  for (const section of sections) {
    const path = sectionPath(tree, section.id);
    const allowed = new Set();
    for (const wire of plan.wires ?? []) {
      if (wire.scope === "global" || wire.sectionId === section.id) allowed.add(wire.name);
    }
    const written = schemeBroken.has(section.id) ? section.scheme : "";
    for (const source of scenarioTexts(section)) {
      for (const mention of networkMentions(source.text)) {
        const parsed = parseNetworkName(mention.name);
        if (parsed && allowed.has(mention.name)) continue;
        if (written && nameInText(written, mention.name)) continue;
        diagnostics.push(issue(
          section,
          path,
          source.text,
          "unknown-network",
          parsed ? `Неизвестная сеть ${mention.name}` : `Неизвестное имя сети ${mention.name}`,
          {
            view: "events",
            range: mention.range,
            block: source.block,
            field: mention.name,
            binding: "value",
          },
        ));
      }
    }
  }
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

function sectionsWithPortUses(bundles, key) {
  const ids = new Set();
  for (const bundle of bundles ?? []) {
    if (!bundle.valid) continue;
    for (const use of bundle.uses) {
      if (colorNameKey(use.color, use.name) === key) ids.add(bundle.section.id);
    }
  }
  return ids;
}

function emptyPlan() {
  return { globals: [], wires: [], devices: [], events: [] };
}

function schemeBrokenSections(bundles) {
  const broken = new Set();
  for (const bundle of bundles ?? []) {
    if (!bundle.valid) broken.add(bundle.section.id);
  }
  return broken;
}

/** Стабильные n* по семантике сети между компиляциями (A1 / PUB-06). */
const wireIdsBySemantic = new Map();
let wireIdSequence = 0;

export function resetWireIdRegistry() {
  wireIdsBySemantic.clear();
  wireIdSequence = 0;
}

function wireSemanticKey(wire) {
  return `${wire.scope}\0${wire.sectionId ?? ""}\0${wire.color}\0${wire.name}`;
}

function assignStableWireId(wire) {
  const key = wireSemanticKey(wire);
  let id = wireIdsBySemantic.get(key);
  if (!id) {
    wireIdSequence += 1;
    id = `n${wireIdSequence}`;
    wireIdsBySemantic.set(key, id);
  }
  wire.id = id;
}

let buildPlanCalls = 0;

/** Число вызовов buildPlan; для тестов границы инкрементального анализа. */
export function buildPlanCount() {
  return buildPlanCalls;
}

export function resetBuildPlanCount() {
  buildPlanCalls = 0;
}

let sectionSourceKeyCalls = 0;

/** Число вызовов sectionSourceKey; для тестов hot path. */
export function sectionSourceKeyCount() {
  return sectionSourceKeyCalls;
}

export function resetSectionSourceKeyCount() {
  sectionSourceKeyCalls = 0;
}

function buildPlan(bundles, tree, sections) {
  buildPlanCalls += 1;
  noteMainBudgetMetric("topologyBuilds", 1);
  const order = sectionsInTreeOrder(tree);
  const orderIndex = new Map(order.map((id, index) => [id, index]));
  const schemeBroken = schemeBrokenSections(bundles);
  const savedOwner = savedNetworkOwners(tree);
  const declarations = new Map();
  const references = new Map();

  const noteReference = (sectionId, use) => {
    const key = colorNameKey(use.color, use.name);
    const refs = references.get(key) ?? new Set();
    refs.add(sectionId);
    references.set(key, refs);
  };

  const noteDeclaration = (sectionId, use) => {
    const key = colorNameKey(use.color, use.name);
    const decls = declarations.get(key) ?? new Set();
    decls.add(sectionId);
    declarations.set(key, decls);
  };

  for (const bundle of bundles) {
    if (!bundle.valid) continue;
    for (const use of bundle.uses) noteReference(bundle.section.id, use);
    if (bundle.section.type !== "global-section") continue;
    for (const use of bundle.uses) noteDeclaration(bundle.section.id, use);
  }
  const bundleBySection = new Map(bundles.map((item) => [item.section.id, item]));
  for (const section of sections ?? []) {
    for (const source of scenarioReferenceTexts(section, bundleBySection.get(section.id))) {
      for (const mention of networkMentions(source.text)) {
        const parsed = parseNetworkName(mention.name);
        if (!parsed) continue;
        noteReference(section.id, { name: mention.name, color: parsed.color });
      }
    }
    if (!schemeBroken.has(section.id)) continue;
    for (const mention of networkMentions(section.scheme)) {
      const parsed = parseNetworkName(mention.name);
      if (!parsed) continue;
      noteReference(section.id, { name: mention.name, color: parsed.color });
    }
    for (const use of portNetworkMentions(section.scheme)) {
      noteReference(section.id, { name: use.name, color: use.color });
    }
  }

  const globalKeys = new Set();
  for (const [key, decls] of declarations) {
    if (decls.size > 0) globalKeys.add(key);
  }
  for (const [key, ownerId] of savedOwner) {
    const refs = references.get(key);
    const ownerNode = findTreeNode(tree, ownerId);
    const portUsers = sectionsWithPortUses(bundles, key);
    if (ownerNode?.type === "section" && portUsers.size >= 2) continue;
    if (!refs || refs.size === 0) {
      if (schemeBroken.has(ownerId) && ownerNode?.type === "global-section") globalKeys.add(key);
      continue;
    }
    if (ownerNode?.type === "global-section") {
      globalKeys.add(key);
      continue;
    }
    if (!ownerNode && ownerId) {
      globalKeys.add(key);
      continue;
    }
    if (portUsers.size < 2) globalKeys.add(key);
  }
  walk(tree, (node) => {
    if (node.type !== "global-section") return;
    for (const item of node.networks ?? []) {
      const key = colorNameKey(item.color, item.name);
      const refs = references.get(key);
      if (!refs || refs.size === 0) continue;
      const declared = declarations.get(key);
      const external = [...refs].some((id) => id !== node.id);
      const hasPort = declared?.has(node.id);
      if (external && !hasPort) globalKeys.add(key);
    }
  });
  const owners = new Map();
  for (const key of globalKeys) {
    const refs = references.get(key);
    let owner = savedOwner.get(key);
    if (owner && findTreeNode(tree, owner)?.type !== "global-section") {
      if (sectionsWithPortUses(bundles, key).size >= 2) owner = null;
    }
    if (!owner) {
      const decls = sortedByTreeOrder(declarations.get(key) ?? [], orderIndex);
      owner = decls[0];
    }
    if (!owner && savedOwner.get(key) && !findTreeNode(tree, savedOwner.get(key))) {
      owner = savedOwner.get(key);
    }
    if (!owner && refs && refs.size > 0) {
      walk(tree, (node) => {
        if (owner || node.type !== "global-section") return;
        if ((node.networks ?? []).some((item) => colorNameKey(item.color, item.name) === key)) owner = node.id;
      });
    }
    if (owner) owners.set(key, owner);
  }

  const globals = [...owners.entries()].map(([key, ownerSectionId]) => {
    const split = key.indexOf("\u0000");
    const color = key.slice(0, split);
    const name = key.slice(split + 1);
    const refs = sortedByTreeOrder(references.get(key) ?? [], orderIndex);
    const declared = (declarations.get(key) ?? new Set()).has(ownerSectionId);
    return {
      color,
      name,
      ownerSectionId,
      declared,
      sections: refs,
    };
  }).sort((left, right) => compareText(left.color, right.color) || compareText(left.name, right.name));

  const localWires = [];
  const seenLocal = new Set();
  const claimLocal = (bundle, use) => {
    if (owners.has(colorNameKey(use.color, use.name))) return;
    const key = `${bundle.section.id}\u0000${colorNameKey(use.color, use.name)}`;
    if (seenLocal.has(key)) return;
    seenLocal.add(key);
    localWires.push({
      sectionId: bundle.section.id,
      color: use.color,
      name: use.name,
    });
  };
  for (const bundle of bundles) {
    if (!bundle.valid) continue;
    for (const use of bundle.uses) claimLocal(bundle, use);
  }
  for (const bundle of bundles) {
    if (bundle.section.type === "global-section") continue;
    for (const use of declaredUses(bundle.section)) claimLocal(bundle, use);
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
    ownerSectionId: wire.ownerSectionId,
    declared: wire.declared,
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
      ownerSectionId: null,
      declared: true,
      sections: [wire.sectionId],
      sectionId: wire.sectionId,
      engineName,
    });
  }
  for (const wire of wires) {
    assignStableWireId(wire);
  }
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
    const beforeOwner = beforeWires.find((wire) => wire.scope === "global")?.ownerSectionId ?? null;
    const afterOwner = afterWires.find((wire) => wire.scope === "global")?.ownerSectionId ?? null;
    if (
      beforeScope === afterScope
      && sameList(beforeSections, afterSections)
      && beforeWires.length === afterWires.length
      && beforeOwner === afterOwner
    ) continue;
    affected.push({
      color: entry.color,
      name: entry.name,
      before: beforeScope,
      after: afterScope,
      beforeSections,
      afterSections,
      beforeOwner,
      afterOwner,
    });
  }
  const wireLevel = [];
  const beforeByKey = new Map((before?.wires ?? []).map((wire) => [wireSemanticKey(wire), wire]));
  const afterByKey = new Map((after?.wires ?? []).map((wire) => [wireSemanticKey(wire), wire]));
  for (const [key, wire] of beforeByKey) {
    if (!afterByKey.has(key)) wireLevel.push({ kind: "removed", wire });
  }
  for (const [key, wire] of afterByKey) {
    if (!beforeByKey.has(key)) wireLevel.push({ kind: "added", wire });
  }
  for (const item of wireLevel) {
    if (item.kind !== "added" || item.wire?.scope !== "global" || !item.wire.ownerSectionId) continue;
    const owner = item.wire.ownerSectionId;
    const former = (before?.wires ?? []).find((wire) => (
      wire.scope === "global"
      && wire.name !== item.wire.name
      && (wire.sections ?? []).includes(owner)
    ));
    if (!former) continue;
    if (wireLevel.some((entry) => entry.kind === "removed" && entry.wire?.id === former.id)) continue;
    wireLevel.push({ kind: "removed", wire: { ...former } });
  }
  return [...affected, ...wireLevel];
}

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
        owners: (shared?.ownerSectionId ? [shared.ownerSectionId] : (shared?.sections ?? [])).map((id) => ({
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
  for (const wire of inspected.plan.wires ?? []) {
    const included = wire.scope === "global" ? wire.sections.includes(sectionId) : wire.sectionId === sectionId;
    const key = `${wire.color}\u0000${wire.name}`;
    if (!included || byKey.has(key)) continue;
    byKey.set(key, {
      color: wire.color,
      name: wire.name,
      scope: wire.scope,
      owners: (wire.ownerSectionId ? [wire.ownerSectionId] : (wire.sections ?? [])).map((id) => ({
        id,
        name: names.get(id) ?? id,
        path: sectionPath(inspected.tree, id),
      })),
      uses: [],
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

function findSectionByName(nodes, name) {
  let found = null;
  walk(nodes, (node) => {
    if (found || !SECTION_TYPES.has(node?.type) || node.name !== name) return;
    found = node;
  });
  return found;
}

/** Разделы, блоки и публичные поля для подсказок адресов. */
export function projectEventCatalog(snapshot) {
  const { sections } = materialSections(snapshot ?? {});
  const active = sections.find((section) => section.id === snapshot?.active);
  return {
    section: typeof active?.name === "string" ? active.name : "",
    sections: sections.filter((section) => isSectionName(section.name)).map((section) => {
      const source = typeof section.scenario?.source === "string" ? section.scenario.source : "";
      const parsed = parseEventDeclarations(source);
      const blocks = parsed.kind === "declarations"
        ? parsed.declarations.map((item) => ({
          name: item.name,
          publicFields: Array.isArray(item.publicFields) ? item.publicFields.slice() : [],
        }))
        : [];
      return { name: section.name, blocks };
    }),
  };
}

/** Адрес блока `Section.Block`. Папка и активный раздел на разрешение не влияют. */
export function resolveBlockAddress(snapshot, address) {
  if (typeof address !== "string") return null;
  const dot = address.indexOf(".");
  if (dot <= 0 || address.indexOf(".", dot + 1) !== -1) return null;
  const sectionName = address.slice(0, dot);
  const blockName = address.slice(dot + 1);
  if (!isSectionName(sectionName) || !isSectionName(blockName)) return null;
  const section = findSectionByName(snapshot?.tree, sectionName);
  if (!section) return null;
  return { sectionId: section.id, sectionName: section.name, blockName };
}

/** `green_1` и `Network.green_1` одного раздела — один провод плана. */
export function resolveSectionWire(snapshot, sectionId, reference) {
  if (typeof reference !== "string" || typeof sectionId !== "string") return null;
  const name = reference.startsWith("Network.") ? reference.slice("Network.".length) : reference;
  if (name.includes(".")) return null;
  const parsed = parseNetworkName(name);
  if (!parsed) return null;
  const wire = (previewSectionWires(snapshot).plan?.wires ?? []).find((item) => (
    item.name === name
    && item.color === parsed.color
    && (item.scope === "global" || item.sectionId === sectionId)
  ));
  if (!wire) return null;
  return {
    id: wire.id,
    name: wire.name,
    color: wire.color,
    scope: wire.scope,
    sectionId: wire.sectionId,
    engineName: wire.engineName,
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
  stabilizeNetworkRecords(drafted);
  const after = previewSectionWires(drafted);
  const blocking = after.diagnostics.filter((item) => item.code !== "undeclared-global-network");
  if (blocking.length > 0) return { ok: false, diagnostics: blocking, groups: blankTypeGroups() };
  const names = sectionNames(snapshot?.tree);
  const label = (id) => names.get(id) ?? id;
  const groups = blankTypeGroups();
  const compared = new Set();
  for (const item of compareWirePlans(before.plan, after.plan)) {
    if (item.kind === "removed" || item.kind === "added") continue;
    compared.add(item.name);
    const sections = (item.after === "absent" ? item.beforeSections : item.afterSections).map(label);
    const row = { color: item.color, name: item.name, sections, others: [] };
    if (item.after === "global" && item.before !== "global") groups.becomeGlobal.push(row);
    else if (item.before === "global" && item.after !== "global") groups.becomeLocal.push(row);
    else if (item.before === "global" && item.after === "global") {
      const owner = item.afterOwner ?? item.beforeOwner;
      row.others = owner && owner !== sectionId
        ? [label(owner)]
        : item.afterSections.filter((id) => id !== sectionId).map(label);
      groups.stayGlobal.push(row);
    }
  }
  for (const wire of after.plan.wires ?? []) {
    if (wire.scope !== "global" || !wire.ownerSectionId || wire.ownerSectionId === sectionId) continue;
    if (!before.plan.wires.some((item) => item.scope === "global" && item.name === wire.name)) continue;
    if (compared.has(wire.name)) continue;
    groups.stayGlobal.push({
      color: wire.color,
      name: wire.name,
      sections: [label(wire.ownerSectionId)],
      others: [label(wire.ownerSectionId)],
    });
  }
  const beforeNode = findTreeNode(snapshot?.tree, sectionId);
  const afterNode = findTreeNode(drafted?.tree, sectionId);
  if (beforeNode?.type === "global-section" && afterNode?.type === "section") {
    for (const wire of after.plan.wires ?? []) {
      if (wire.scope !== "global" || wire.ownerSectionId !== sectionId) continue;
      if (compared.has(wire.name)) continue;
      groups.stayGlobal.push({
        color: wire.color,
        name: wire.name,
        sections: (wire.sections ?? []).map(label),
        others: [],
      });
      compared.add(wire.name);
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
    source: blocks.length > 0 ? "" : (section.scenario.source ?? ""),
    everyTick: section.scenario.everyTick === true,
    inputChanged: section.scenario.inputChanged === true,
    stateText: section.scenario.stateText ?? "",
    timeoutMs: section.scenario.timeoutMs ?? "",
  } : null;
  const networks = (Array.isArray(section.networks) ? section.networks : [])
    .map((item) => ({
      name: item?.name ?? "",
      color: item?.color ?? "",
      ...(Object.hasOwn(item ?? {}, "ownerSectionId") ? { ownerSectionId: item.ownerSectionId } : {}),
    }))
    .sort((left, right) => compareText(left.name, right.name) || compareText(left.color, right.color));
  return { blocks, scenario, networks };
}

/** Ключ кэша разбора раздела: схема, сценарий и подписи места в дереве. */
function sectionBundleCacheKey(section, profile, tree) {
  const path = sectionPath(tree, section.id);
  const name = typeof section.name === "string" ? section.name : "";
  return `${section.id}\0${profile}\0${path}\0${name}\0${JSON.stringify({
    type: section.type ?? "",
    scheme: section.scheme,
    ...sourceRecords(section),
  })}`;
}

export function sectionSourceKey(snapshot) {
  sectionSourceKeyCalls += 1;
  const { sections } = materialSections(snapshot ?? {});
  return JSON.stringify(sections.map((section) => ({
    id: section.id,
    type: section.type,
    scheme: section.scheme,
    ...sourceRecords(section),
  })));
}

/** Ключ только текстов схем — смена активного раздела не влияет. */
export function schemeRevisionKey(snapshot) {
  const { sections } = materialSections(snapshot ?? {});
  return JSON.stringify(sections.map((section) => ({
    id: section.id,
    type: section.type,
    scheme: section.scheme,
  })));
}

export function inspectSections(snapshot, options = {}) {
  inspectSectionsCalls += 1;
  const memoKey = inspectSectionsMemoKey(snapshot, options);
  if (inspectMemoKey === memoKey && inspectMemoResult) {
    return inspectMemoResult;
  }
  const result = inspectSectionsImpl(snapshot, options);
  inspectMemoKey = memoKey;
  inspectMemoResult = result;
  return result;
}

/** Разбор разделов без сборки плана и топологии (кэш bundle сохраняется). */
export function probeSectionBundles(snapshot, options = {}) {
  const profile = options.profile ?? "base";
  const { tree, sections } = materialSections(snapshot ?? {});
  const diagnostics = [];
  if (!tree) return { tree: null, sections: [], bundles: [], diagnostics };
  const bundles = [];
  for (const section of sections) {
    noteMainBudgetMetric("sectionVisits", 1);
    const path = sectionPath(tree, section.id);
    const bundleCacheKey = sectionBundleCacheKey(section, profile, tree);
    const cached = sectionBundleCache.get(bundleCacheKey);
    if (cached) {
      bundles.push(cached.bundle);
      if (cached.diagnostics.length > 0) diagnostics.push(...cached.diagnostics);
      continue;
    }
    const built = inspectSectionBundle(section, path, profile, annotate, bindingUses, portUses);
    if (built.diagnostics.length > 0) diagnostics.push(...built.diagnostics);
    sectionBundleCache.set(bundleCacheKey, {
      bundle: built.bundle,
      diagnostics: built.diagnostics,
    });
    bundles.push(built.bundle);
  }
  return { tree, sections, bundles, diagnostics };
}

function assembleInspectedFromProbed(snapshot, probed, options = {}, flags = {}) {
  const topologyOnly = flags.topologyOnly === true;
  const { tree, sections, bundles } = probed;
  const diagnostics = [...probed.diagnostics];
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
  const plan = buildPlan(bundles, tree, sections);
  let deviceNumber = 1;
  const devices = [];
  const eventPlan = [];
  for (const bundle of bundles) {
    if (!bundle.valid) continue;
    bundle.assigned = [];
    bundle.phaseIds = [];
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
      if (item.kind === "event") bundle.phaseIds.push(id);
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
    if (!bundle.devices.some((item) => item.kind === "event")) {
      const declared = sectionDeclarations(bundle.section);
      if (declared) {
        if (!declared.ok) {
          for (const item of declared.diagnostics) {
            diagnostics.push(issue(
              bundle.section,
              bundle.path,
              bundle.section.scenario?.source ?? "",
              item.code,
              item.message,
              { view: "events", binding: item.binding ?? "value", range: item.range, block: item.block, field: item.block },
            ));
          }
        } else {
          bundle.declared = [];
          for (const item of declared.declarations) {
            const declaredId = `d${deviceNumber}`;
            deviceNumber += 1;
            const record = {
              id: declaredId,
              sectionId: bundle.section.id,
              name: item.name,
              kind: "event",
            };
            devices.push(record);
            bundle.phaseIds.push(declaredId);
            bundle.declared.push({
              id: declaredId,
              name: item.name,
              state: item.state ?? {},
              range: copyRange(item.header),
              address: {
                sectionName: bundle.section.name,
                blockName: item.name,
                fields: item.fieldNames ?? [],
                publicFields: item.publicFields ?? [],
              },
            });
            eventPlan.push({
              id: declaredId,
              sectionId: bundle.section.id,
              name: item.name,
              source: bundle.section.scenario.source,
              bindings: [],
              range: item.header,
              path: bundle.path,
              section: bundle.section,
              implicit: true,
              state: item.state ?? {},
              declaration: {
                name: item.name,
                startLine: item.startLine,
                lineCount: item.lineCount,
              },
            });
          }
        }
      }
      const implicit = declared ? null : sectionScenarioSpec(bundle.section, options.engineHref ?? "./index.js");
      if (implicit?.ok === false) {
        diagnostics.push(issue(
          bundle.section,
          bundle.path,
          bundle.section.scenario?.source ?? "",
          implicit.code,
          implicit.message,
          { view: "events", binding: "document" },
        ));
      } else if (implicit?.ok) {
        const implicitId = `d${deviceNumber}`;
        deviceNumber += 1;
        const record = {
          id: implicitId,
          sectionId: bundle.section.id,
          name: null,
          kind: "event",
        };
        bundle.assigned.push(record);
        devices.push(record);
        bundle.phaseIds.push(implicitId);
        bundle.implicit = { id: implicitId, state: implicit.state };
        eventPlan.push({
          id: implicitId,
          sectionId: bundle.section.id,
          name: null,
          source: implicit.source,
          bindings: [],
          range: null,
          path: bundle.path,
          section: bundle.section,
          implicit: true,
          state: implicit.state,
        });
      }
    }
  }
  plan.phaseOrder = phaseOrderOf(tree, bundles);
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
  if (!topologyOnly && eventPlan.length > 0) {
    const sectionNames = [];
    for (const bundle of bundles) {
      if (isSectionName(bundle.section.name) && !sectionNames.includes(bundle.section.name)) {
        sectionNames.push(bundle.section.name);
      }
    }
    const compiled = compileBoundSources(eventPlan.map((event) => ({
      id: event.id,
      source: event.source,
      sectionName: event.section?.name ?? "",
      ...(event.declaration ? { documentKey: event.sectionId, declaration: event.declaration } : {}),
    })), engineHref, sectionNames);
    if (!compiled.ok) {
      const event = eventPlan.find((item) => item.id === compiled.block) ?? eventPlan[0];
      diagnostics.push(issue(
        event.section,
        event.path,
        event.declaration ? event.source : event.section.scheme,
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
  diagnoseUndeclaredGlobals(sections, tree, plan, diagnostics);
  diagnoseNetworkMentions(sections, tree, plan, diagnostics);
  return { diagnostics, plan, bundles, tree, revision: sectionSourceKey(snapshot ?? {}), eventPlan };
}

/** Сборка inspected для топологии редактора без учёта inspectSectionsWork. */
export function inspectedForEditorTopology(snapshot, options = {}) {
  const probed = options.probed ?? probeSectionBundles(snapshot, options);
  return assembleInspectedFromProbed(snapshot, probed, options, { topologyOnly: true });
}

function inspectSectionsMemoKey(snapshot, options = {}) {
  const revision = sectionSourceKey(snapshot ?? {});
  const profile = options.profile ?? "base";
  const layoutKey = treeSectionLayoutKey(snapshot?.tree);
  const engineHref = options.engineHref ?? "./index.js";
  return `${revision}\0${profile}\0${layoutKey}\0${engineHref}`;
}

/** Кэш inspectSections из лёгкой топологии — без учёта в inspectSectionsWork. */
export function primeInspectSectionsMemo(snapshot, options = {}) {
  const memoKey = inspectSectionsMemoKey(snapshot, options);
  if (inspectMemoKey === memoKey && inspectMemoResult) return inspectMemoResult;
  const result = inspectedForEditorTopology(snapshot, options);
  inspectMemoKey = memoKey;
  inspectMemoResult = result;
  return result;
}

function inspectSectionsImpl(snapshot, options) {
  inspectSectionsWork += 1;
  noteMainBudgetMetric("fullTreeScans", 1);
  const probed = probeSectionBundles(snapshot, options);
  return assembleInspectedFromProbed(snapshot, probed, options);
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

function sectionDeclarations(section) {
  const source = section.scenario?.source;
  if (typeof source !== "string" || source.trim() === "") return null;
  const parsed = parseEventDeclarations(source);
  if (parsed.kind !== "declarations") return null;
  return parsed;
}

function scriptClass(source) {
  const body = source.trim().replace(/^export\s+/u, "return ");
  return new Function("EventCombinator", "Signal", "Network", body)(EventCombinator, Signal, Network);
}

function declarationClass(source, name, sectionNames) {
  const parsed = parseEventDeclarations(source);
  if (!parsed.ok || parsed.kind !== "declarations") {
    throw new ConfigError("invalid-script", `Блок ${name} не собран`);
  }
  const rewritten = rewriteDeclarationHeaders(source, parsed.declarations);
  const names = parsed.declarations.map((item) => item.name);
  const list = new Function(
    "EventCombinator",
    "Signal",
    "Network",
    "bindDeclaredFields",
    `"use strict";\n${rewritten}\n${declaredFieldBindings(parsed.declarations)}\n${addressPrelude(sectionNames)}return [${names.join(", ")}];`,
  )(EventCombinator, Signal, Network, bindDeclaredFields);
  const found = list.find((item) => item.name === name);
  if (!found) throw new ConfigError("invalid-script", `Блок ${name} не собран`);
  return found;
}

function adoptScript(circuit, deviceId, source, name, sectionNames) {
  const previous = circuit.devices.find((device) => circuit.deviceId(device) === deviceId);
  const parsed = typeof source === "string" ? parseEventDeclarations(source) : null;
  const Class = parsed?.kind === "declarations" ? declarationClass(source, name, sectionNames) : scriptClass(source);
  const next = new Class({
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
    if (bundle.implicit) {
      const device = new EventCombinator({
        state: bundle.implicit.state,
      });
      circuit.add(device, bundle.implicit.id);
      added.push({ id: bundle.implicit.id, device, kind: "event", name: null });
    }
    for (const item of bundle.declared ?? []) {
      const device = new EventCombinator({
        state: cloneConfigJson(item.state ?? {}),
      });
      circuit.add(device, item.id);
      if (item.address && isSectionName(item.address.sectionName) && isSectionName(item.address.blockName)) {
        circuit.setEventAddress(device, item.address);
      }
      added.push({ id: item.id, device, kind: "event", name: item.name });
    }
  }
  for (const event of plan.events) {
    const device = added.find((item) => item.id === event.id)?.device;
    if (!device) continue;
    if (event.bindings.length > 0) {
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
    const catalog = visibleWires(plan, event.sectionId).map((wire) => ({
      name: wire.name,
      network: wire.network,
    }));
    if (catalog.length > 0) circuit.setEventNetworks(device, catalog);
  }
  if (Array.isArray(plan.phaseOrder) && plan.phaseOrder.length > 0) {
    circuit.setEventPhaseOrder(plan.phaseOrder);
  }
  if (options.adoptScripts !== false) {
    const sectionNames = [];
    for (const bundle of bundles) {
      if (isSectionName(bundle.section.name) && !sectionNames.includes(bundle.section.name)) {
        sectionNames.push(bundle.section.name);
      }
    }
    for (const event of plan.events) {
      if (typeof event.source !== "string" || event.source.trim() === "") continue;
      adoptScript(circuit, event.id, event.source, event.name, sectionNames);
    }
  }
  return circuit;
}

function visibleWires(plan, sectionId) {
  return plan.wires.filter((wire) => (
    wire.network
    && (wire.scope === "global" || wire.sectionId === sectionId)
  ));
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

function sectionWires(wires, sectionId) {
  return wires.filter((wire) => wire.scope === "global" || wire.sectionId === sectionId);
}

function networkWriteLink(bundle, wire, event) {
  const address = event.address;
  return {
    deviceId: event.deviceId,
    sectionId: bundle.section.id,
    path: bundle.path,
    name: event.name ?? null,
    kind: "event",
    port: wire.name,
    bindingId: wire.id,
    networkId: wire.id,
    color: wire.color,
    view: "events",
    range: event.range ? copyRange(event.range) : null,
    address: address && typeof address.sectionName === "string" && typeof address.blockName === "string"
      ? { sectionName: address.sectionName, blockName: address.blockName }
      : null,
  };
}

function appendNetworkWrites(links, bundle, wires, event) {
  for (const wire of sectionWires(wires, bundle.section.id)) {
    links.push(networkWriteLink(bundle, wire, event));
  }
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
      if (item.kind === "event") {
        appendNetworkWrites(links, bundle, wires, {
          deviceId: assigned.id,
          name: item.name ?? null,
          range: statement?.range ?? null,
          address: null,
        });
      }
    });
    for (const script of bundle.scripts ?? []) {
      const assigned = bundle.assigned.find((record) => record.kind === "event" && record.name === script.name);
      if (!assigned) continue;
      const statement = statementOf(bundle.checked, script.name);
      for (const binding of script.bindings ?? []) {
        if (binding.direction !== "in" && binding.direction !== "out") continue;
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
    for (const item of bundle.declared ?? []) {
      appendNetworkWrites(links, bundle, wires, {
        deviceId: item.id,
        name: item.name ?? null,
        range: item.range ?? null,
        address: item.address ?? null,
      });
    }
    if (bundle.implicit?.id) {
      appendNetworkWrites(links, bundle, wires, {
        deviceId: bundle.implicit.id,
        name: null,
        range: null,
        address: null,
      });
    }
  }
  return links;
}

function publicPlan(plan) {
  return {
    globals: plan.globals.map((wire) => ({
      color: wire.color,
      name: wire.name,
      ownerSectionId: wire.ownerSectionId ?? null,
      declared: wire.declared !== false,
      sections: wire.sections.slice(),
    })),
    wires: plan.wires.map((wire) => ({
      scope: wire.scope,
      color: wire.color,
      name: wire.name,
      ownerSectionId: wire.ownerSectionId ?? null,
      declared: wire.declared !== false,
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

function indexSections(bundles) {
  const sections = [];
  for (const bundle of bundles ?? []) {
    if (!bundle?.valid || !bundle.section) continue;
    const prepared = bundle.devices ?? [];
    const assigned = bundle.assigned ?? [];
    sections.push({
      id: bundle.section.id,
      name: typeof bundle.section.name === "string" ? bundle.section.name : "",
      text: typeof bundle.section.scheme === "string" ? bundle.section.scheme : "",
      statements: bundle.checked?.statements ?? [],
      devices: prepared.map((item, index) => ({
        id: assigned[index]?.id ?? "",
        kind: item.kind,
        name: item.name ?? null,
      })),
    });
  }
  return sections;
}

function compileBlockingDiagnostics(diagnostics) {
  return (diagnostics ?? []).filter((item) => item.code !== "undeclared-global-network");
}

function finish(inspected, options, circuit) {
  const plan = publicPlan(inspected.plan);
  const scripts = inspected.plan.scripts ?? { ok: true, mode: "plain", blocks: [], moduleSource: "" };
  return {
    ok: compileBlockingDiagnostics(inspected.diagnostics).length === 0 && Boolean(circuit || options.build === false),
    diagnostics: inspected.diagnostics,
    plan,
    comparison: options.previous ? compareWirePlans(options.previous, plan) : [],
    revision: inspected.revision,
    circuit,
    combinatorIndex: indexCombinators(indexSections(inspected.bundles), inspected.revision),
    editorTopology: buildEditorTopology(inspected, { listSections, sectionPath }),
    devices: plan.devices,
    events: plan.events,
    mode: scripts.mode ?? "plain",
    moduleSource: scripts.moduleSource ?? "",
    blocks: Array.isArray(scripts.blocks) ? scripts.blocks.map((block) => ({ ...block })) : [],
  };
}

function networkRecordEntry(wire) {
  return { name: wire.name, color: wire.color, ownerSectionId: wire.ownerSectionId };
}

function syncNetworkRecords(tree, plan) {
  const live = new Map();
  const localBySection = new Map();
  for (const wire of plan.wires ?? []) {
    if (wire.scope === "global" && wire.ownerSectionId) {
      live.set(colorNameKey(wire.color, wire.name), wire);
    }
    if (wire.scope === "local" && wire.sectionId) {
      const list = localBySection.get(wire.sectionId) ?? [];
      list.push(wire);
      localBySection.set(wire.sectionId, list);
    }
  }
  walk(tree, (node) => {
    if (!SECTION_TYPES.has(node?.type) || !Array.isArray(node.networks)) return;
    node.networks = node.networks.filter((item) => {
      if (node.type === "section" && Object.hasOwn(item, "ownerSectionId")) return false;
      const key = colorNameKey(item.color, item.name);
      const global = live.get(key);
      if (global) return global.ownerSectionId === node.id;
      return (localBySection.get(node.id) ?? []).some((wire) => wire.name === item.name && wire.color === item.color);
    });
    if (node.networks.length === 0) delete node.networks;
  });
  for (const wire of live.values()) {
    let owner = findTreeNode(tree, wire.ownerSectionId);
    if (!owner) {
      for (const sectionId of wire.sections ?? []) {
        const candidate = findTreeNode(tree, sectionId);
        if (candidate && SECTION_TYPES.has(candidate.type)) {
          owner = candidate;
          break;
        }
      }
      if (!owner) {
        walk(tree, (node) => {
          if (!owner && SECTION_TYPES.has(node?.type)) owner = node;
        });
      }
    }
    if (!owner) continue;
    const networks = (Array.isArray(owner.networks) ? owner.networks : [])
      .filter((item) => item.name !== wire.name || item.color !== wire.color);
    networks.push(networkRecordEntry(wire));
    owner.networks = networks;
  }
}

/** Применяет владельцев сетей из готового плана без повторного разбора. */
export function applyNetworkOwnersFromPlan(snapshot, plan) {
  if (!snapshot || !Array.isArray(snapshot.tree) || !plan) return snapshot;
  syncNetworkRecords(snapshot.tree, plan);
  return snapshot;
}

/** Записывает владельца глобальных сетей в дерево черновика перед сохранением. */
export function stabilizeNetworkRecords(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.tree)) return snapshot;
  let inspected = inspectSections(snapshot, {});
  syncNetworkRecords(snapshot.tree, inspected.plan);
  inspected = inspectSections(snapshot, {});
  syncNetworkRecords(snapshot.tree, inspected.plan);
  return snapshot;
}

export function previewSectionWires(snapshot, options = {}) {
  const inspected = options.useFullInspect === true
    ? inspectSections(snapshot, options)
    : inspectedForEditorTopology(snapshot, options);
  return finish(inspected, { ...options, build: false }, null);
}

/** Сети, подписи и подключения до прогона; та же ревизия, что у sectionSourceKey. */
export function previewEditorTopology(snapshot, options = {}) {
  const inspected = inspectSections(snapshot, options);
  return {
    ok: compileBlockingDiagnostics(inspected.diagnostics).length === 0,
    plan: publicPlan(inspected.plan),
    ...buildEditorTopology(inspected, { listSections, sectionPath }),
  };
}

export function compileProjectSections(snapshot, options = {}) {
  const inspected = inspectSections(snapshot, options);
  const blocking = compileBlockingDiagnostics(inspected.diagnostics);
  if (blocking.length > 0 || options.build === false) {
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

export function createSectionRun(options = {}) {
  const profile = options.profile ?? "base";
  const seed = options.seed ?? 1;
  const engineHref = options.engineHref ?? "./index.js";
  let live = null;
  let stale = null;
  let staleExplain = null;
  let generation = 0;

  function capture(current) {
    return publicationCaptureView(current, () => {
      const simulation = current.simulation;
      const snapshot = simulation.historySnapshot(simulation.tick) ?? simulation.capture();
      const signals = describeNetworkSignals(
        snapshot,
        current.compiled.plan.outputs ?? [],
        current.combinatorIndex,
      );
      return {
        tick: snapshot.tick,
        history: simulation.historyTicks().length,
        revision: current.compiled.revision,
        networks: current.compiled.plan.wires.map((wire) => ({
          id: wire.id,
          name: wire.name,
          engineName: wire.engineName,
          color: wire.color,
          sectionId: wire.sectionId,
          scope: wire.scope,
          sections: wire.sections.slice(),
          signals: signals.get(wire.id) ?? [],
        })),
      };
    });
  }

  async function stop(current) {
    if (!current?.stop) return;
    await Promise.resolve(current.stop()).catch(() => {});
  }

  return {
    get sourceKey() {
      return live?.compiled.revision ?? null;
    },
    get combinatorIndex() {
      return live?.combinatorIndex ?? null;
    },
    get simulation() {
      return live?.simulation ?? null;
    },
    get publication() {
      return live ? capture(live) : null;
    },
    get staleRun() {
      return stale;
    },
    contributors(query) {
      const snapshot = live
        ? (live.simulation.historySnapshot(live.simulation.tick) ?? live.simulation.capture())
        : null;
      const source = live
        ? {
          snapshot,
          outputs: live.compiled.plan.outputs ?? [],
          indexes: live.combinatorIndex,
        }
        : staleExplain;
      if (!source?.snapshot) return null;
      const report = signalContributors(source.snapshot, source.outputs, query, source.indexes);
      if (report && source.indexes) report.indexes = source.indexes;
      return report;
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
        combinatorIndex: compiled.combinatorIndex,
        editorTopology: compiled.editorTopology,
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
        combinatorIndex: compiled.combinatorIndex,
        stop: typeof opened.stop === "function" ? opened.stop : null,
        generation: token,
      };
      stale = null;
      staleExplain = null;
      await stop(previous);
      publicationAfterLaunch(live);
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
      publicationAfterStep(current);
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
      publicationAfterBack(current);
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
    abandon() {
      generation += 1;
      const previous = live;
      live = null;
      stale = null;
      staleExplain = null;
      void stop(previous);
      return { abandoned: true, publication: null, staleRun: null };
    },
    retire() {
      if (!live) return { retired: false, publication: null, staleRun: stale };
      stale = publicationRetireView(live, () => capture(live));
      staleExplain = {
        snapshot: live.simulation.historySnapshot(live.simulation.tick) ?? live.simulation.capture(),
        outputs: live.compiled.plan.outputs ?? [],
        indexes: live.combinatorIndex,
      };
      const previous = live;
      live = null;
      void stop(previous);
      return { retired: true, publication: null, staleRun: stale };
    },
  };
}
