/** Дерево папок и разделов одного проекта. Не исполняет схему и не зависит от DOM. */

import { ConfigError } from "./errors.js";
import { parseNetworkName } from "./network-document.js";

export const DEFAULT_SECTION_NAME = "Main";
export const SECTION_NAME_HINT = "Английское имя в PascalCase. Оно должно быть уникальным во всём проекте.";
export const SECTION_NAME_FORMAT_MESSAGE = "Напишите имя латиницей в PascalCase, например NorthStation.";

const SECTION_NAME_PATTERN = /^[A-Z][A-Za-z0-9]*$/;

const SECTION_TYPES = new Set(["section", "global-section"]);

function cloneBook(book) {
  if (book === null || book === undefined) return book;
  return structuredClone(book);
}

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

function readNetworks(value, path) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) fail("invalid-project", `${path}.networks должен быть массивом`);
  const seen = new Set();
  return value.map((item, index) => {
    const itemPath = `${path}.networks.${index}`;
    allowedKeys(item, ["color", "name"], ["ownerSectionId"], itemPath);
    const parsed = parseNetworkName(item.name);
    if (!parsed || (item.color !== "red" && item.color !== "green") || parsed.color !== item.color) {
      fail("invalid-name", `${itemPath} не называет провод red_* или green_* своего цвета`);
    }
    if (seen.has(item.name)) fail("invalid-project", `${itemPath}: сеть ${item.name} повторяется`);
    seen.add(item.name);
    const record = { name: item.name, color: item.color };
    if (Object.hasOwn(item, "ownerSectionId")) {
      record.ownerSectionId = readNodeId(item.ownerSectionId, "s", `${itemPath}.ownerSectionId`);
    }
    return record;
  });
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

export function isSectionName(value) {
  return typeof value === "string"
    && value.length >= 1
    && value.length <= 120
    && SECTION_NAME_PATTERN.test(value);
}

export function sectionNameTakenMessage(name) {
  return `Раздел ${name} уже есть в проекте.`;
}

function collectSections(nodes, into = []) {
  for (const node of nodes ?? []) {
    if (!node || typeof node !== "object") continue;
    if (SECTION_TYPES.has(node.type)) into.push(node);
    if (Array.isArray(node.children)) collectSections(node.children, into);
  }
  return into;
}

/** Формат и единственность имени раздела. `exceptId` исключает переименовываемый раздел. */
export function sectionNameProblem(name, nodes, { exceptId = null } = {}) {
  if (!isSectionName(name)) return { code: "invalid-name", message: SECTION_NAME_FORMAT_MESSAGE };
  for (const node of collectSections(nodes)) {
    if (node.id === exceptId) continue;
    if (node.name === name) return { code: "duplicate-name", message: sectionNameTakenMessage(name) };
  }
  return null;
}

function sectionNameLabel(node) {
  if (typeof node?.name === "string" && node.name.length > 0 && node.name.length <= 120 && !/[\u0000-\u001f]/.test(node.name)) {
    return node.name;
  }
  return typeof node?.id === "string" && node.id !== "" ? node.id : "без имени";
}

/** Первая ошибка имени раздела. Папки не проверяет. */
export function explainSectionNames(nodes) {
  if (!Array.isArray(nodes)) return null;
  for (const node of collectSections(nodes)) {
    const problem = sectionNameProblem(node.name, nodes, { exceptId: node.id });
    if (!problem) continue;
    const message = problem.code === "duplicate-name"
      ? problem.message
      : `Раздел ${sectionNameLabel(node)}: ${problem.message}`;
    return {
      code: problem.code,
      message,
      sectionId: typeof node.id === "string" ? node.id : null,
      sectionName: typeof node.name === "string" ? node.name : "",
    };
  }
  return null;
}

function enforceSectionNames(tree) {
  const issue = explainSectionNames(tree);
  if (issue) fail(issue.code, issue.message);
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
  const current = findTreeNode(nodes, id);
  if (!current) fail("missing-node", `Узел ${id} не найден`);
  if (SECTION_TYPES.has(current.type)) {
    const problem = sectionNameProblem(name, nodes, { exceptId: id });
    if (problem) fail(problem.code, problem.message);
    return requireMapped(nodes, id, (node) => ({ ...node, name }));
  }
  const nextName = readNodeName(name, `tree.${id}`);
  return requireMapped(nodes, id, (node) => ({ ...node, name: nextName }));
}

export function retypeTreeNode(nodes, id, type) {
  if (!SECTION_TYPES.has(type)) fail("invalid-type", "Тип раздела — section или global-section");
  return requireMapped(nodes, id, (node) => {
    if (!SECTION_TYPES.has(node.type)) fail("invalid-type", `Узел ${id} не является разделом`);
    const next = { ...node, type };
    if (node.type === "global-section" && type === "section" && Array.isArray(next.networks)) {
      next.networks = next.networks.filter(
        (item) => !(typeof item.ownerSectionId === "string" && item.ownerSectionId === id),
      );
      if (next.networks.length === 0) delete next.networks;
    }
    return next;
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
  if (SECTION_TYPES.has(copy.type)) {
    const problem = sectionNameProblem(copy.name, nodes);
    if (problem) fail(problem.code, problem.message);
  } else {
    readNodeName(copy.name, `tree.${copy.id}`);
  }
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

function sectionIdsInOrder(nodes) {
  const ids = [];
  walk(nodes, (node) => {
    if (SECTION_TYPES.has(node.type)) ids.push(node.id);
  });
  return ids;
}

function nearestSectionId(nodes, id) {
  const ids = sectionIdsInOrder(nodes);
  const index = ids.indexOf(id);
  if (index < 0) return firstSectionId(nodes);
  return ids[index + 1] ?? ids[index - 1] ?? null;
}

export function removeTreeNode(nodes, id) {
  const current = findTreeNode(nodes, id);
  if (!current) fail("missing-node", `Узел ${id} не найден`);
  if (current.type === "folder") {
    if (!Array.isArray(current.children) || current.children.length > 0) {
      fail("folder-not-empty", "Папка не пуста");
    }
  } else if (SECTION_TYPES.has(current.type)) {
    if (sectionIdsInOrder(nodes).length <= 1) fail("last-section", "Нельзя удалить последний раздел");
  } else fail("invalid-type", `Узел ${id} нельзя удалить`);
  const detached = removeNode(nodes, id);
  if (!detached.removed) fail("missing-node", `Узел ${id} не найден`);
  return detached.nodes;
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
    const name = item.name;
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
  enforceSectionNames(tree);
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
  allowedKeys(item, ["id", "name", "scenario", "scheme", "type"], ["book", "networks"], path);
  if (typeof item.scheme !== "string") fail("invalid-project", `${path}.scheme должен быть строкой`);
  const scenario = copyScenario(item.scenario);
  if (!scenario) fail("invalid-project", `${path}.scenario заполнен неверно`);
  const node = {
    id: readNodeId(item.id, "s", path),
    type: item.type,
    name: item.name,
    scheme: item.scheme,
    scenario,
  };
  const networks = readNetworks(item.networks, path);
  if (networks && networks.length > 0) node.networks = networks;
  if (Object.hasOwn(item, "book")) {
    if (!item.book || typeof item.book !== "object" || Array.isArray(item.book)) {
      fail("invalid-project", `${path}.book заполнен неверно`);
    }
    node.book = cloneBook(item.book);
  }
  return node;
}

function parseDraftTree(value) {
  const tree = parseNodes(value, "tree", new Set(), parseDraftNode);
  enforceSectionNames(tree);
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
      else next.book = cloneBook(snapshot.book);
    }
    if (Object.hasOwn(snapshot, "networks")) {
      const networks = readNetworks(snapshot.networks, "active");
      if (networks && networks.length > 0) next.networks = networks;
      else delete next.networks;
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
  if (section.book !== undefined) snapshot.book = cloneBook(section.book);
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
      const networks = readNetworks(snapshot.networks, "section");
      if (networks && networks.length > 0) section.networks = networks;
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
  const networks = readNetworks(spec.networks, "section");
  if (networks && networks.length > 0) node.networks = networks;
  return mirror(insertTreeNode(base.tree, spec.parentId ?? null, node, spec.index), base.active);
}

function locateTreeNode(nodes, id, parentId = null) {
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node.id === id) return { node, parentId, index };
    if (Array.isArray(node.children)) {
      const nested = locateTreeNode(node.children, id, node.id);
      if (nested) return nested;
    }
  }
  return null;
}

/** Копия раздела сразу под источником; активным становится новый раздел. */
export function duplicateDraftSection(snapshot, sourceId, name) {
  const base = normalizeDraftSnapshot(snapshot);
  if (!base) return null;
  const placed = locateTreeNode(base.tree, sourceId);
  if (!placed) fail("missing-node", `Узел ${sourceId} не найден`);
  if (!SECTION_TYPES.has(placed.node.type)) {
    fail("invalid-type", "Копировать можно только раздел");
  }
  const scenario = copyScenario(placed.node.scenario);
  if (!scenario) fail("invalid-project", "Сценарий раздела заполнен неверно");
  const id = nextNumericId(base.tree, "s");
  const node = {
    id,
    type: placed.node.type,
    name,
    scheme: placed.node.scheme,
    scenario,
  };
  if (placed.node.book != null) node.book = structuredClone(placed.node.book);
  const networks = readNetworks(placed.node.networks, "section");
  if (networks && networks.length > 0) node.networks = networks;
  const tree = insertTreeNode(base.tree, placed.parentId, node, placed.index + 1);
  return mirror(tree, id);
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

/** Явная сеть раздела. Старый черновик без поля `networks` не меняется. */
export function declareDraftNetwork(snapshot, sectionId, name) {
  const parsed = parseNetworkName(name);
  if (!parsed || typeof sectionId !== "string") return null;
  const base = normalizeDraftSnapshot(snapshot);
  if (!base) return null;
  const node = findTreeNode(base.tree, sectionId);
  if (!node || !SECTION_TYPES.has(node.type)) return null;
  const networks = Array.isArray(node.networks)
    ? node.networks.map((item) => ({
      name: item.name,
      color: item.color,
      ...(Object.hasOwn(item, "ownerSectionId") ? { ownerSectionId: item.ownerSectionId } : {}),
    }))
    : [];
  if (!networks.some((item) => item.name === name)) networks.push({ name, color: parsed.color });
  node.networks = networks;
  return mirror(base.tree, base.active);
}

export function removeDraftNode(snapshot, id) {
  const base = normalizeDraftSnapshot(snapshot);
  if (!base) return null;
  const current = findTreeNode(base.tree, id);
  if (!current) fail("missing-node", `Узел ${id} не найден`);
  const hoisted = [];
  if (SECTION_TYPES.has(current.type) && Array.isArray(current.networks)) {
    for (const item of current.networks) {
      if (item.ownerSectionId === id) {
        hoisted.push({ name: item.name, color: item.color, ownerSectionId: id });
      }
    }
  }
  let active = base.active;
  if (SECTION_TYPES.has(current.type) && current.id === base.active) active = nearestSectionId(base.tree, id);
  const tree = removeTreeNode(base.tree, id);
  if (hoisted.length > 0) {
    const hostId = firstSectionId(tree);
    const host = hostId ? findTreeNode(tree, hostId) : null;
    if (host && SECTION_TYPES.has(host.type)) {
      const networks = Array.isArray(host.networks)
        ? host.networks.map((item) => ({
          name: item.name,
          color: item.color,
          ...(Object.hasOwn(item, "ownerSectionId") ? { ownerSectionId: item.ownerSectionId } : {}),
        }))
        : [];
      for (const item of hoisted) {
        const existing = networks.find((entry) => entry.name === item.name && entry.color === item.color);
        if (existing) existing.ownerSectionId = id;
        else networks.push({ ...item });
      }
      host.networks = networks;
    }
  }
  const nextActive = findTreeNode(tree, active);
  if (!nextActive || !SECTION_TYPES.has(nextActive.type)) active = firstSectionId(tree);
  return mirror(tree, active);
}
