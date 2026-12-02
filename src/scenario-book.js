/** Привязка JS-сценария и направленных проводов к событийному блоку. Экран выбора — отдельная задача. */

import { parseConfiguration } from "./config-grammar.js";
import { cloneConfigJson } from "./json-value.js";

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function readEventSettings(text, name) {
  if (typeof text !== "string" || typeof name !== "string" || name === "") return null;
  const statement = eventStatement(text, name);
  if (!statement?.object) return null;
  const runField = statement.object.fields.find((field) => field.name === "run");
  const stateField = statement.object.fields.find((field) => field.name === "state");
  let everyTick = true;
  let inputChanged = false;
  if (runField) {
    const run = readRun(runField.value);
    if (!run) return null;
    everyTick = run.everyTick;
    inputChanged = run.inputChanged;
  }
  if (!stateField) {
    return { name, everyTick, inputChanged, stateText: "{}", stateValue: {} };
  }
  const state = literalValue(stateField.value);
  if (!state.ok) return null;
  return {
    name,
    everyTick,
    inputChanged,
    stateText: JSON.stringify(state.value),
    stateValue: state.value,
  };
}

export function writeEventSettings(text, name, settings) {
  if (typeof text !== "string" || typeof name !== "string") {
    return { ok: false, code: "missing-block", message: "Событийный блок не найден" };
  }
  const parsed = parseStateText(settings?.stateText);
  if (!parsed.ok) return parsed;
  const statement = eventStatement(text, name);
  if (!statement?.object?.range) {
    return { ok: false, code: "missing-block", message: `Событийный блок ${name} не найден` };
  }
  const runLiteral = `{ every_tick: ${settings.everyTick === true}, input_changed: ${settings.inputChanged === true} }`;
  const stateLiteral = printLiteral(parsed.value);
  const edits = [];
  const runField = statement.object.fields.find((field) => field.name === "run");
  const stateField = statement.object.fields.find((field) => field.name === "state");
  if (runField?.value?.range) edits.push({ start: runField.value.range.start, end: runField.value.range.end, text: runLiteral });
  else if (runField) return { ok: false, code: "invalid-state", message: "Поле run нельзя заменить" };
  if (stateField?.value?.range) edits.push({ start: stateField.value.range.start, end: stateField.value.range.end, text: stateLiteral });
  else if (stateField) return { ok: false, code: "invalid-state", message: "Поле state нельзя заменить" };
  const missing = [];
  if (!runField) missing.push(`run: ${runLiteral}`);
  if (!stateField) missing.push(`state: ${stateLiteral}`);
  if (missing.length > 0) {
    const at = statement.object.range.end - 1;
    const prefix = statement.object.fields.length > 0 ? ", " : " ";
    edits.push({ start: at, end: at, text: `${prefix}${missing.join(", ")} ` });
  }
  edits.sort((left, right) => right.start - left.start);
  let next = text;
  for (const edit of edits) next = next.slice(0, edit.start) + edit.text + next.slice(edit.end);
  const check = readEventSettings(next, name);
  if (!check || JSON.stringify(check.stateValue) !== JSON.stringify(parsed.value)
    || check.everyTick !== (settings.everyTick === true)
    || check.inputChanged !== (settings.inputChanged === true)) {
    return { ok: false, code: "invalid-state", message: "Начальное состояние не записывается в конфигурацию" };
  }
  return { ok: true, text: next };
}

export function diagnoseProjectBindings(document) {
  const networks = new Map((document?.networks ?? []).map((network) => [network.id, network]));
  const issues = [];
  for (const device of document?.devices ?? []) {
    if (device?.kind !== "event" || !Array.isArray(device.bindings)) continue;
    const seen = new Set();
    const ports = new Set();
    for (const binding of device.bindings) {
      const key = `${binding.direction}:${binding.network}`;
      if (seen.has(key) || ports.has(binding.port)) {
        issues.push(issue("duplicate-binding", `Повторяется привязка ${binding.port}`, device.id, binding));
      }
      seen.add(key);
      ports.add(binding.port);
      const network = networks.get(binding.network);
      if (!network) {
        issues.push(issue(
          "missing-network",
          `Привязка ${binding.port} указывает на отсутствующую сеть ${binding.network}`,
          device.id,
          binding,
        ));
      } else if (network.color !== binding.color) {
        issues.push(issue("wrong-color", `Цвет привязки ${binding.port} не совпадает с сетью ${network.name}`, device.id, binding));
      }
    }
  }
  return issues;
}

export function createScenarioBook() {
  let model = emptyModel();
  let saved = false;

  function eventsOf(catalog) {
    return catalog?.events ?? [];
  }

  function networksOf(catalog) {
    return catalog?.networks ?? [];
  }

  function rememberNetworks(catalog) {
    model.seenNetworks = networksOf(catalog).map(copyNetwork);
  }

  function blockById(id) {
    return model.blocks.find((block) => block.id === id) ?? null;
  }

  function adopt(event, source) {
    const existing = blockById(event.id);
    if (existing) {
      existing.name = event.name;
      return existing;
    }
    const block = { id: event.id, name: event.name, source, bindings: [], stateEdit: null };
    model.blocks.push(block);
    return block;
  }

  function display(catalog, scenario) {
    if (model.choice) return null;
    const selected = blockById(model.selected);
    if (!selected) return null;
    const settings = catalog.settings?.(selected.name) ?? null;
    if (!settings) return null;
    if (selected.stateEdit !== null) {
      return { everyTick: settings.everyTick, inputChanged: settings.inputChanged, stateText: selected.stateEdit };
    }
    if (scenario && sameSettings(scenario, settings)) return null;
    return { everyTick: settings.everyTick, inputChanged: settings.inputChanged, stateText: settings.stateText };
  }

  return {
    open({ stored, scenario, book, catalog }) {
      if (book?.migrated === true) {
        model = normalizeBook(book);
        this.reconcile(catalog);
        return { form: display(catalog, scenario) };
      }
      if (stored && scenario) return this.migrate(scenario, catalog);
      model = emptyModel();
      model.migrated = true;
      rememberNetworks(catalog);
      if (eventsOf(catalog).length === 1) {
        const event = eventsOf(catalog)[0];
        adopt(event, scenario?.source ?? "");
        model.selected = event.id;
        return { form: display(catalog, null) };
      }
      return { form: null };
    },
    migrate(scenario, catalog) {
      const pending = copyScenario(scenario);
      model = {
        migrated: true,
        selected: null,
        pending,
        legacy: copyScenario(scenario),
        blocks: [],
        nextBinding: 1,
        seenNetworks: networksOf(catalog).map(copyNetwork),
        choice: null,
      };
      const events = eventsOf(catalog);
      if (events.length === 0) return { form: null, choice: null };
      if (events.length > 1) {
        model.choice = { kind: "block", blockIds: events.map((event) => event.id) };
        return { form: null, choice: cloneChoice(model.choice) };
      }
      const event = events[0];
      adopt(event, pending.source);
      model.selected = event.id;
      const settings = catalog.settings?.(event.name) ?? null;
      if (!settings || !sameSettings(pending, settings)) {
        model.choice = {
          kind: "settings",
          blockId: event.id,
          legacy: settingsOf(pending),
          config: settings ? settingsOf(settings) : null,
        };
        return { form: null, choice: cloneChoice(model.choice) };
      }
      return { form: null, choice: null };
    },
    reconcile(catalog) {
      const events = eventsOf(catalog);
      const eventIds = new Set(events.map((event) => event.id));
      for (const event of events) {
        const named = model.blocks.find((block) => block.name === event.name && block.id !== event.id && !eventIds.has(block.id));
        if (named) {
          const previousId = named.id;
          named.id = event.id;
          if (model.selected === previousId) model.selected = event.id;
          if (model.choice?.blockId === previousId) model.choice.blockId = event.id;
        }
        const live = blockById(event.id);
        if (live) live.name = event.name;
      }
      if (model.selected && !blockById(model.selected)) model.selected = null;
      const previous = model.seenNetworks.map(copyNetwork);
      const next = networksOf(catalog).map(copyNetwork);
      for (const block of model.blocks) {
        if (!events.some((event) => event.id === block.id)) continue;
        const settings = catalog.settings?.(block.name) ?? null;
        if (settings && block.stateEdit !== null && typeof block.stateAnchor === "string" && settings.stateText !== block.stateAnchor) {
          block.stateEdit = null;
        }
        if (settings) block.stateAnchor = settings.stateText;
        reconcileBindings(block, previous, next);
      }
      model.seenNetworks = next;
      if (model.selected && !eventIds.has(model.selected)) model.selected = null;
      if (model.choice?.kind === "settings") {
        const block = blockById(model.choice.blockId);
        const settings = block ? catalog.settings?.(block.name) ?? null : null;
        if (settings) model.choice.config = settingsOf(settings);
      }
    },
    consumeForm(scenario) {
      const selected = blockById(model.selected);
      const target = selected ?? null;
      if (target) target.source = scenario.source;
      else if (model.pending) model.pending = copyScenario(scenario);
      else model.pending = copyScenario(scenario);
      if (!target || model.choice?.kind === "settings") return { config: null };
      const parsed = parseStateText(scenario.stateText);
      if (!parsed.ok) {
        target.stateEdit = scenario.stateText;
        return { config: null };
      }
      target.stateEdit = null;
      return {
        config: {
          name: target.name,
          everyTick: scenario.everyTick === true,
          inputChanged: scenario.inputChanged === true,
          stateText: scenario.stateText,
        },
      };
    },
    noteSettings(name, settings) {
      const block = model.blocks.find((item) => item.name === name) ?? blockById(model.selected);
      if (!block || !settings) return;
      block.stateAnchor = settings.stateText;
      block.stateEdit = null;
    },
    formPatch(catalog) {
      return display(catalog, null);
    },
    chooseBlock(id, catalog) {
      const event = eventsOf(catalog).find((item) => item.id === id);
      if (!event) return { ok: false, code: "missing-block", message: "Событийный блок не найден" };
      const source = model.pending?.source ?? blockById(id)?.source ?? "";
      const pending = model.pending ?? { everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000", source };
      const block = adopt(event, source);
      block.source = source;
      model.selected = id;
      const settings = catalog.settings?.(event.name) ?? null;
      if (!settings || !sameSettings(pending, settings)) {
        model.choice = {
          kind: "settings",
          blockId: id,
          legacy: settingsOf(pending),
          config: settings ? settingsOf(settings) : null,
        };
      } else model.choice = null;
      return { ok: true, choice: cloneChoice(model.choice), source: block.source };
    },
    chooseSettings(which) {
      if (model.choice?.kind !== "settings") return { ok: false, code: "missing-choice" };
      const side = which === "config" ? model.choice.config : model.choice.legacy;
      if (!side) return { ok: false, code: "missing-choice" };
      const block = blockById(model.choice.blockId);
      model.choice = null;
      model.selected = block?.id ?? model.selected;
      return {
        ok: true,
        name: block?.name ?? null,
        everyTick: side.everyTick,
        inputChanged: side.inputChanged,
        stateText: side.stateText,
      };
    },
    select(id) {
      const block = blockById(id);
      if (!block) return { ok: false, code: "missing-block" };
      model.selected = id;
      return { ok: true, source: block.source, bindings: block.bindings.map(copyBinding) };
    },
    ensure(catalog) {
      const events = eventsOf(catalog);
      let leftover = model.pending?.source ?? "";
      for (const event of events) {
        const live = blockById(event.id);
        if (live) {
          live.name = event.name;
          continue;
        }
        adopt(event, leftover);
        leftover = "";
      }
      if (events.length > 0) model.pending = null;
      if (!model.selected || !events.some((event) => event.id === model.selected)) {
        model.selected = events[0]?.id ?? null;
      }
      this.reconcile(catalog);
      return this.selected();
    },
    setSource(id, source) {
      const block = blockById(id);
      if (!block) return { ok: false, code: "missing-block" };
      block.source = source;
      return { ok: true };
    },
    addBinding(blockId, input, catalog) {
      const block = blockById(blockId);
      if (!block) return { ok: false, code: "missing-block", message: "Событийный блок не найден" };
      const networks = networksOf(catalog);
      const network = networks.find((item) => item.name === input?.network);
      if (!network) {
        return {
          ok: false,
          code: "missing-network",
          message: `Сеть ${String(input?.network ?? "")} не входит в схему`,
        };
      }
      if (input?.direction !== "in" && input?.direction !== "out") {
        return { ok: false, code: "invalid-binding", message: "Направление привязки — in или out" };
      }
      if (network.color !== "red" && network.color !== "green") {
        return { ok: false, code: "wrong-color", message: "У сети нет цвета провода" };
      }
      if (block.bindings.some((item) => item.direction === input.direction && item.networkId === network.id)) {
        return { ok: false, code: "duplicate-binding", message: `Привязка ${network.name} уже есть` };
      }
      const id = `b${model.nextBinding}`;
      model.nextBinding += 1;
      const binding = {
        id,
        direction: input.direction,
        port: network.name,
        networkId: network.id,
        network: network.name,
        color: network.color,
      };
      block.bindings.push(binding);
      return { ok: true, binding: copyBinding(binding) };
    },
    removeBinding(blockId, bindingId) {
      const block = blockById(blockId);
      if (!block) return { ok: false, code: "missing-block", message: "Событийный блок не найден" };
      const index = block.bindings.findIndex((item) => item.id === bindingId);
      if (index < 0) return { ok: false, code: "missing-binding", message: "Привязка не найдена" };
      const [binding] = block.bindings.splice(index, 1);
      return { ok: true, binding: copyBinding(binding) };
    },
    diagnostics(catalog) {
      const events = eventsOf(catalog);
      const known = new Set(events.map((event) => event.id));
      const list = [];
      for (const block of model.blocks) {
        if (!known.has(block.id)) {
          list.push({
            code: "missing-block",
            message: `Сценарий хранится без блока ${block.name ?? block.id}`,
            field: block.name ?? block.id,
            block: block.id,
            view: "events",
            binding: "block",
            precise: false,
          });
        }
        const seen = new Set();
        for (const binding of block.bindings) {
          const key = `${binding.direction}:${binding.networkId}`;
          if (seen.has(key)) {
            list.push(diagnostic("duplicate-binding", `Повторяется привязка ${binding.port}`, block, binding));
          }
          seen.add(key);
          const network = networksOf(catalog).find((item) => item.id === binding.networkId)
            ?? networksOf(catalog).find((item) => item.name === binding.network);
          if (!network) {
            list.push(diagnostic(
              "missing-network",
              `Привязка ${binding.port} указывает на удалённую сеть ${binding.network}`,
              block,
              binding,
            ));
          }
        }
      }
      return list;
    },
    launchGate(catalog) {
      const diagnostics = this.diagnostics(catalog).filter((item) => item.code !== "missing-block");
      if (diagnostics.length > 0) return { ok: false, diagnostics };
      const byId = new Map();
      for (const block of model.blocks) {
        if (block.bindings.length > 0) byId.set(block.id, block.bindings.map(copyBinding));
      }
      return { ok: true, byId };
    },
    markSaved() {
      if (model.legacy && model.selected && !model.choice) {
        saved = true;
        model.legacy = null;
      }
    },
    persistent() {
      return exportModel(model, saved);
    },
    sourceOf(id) {
      const block = blockById(id);
      return block && typeof block.source === "string" ? block.source : "";
    },
    selected() {
      const block = blockById(model.selected);
      return block ? { id: block.id, name: block.name, source: block.source, bindings: block.bindings.map(copyBinding) } : null;
    },
    pending() {
      return model.pending ? copyScenario(model.pending) : null;
    },
    legacy() {
      return model.legacy ? copyScenario(model.legacy) : null;
    },
    choice() {
      return cloneChoice(model.choice);
    },
  };
}

function emptyModel() {
  return {
    migrated: false,
    selected: null,
    pending: null,
    legacy: null,
    blocks: [],
    nextBinding: 1,
    seenNetworks: [],
    choice: null,
  };
}

function exportModel(model, released) {
  return {
    migrated: model.migrated === true,
    selected: model.selected,
    pending: model.pending ? copyScenario(model.pending) : null,
    legacy: released ? null : (model.legacy ? copyScenario(model.legacy) : null),
    blocks: model.blocks.map((block) => ({
      id: block.id,
      name: block.name,
      source: block.source,
      stateEdit: block.stateEdit,
      bindings: block.bindings.map(copyBinding),
    })),
    nextBinding: model.nextBinding,
    seenNetworks: model.seenNetworks.map(copyNetwork),
    choice: cloneChoice(model.choice),
  };
}

function normalizeBook(book) {
  const next = emptyModel();
  next.migrated = true;
  next.selected = typeof book.selected === "string" ? book.selected : null;
  next.pending = book.pending ? copyScenario(book.pending) : null;
  next.legacy = book.legacy ? copyScenario(book.legacy) : null;
  next.nextBinding = Number.isInteger(book.nextBinding) && book.nextBinding >= 1 ? book.nextBinding : 1;
  next.seenNetworks = Array.isArray(book.seenNetworks) ? book.seenNetworks.map(copyNetwork) : [];
  next.choice = cloneChoice(book.choice);
  next.blocks = Array.isArray(book.blocks) ? book.blocks.map((block) => ({
    id: block.id,
    name: block.name ?? null,
    source: typeof block.source === "string" ? block.source : "",
    stateEdit: typeof block.stateEdit === "string" ? block.stateEdit : null,
    stateAnchor: null,
    bindings: Array.isArray(block.bindings) ? block.bindings.map(copyBinding) : [],
  })) : [];
  for (const block of next.blocks) {
    for (const binding of block.bindings) {
      const number = Number(String(binding.id).slice(1));
      if (Number.isInteger(number) && number >= next.nextBinding) next.nextBinding = number + 1;
    }
  }
  return next;
}

function reconcileBindings(block, previous, next) {
  const nextById = new Map(next.map((network) => [network.id, network]));
  const prevById = new Map(previous.map((network) => [network.id, network]));
  const appeared = next.filter((network) => !prevById.has(network.id));
  const disappeared = previous.filter((network) => !nextById.has(network.id));
  for (const binding of block.bindings) {
    const live = nextById.get(binding.networkId);
    if (live) {
      if (binding.port === binding.network) binding.port = live.name;
      binding.network = live.name;
      binding.color = live.color;
      continue;
    }
    const sameName = next.find((network) => network.name === binding.network && network.color === binding.color);
    if (sameName) {
      binding.networkId = sameName.id;
      continue;
    }
    const gone = disappeared.filter((network) => network.color === binding.color && network.id === binding.networkId);
    const born = appeared.filter((network) => network.color === binding.color);
    const colorGone = disappeared.filter((network) => network.color === binding.color);
    if (gone.length === 1 && born.length === 1 && colorGone.length === 1) {
      if (binding.port === binding.network) binding.port = born[0].name;
      binding.networkId = born[0].id;
      binding.network = born[0].name;
      binding.color = born[0].color;
    }
  }
}

function eventStatement(text, name) {
  const parsed = parseConfiguration(text);
  return parsed.statements.find((statement) => statement.type === "device" && statement.kind === "event" && statement.name === name) ?? null;
}

function readRun(node) {
  if (!node || node.type !== "object") return null;
  let everyTick = true;
  let inputChanged = false;
  for (const field of node.fields) {
    if (field.name !== "every_tick" && field.name !== "input_changed") continue;
    if (!field.value || field.value.type !== "literal" || typeof field.value.value !== "boolean") return null;
    if (field.name === "every_tick") everyTick = field.value.value;
    else inputChanged = field.value.value;
  }
  return { everyTick, inputChanged };
}

function literalValue(node) {
  if (!node) return { ok: false };
  if (node.type === "literal") return { ok: true, value: node.value };
  if (node.type === "number") {
    if (typeof node.value !== "number" || !Number.isFinite(node.value)) return { ok: false };
    return { ok: true, value: node.value };
  }
  if (node.type === "string") return { ok: true, value: node.value };
  if (node.type === "array") {
    const items = [];
    for (const item of node.items) {
      const value = literalValue(item);
      if (!value.ok) return { ok: false };
      items.push(value.value);
    }
    return { ok: true, value: items };
  }
  if (node.type === "object") {
    const value = {};
    for (const field of node.fields) {
      if (!IDENT.test(field.name) || Object.hasOwn(value, field.name)) return { ok: false };
      const item = literalValue(field.value);
      if (!item.ok) return { ok: false };
      value[field.name] = item.value;
    }
    return { ok: true, value };
  }
  return { ok: false };
}

function parseStateText(text) {
  if (typeof text !== "string") {
    return { ok: false, code: "invalid-state", message: "Начальное состояние не является JSON" };
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, code: "invalid-state", message: "Начальное состояние не является JSON" };
  }
  try {
    value = cloneConfigJson(value);
  } catch {
    return { ok: false, code: "invalid-state", message: "Начальное состояние не является JSON-деревом" };
  }
  if (!jsonIdents(value)) {
    return { ok: false, code: "invalid-state", message: "Ключ начального состояния должен быть именем" };
  }
  return { ok: true, value };
}

function jsonIdents(value) {
  if (!value || typeof value !== "object") return true;
  if (Array.isArray(value)) return value.every(jsonIdents);
  return Object.keys(value).every((key) => IDENT.test(key) && jsonIdents(value[key]));
}

function printLiteral(value) {
  if (value === null) return "null";
  if (typeof value === "boolean" || typeof value === "number" || typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(printLiteral).join(", ")}]`;
  const parts = Object.keys(value).map((key) => `${key}: ${printLiteral(value[key])}`);
  return `{ ${parts.join(", ")} }`;
}

function sameSettings(scenario, settings) {
  let parsed;
  try {
    parsed = JSON.parse(scenario.stateText);
  } catch {
    return false;
  }
  try {
    parsed = cloneConfigJson(parsed);
  } catch {
    return false;
  }
  return scenario.everyTick === settings.everyTick
    && scenario.inputChanged === settings.inputChanged
    && JSON.stringify(parsed) === JSON.stringify(settings.stateValue);
}

function settingsOf(value) {
  return {
    everyTick: value.everyTick === true,
    inputChanged: value.inputChanged === true,
    stateText: value.stateText,
  };
}

function copyScenario(value) {
  return {
    source: typeof value?.source === "string" ? value.source : "",
    everyTick: value?.everyTick === true,
    inputChanged: value?.inputChanged === true,
    stateText: typeof value?.stateText === "string" ? value.stateText : "",
    timeoutMs: typeof value?.timeoutMs === "string" ? value.timeoutMs : String(value?.timeoutMs ?? ""),
  };
}

function copyNetwork(network) {
  return { id: network.id, name: network.name, color: network.color };
}

function copyBinding(binding) {
  return {
    id: binding.id,
    direction: binding.direction,
    port: binding.port,
    networkId: binding.networkId,
    network: binding.network,
    color: binding.color,
  };
}

function cloneChoice(choice) {
  if (!choice) return null;
  return JSON.parse(JSON.stringify(choice));
}

function issue(code, message, blockId, binding) {
  return diagnostic(code, message, { id: blockId, name: blockId }, binding);
}

function diagnostic(code, message, block, binding) {
  return {
    code,
    message,
    field: binding?.port ?? block?.name ?? null,
    block: block?.id ?? null,
    view: "events",
    binding: "block",
    precise: false,
    bindingId: binding?.id ?? null,
  };
}
