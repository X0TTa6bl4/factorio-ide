/** Дерево папок и разделов одного проекта. Не исполняет схему и не зависит от DOM. */

import { ConfigError } from "./errors.js";

export const DEFAULT_SECTION_NAME = "Основная схема";

const SECTION_TYPES = new Set(["section", "global-section"]);

function fail(code, message) {
  throw new ConfigError(code, message);
}

function reserved(key, path) {
  if (key === "__proto__" || key === "constructor" || key === "prototype") {
    fail("invalid-project", `${path}.${key} не допускается`);
  }
}

function exactKeys(value, keys, path) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail("invalid-project", `${path} должен быть объектом`);
  }
  const present = Object.keys(value);
  if (present.length !== keys.length || keys.some((key) => !Object.hasOwn(value, key))) {
    fail("invalid-project", `${path} содержит неверный набор полей`);
  }
  for (const key of present) reserved(key, path);
}

function allowedKeys(value, required, optional, path) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail("invalid-project", `${path} должен быть объектом`);
  }
  const extra = new Set(optional);
  const present = Object.keys(value);
  if (required.some((key) => !Object.hasOwn(value, key)) || present.some((key) => !required.includes(key) && !extra.has(key))) {
    fail("invalid-project", `${path} содержит неверный набор полей`);
  }
  for (const key of present) reserved(key, path);
}

function readNodeId(value, prefix, path) {
  if (typeof value !== "string" || !new RegExp(`^${prefix}[1-9][0-9]*$`).test(value)) {
    fail("invalid-id", `${path}: ID должен иметь вид ${prefix}N`);
  }
  const number = Number(value.slice(prefix.length));
  if (!Number.isSafeInteger(number) || `${prefix}${number}` !== value) {
    fail("invalid-id", `${path}: ID ${value} слишком велик`);
  }
  return value;
}

function readNodeName(value, path) {
  if (typeof value !== "string" || value.length < 1 || value.length > 120 || /[\u0000-\u001f]/.test(value)) {
    fail("invalid-name", `${path}: имя — строка от 1 до 120 символов без управляющих знаков`);
  }
  return value;
}

function claim(seen, id) {
  if (seen.has(id)) fail("duplicate-id", `ID ${id} повторяется`);
  seen.add(id);
}

export function blankScenario() {
  return {
    source: "",
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

export function copyScenario(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (typeof value.source !== "string") return null;
  if (typeof value.everyTick !== "boolean") return null;
  if (typeof value.inputChanged !== "boolean") return null;
  if (typeof value.stateText !== "string") return null;
  if (typeof value.timeoutMs !== "string") return null;
  return {
    source: value.source,
    everyTick: value.everyTick,
    inputChanged: value.inputChanged,
    stateText: value.stateText,
    timeoutMs: value.timeoutMs,
  };
}

export function findTreeNode(nodes, id) {
  if (!Array.isArray(nodes)) return null;
  for (const node of nodes) {
    if (node?.id === id) return node;
    const nested = node?.children ? findTreeNode(node.children, id) : null;
    if (nested) return nested;
  }
  return null;
}

export function projectSectionBody(document, id) {
  const node = findTreeNode(document?.tree, id);
  if (!node || node.type === "folder") return null;
  if (node.primary === true) {
    return {
      networks: document.networks,
      groups: document.groups,
      devices: document.devices,
    };
  }
  return {
    networks: node.networks,
    groups: node.groups,
    devices: node.devices,
  };
}

function walk(nodes, visit) {
  for (const node of nodes) {
    visit(node);
    if (node.children) walk(node.children, visit);
  }
}

function firstSectionId(nodes) {
  for (const node of nodes) {
    if (SECTION_TYPES.has(node.type)) return node.id;
    if (node.children) {
      const nested = firstSectionId(node.children);
      if (nested) return nested;
    }
  }
  return null;
}

function nextNumericId(nodes, prefix) {
  let max = 0;
  walk(nodes, (node) => {
    if (typeof node.id !== "string" || !node.id.startsWith(prefix)) return;
    const number = Number(node.id.slice(prefix.length));
    if (Number.isSafeInteger(number) && number > max) max = number;
  });
  return `${prefix}${max + 1}`;
}

function subtreeIds(node, into = []) {
  into.push(node.id);
  if (Array.isArray(node.children)) {
    for (const child of node.children) subtreeIds(child, into);
  }
  return into;
}

function nodeContains(node, id) {
  if (!node?.children) return false;
  return node.children.some((child) => child.id === id || nodeContains(child, id));
}

function copyNode(node) {
  if (node.type === "folder") return { ...node, children: node.children.map(copyNode) };
  return { ...node };
}

function mapNodes(nodes, id, update) {
  let found = false;
  const next = nodes.map((node) => {
    if (node.id === id) {
      found = true;
      return update(node);
    }
    if (node.children) {
      const nested = mapNodes(node.children, id, update);
      if (nested.found) {
        found = true;
        return { ...node, children: nested.nodes };
      }
    }
    return node;
  });
  return { found, nodes: next };
}

function requireMapped(nodes, id, update) {
  const mapped = mapNodes(nodes, id, update);
  if (!mapped.found) fail("missing-node", `Узел ${id} не найден`);
  return mapped.nodes;
}

export function renameTreeNode(nodes, id, name) {
  const nextName = readNodeName(name, `tree.${id}`);
  return requireMapped(nodes, id, (node) => ({ ...node, name: nextName }));
}

export function retypeTreeNode(nodes, id, type) {
  if (!SECTION_TYPES.has(type)) fail("invalid-type", "Тип раздела — section или global-section");
  return requireMapped(nodes, id, (node) => {
    if (!SECTION_TYPES.has(node.type)) fail("invalid-type", `Узел ${id} не является разделом`);
    return { ...node, type };
  });
}

function removeNode(nodes, id) {
  let removed = null;
  const next = [];
  for (const node of nodes) {
    if (node.id === id) {
      removed = node;
      continue;
    }
    if (node.children) {
      const nested = removeNode(node.children, id);
      if (nested.removed) {
        removed = nested.removed;
        next.push({ ...node, children: nested.nodes });
        continue;
      }
    }
    next.push(node);
  }
  return { nodes: next, removed };
}

function insertAt(nodes, node, index) {
  const at = index === undefined || index === null ? nodes.length : index;
  if (!Number.isInteger(at) || at < 0 || at > nodes.length) {
    fail("invalid-move", "Позиция переноса выходит за пределы папки");
  }
  const next = nodes.slice();
  next.splice(at, 0, node);
  return next;
}

function placeInto(nodes, parentId, node, index) {
  let found = false;
  const next = [];
  for (const item of nodes) {
    if (item.id === parentId) {
      if (item.type !== "folder") fail("invalid-move", "Перенос возможен в папку или в корень");
      found = true;
      next.push({ ...item, children: insertAt(item.children, node, index) });
      continue;
    }
    if (item.children) {
      const nested = placeInto(item.children, parentId, node, index);
      if (nested.found) {
        found = true;
        next.push({ ...item, children: nested.nodes });
        continue;
      }
    }
    next.push(item);
  }
  return { found, nodes: next };
}

function takenIds(nodes) {
  const taken = new Set();
  walk(nodes, (node) => taken.add(node.id));
  return taken;
}

export function insertTreeNode(nodes, parentId, node, index) {
  const copy = copyNode(node);
  const prefix = copy.type === "folder" ? "f" : "s";
  if (copy.type !== "folder" && !SECTION_TYPES.has(copy.type)) {
    fail("invalid-type", "Тип узла — folder, section или global-section");
  }
  readNodeId(copy.id, prefix, `tree.${copy.id ?? ""}`);
  readNodeName(copy.name, `tree.${copy.id}`);
  if (copy.type === "folder" && !Array.isArray(copy.children)) {
    fail("invalid-project", `tree.${copy.id}.children должен быть массивом`);
  }
  const taken = takenIds(nodes);
  for (const id of subtreeIds(copy)) {
    if (taken.has(id)) fail("duplicate-id", `ID ${id} повторяется`);
    taken.add(id);
  }
  if (parentId === null || parentId === undefined) return insertAt(nodes, copy, index);
  const placed = placeInto(nodes, parentId, copy, index);
  if (!placed.found) fail("missing-node", `Папка ${parentId} не найдена`);
  return placed.nodes;
}

export function moveTreeNode(nodes, id, parentId, index) {
  const current = findTreeNode(nodes, id);
  if (!current) fail("missing-node", `Узел ${id} не найден`);
  if (parentId !== null && parentId !== undefined) {
    const parent = findTreeNode(nodes, parentId);
    if (!parent) fail("missing-node", `Папка ${parentId} не найдена`);
    if (parent.type !== "folder") fail("invalid-move", "Перенос возможен в папку или в корень");
    if (current.type === "folder" && (current.id === parentId || nodeContains(current, parentId))) {
      fail("invalid-move", "Папку нельзя перенести в своего потомка");
    }
  }
  const detached = removeNode(nodes, id);
  if (parentId === null || parentId === undefined) return insertAt(detached.nodes, detached.removed, index);
  const placed = placeInto(detached.nodes, parentId, detached.removed, index);
  if (!placed.found) fail("missing-node", `Папка ${parentId} не найдена`);
  return placed.nodes;
}

export function addProjectFolder(nodes, { name, parentId = null, index } = {}) {
  const id = nextNumericId(nodes, "f");
  return { id, tree: insertTreeNode(nodes, parentId, { id, type: "folder", name, children: [] }, index) };
}

export function addProjectSection(nodes, spec) {
  const id = nextNumericId(nodes, "s");
  const node = {
    id,
    type: spec.type,
    name: spec.name,
    networks: spec.networks ?? [],
    groups: spec.groups ?? [],
    devices: spec.devices ?? [],
  };
  return { id, tree: insertTreeNode(nodes, spec.parentId ?? null, node, spec.index) };
}

function parseNodes(list, path, seen, define) {
  if (!Array.isArray(list)) fail("invalid-project", `${path} должен быть массивом`);
  return list.map((item, index) => {
    const itemPath = `${path}.${index}`;
    const node = define(item, itemPath, seen);
    claim(seen, node.id);
    if (node.type === "folder") {
      if (!Array.isArray(item.children)) fail("invalid-project", `${itemPath}.children должен быть массивом`);
      node.children = parseNodes(item.children, `${itemPath}.children`, seen, define);
    }
    return node;
  });
}

export function parseProjectTree(value, inspectInline) {
  if (value === undefined) {
    return [{ id: "s1", type: "section", name: DEFAULT_SECTION_NAME, primary: true }];
  }
  const tree = parseNodes(value, "tree", new Set(), (item, path) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) fail("invalid-project", `${path} должен быть объектом`);
    if (item.type === "folder") {
      exactKeys(item, ["children", "id", "name", "type"], path);
      return {
        id: readNodeId(item.id, "f", path),
        type: "folder",
        name: readNodeName(item.name, path),
        children: [],
      };
    }
    if (!SECTION_TYPES.has(item.type)) fail("invalid-type", `${path}: тип узла — folder, section или global-section`);
    const id = readNodeId(item.id, "s", path);
    const name = readNodeName(item.name, path);
    if (item.primary === true) {
      exactKeys(item, ["id", "name", "primary", "type"], path);
      return { id, type: item.type, name, primary: true };
    }
    exactKeys(item, ["devices", "groups", "id", "name", "networks", "type"], path);
    const slice = inspectInline(item, `sections.${id}`);
    return { id, type: item.type, name, networks: slice.networks, groups: slice.groups, devices: slice.devices };
  });
  let primary = 0;
  walk(tree, (node) => {
    if (node.primary === true) primary += 1;
  });
  if (primary !== 1) fail("invalid-project", "В дереве должен быть один основной раздел");
  return tree;
}

function parseDraftNode(item, path) {
  if (!item || typeof item !== "object" || Array.isArray(item)) fail("invalid-project", `${path} должен быть объектом`);
  if (item.type === "folder") {
    exactKeys(item, ["children", "id", "name", "type"], path);
    return {
      id: readNodeId(item.id, "f", path),
      type: "folder",
      name: readNodeName(item.name, path),
      children: [],
    };
  }
  if (!SECTION_TYPES.has(item.type)) fail("invalid-type", `${path}: тип узла — folder, section или global-section`);
  allowedKeys(item, ["id", "name", "scenario", "scheme", "type"], ["book"], path);
  if (typeof item.scheme !== "string") fail("invalid-project", `${path}.scheme должен быть строкой`);
  const scenario = copyScenario(item.scenario);
  if (!scenario) fail("invalid-project", `${path}.scenario заполнен неверно`);
  const node = {
    id: readNodeId(item.id, "s", path),
    type: item.type,
    name: readNodeName(item.name, path),
    scheme: item.scheme,
    scenario,
  };
  if (Object.hasOwn(item, "book")) {
    if (!item.book || typeof item.book !== "object" || Array.isArray(item.book)) {
      fail("invalid-project", `${path}.book заполнен неверно`);
    }
    node.book = item.book;
  }
  return node;
}

function parseDraftTree(value) {
  const tree = parseNodes(value, "tree", new Set(), parseDraftNode);
  if (!firstSectionId(tree)) fail("invalid-project", "В дереве нужен хотя бы один раздел");
  return tree;
}

function updateActive(nodes, active, snapshot) {
  return requireMapped(nodes, active, (node) => {
    if (!SECTION_TYPES.has(node.type)) fail("invalid-project", "Активным может быть только раздел");
    const next = { ...node };
    if (typeof snapshot.scheme === "string") next.scheme = snapshot.scheme;
    if (snapshot.scenario !== undefined) {
      const scenario = copyScenario(snapshot.scenario);
      if (!scenario) fail("invalid-project", "Сценарий раздела заполнен неверно");
      next.scenario = scenario;
    }
    if (Object.hasOwn(snapshot, "book")) {
      if (snapshot.book == null) delete next.book;
      else next.book = snapshot.book;
    }
    return next;
  });
}

function mirror(tree, active) {
  const section = findTreeNode(tree, active);
  if (!section || !SECTION_TYPES.has(section.type)) return null;
  const snapshot = {
    scheme: section.scheme,
    scenario: copyScenario(section.scenario),
    active,
    tree,
  };
  if (!snapshot.scenario) return null;
  if (section.book !== undefined) snapshot.book = section.book;
  return snapshot;
}

export function normalizeDraftSnapshot(snapshot) {
  try {
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
    if (snapshot.tree === undefined) {
      if (typeof snapshot.scheme !== "string") return null;
      const scenario = copyScenario(snapshot.scenario);
      if (!scenario) return null;
      const section = {
        id: "s1",
        type: "section",
        name: DEFAULT_SECTION_NAME,
        scheme: snapshot.scheme,
        scenario,
      };
      if (snapshot.book != null) section.book = snapshot.book;
      return mirror([section], "s1");
    }
    const tree = parseDraftTree(snapshot.tree);
    const requested = typeof snapshot.active === "string" ? snapshot.active : firstSectionId(tree);
    if (!findTreeNode(tree, requested)) return null;
    const live = typeof snapshot.active === "string"
      ? updateActive(tree, requested, snapshot)
      : tree;
    return mirror(live, requested);
  } catch (error) {
    if (error instanceof ConfigError) return null;
    throw error;
  }
}

export function focusDraftSection(snapshot, id) {
  const base = normalizeDraftSnapshot(snapshot);
  if (!base) return null;
  return mirror(base.tree, id);
}

export function addDraftFolder(snapshot, { name, parentId = null, index } = {}) {
  const base = normalizeDraftSnapshot(snapshot);
  if (!base) return null;
  const added = addProjectFolder(base.tree, { name, parentId, index });
  return mirror(added.tree, base.active);
}

export function addDraftSection(snapshot, spec = {}) {
  const base = normalizeDraftSnapshot(snapshot);
  if (!base) return null;
  const id = nextNumericId(base.tree, "s");
  const scenario = spec.scenario === undefined ? blankScenario() : copyScenario(spec.scenario);
  if (!scenario) fail("invalid-project", "Сценарий раздела заполнен неверно");
  const node = {
    id,
    type: spec.type,
    name: spec.name,
    scheme: spec.scheme ?? "",
    scenario,
  };
  if (spec.book != null) node.book = spec.book;
  return mirror(insertTreeNode(base.tree, spec.parentId ?? null, node, spec.index), base.active);
}

export function renameDraftNode(snapshot, id, name) {
  const base = normalizeDraftSnapshot(snapshot);
  if (!base) return null;
  return mirror(renameTreeNode(base.tree, id, name), base.active);
}

export function retypeDraftSection(snapshot, id, type) {
  const base = normalizeDraftSnapshot(snapshot);
  if (!base) return null;
  return mirror(retypeTreeNode(base.tree, id, type), base.active);
}

export function moveDraftNode(snapshot, id, parentId, index) {
  const base = normalizeDraftSnapshot(snapshot);
  if (!base) return null;
  return mirror(moveTreeNode(base.tree, id, parentId, index), base.active);
}
