/** Общие границы блоков конфигурации. Токены — из грамматики; второй парсер значений не строится. */

import { tokenize } from "./config-grammar.js";
import { DEVICE_FIELDS, OBJECT_TYPES, elementSchema, schemaFor } from "./config-schema.js";

const CALL_TYPES = new Set(["Arithmetic", "Constant", "Decider", "Selector"]);
const LEGACY = new Map([
  ["arithmetic", "Arithmetic"],
  ["decider", "Decider"],
  ["constant", "Constant"],
  ["selector", "Selector"],
  ["event", "EventCombinator"],
  ["lamp", "Lamp"],
  ["storage", "Storage"],
  ["station", "Station"],
  ["train", "Train"],
]);
const VALUE_KEYS = new Set([
  ...Object.values(DEVICE_FIELDS).flat(),
  "left_operand", "right_operand", "operation", "logic", "signal", "constant", "receiver",
  "min", "max", "group", "multiplier", "sort", "compare", "quality", "source", "destination",
]);
const STATEMENT_STARTS = new Set([...LEGACY.keys(), ...CALL_TYPES, "group", "peers", "new", "const"]);
const CONTRACT_ALIAS = { "Constant.Group": "ConstantGroup" };
const CLOSER = { object: "}", array: "]", paren: ")" };

function contractName(name) {
  return CONTRACT_ALIAS[name] ?? name;
}

function tokenRange(token) {
  return { start: token.start, end: token.end };
}

function typeAccepts(name, names) {
  const type = OBJECT_TYPES[name];
  if (!type) return false;
  const variants = type.union ?? [{ fields: type.fields.map((field) => field.name) }];
  return variants.some((variant) => names.every((item) => variant.fields.includes(item)));
}

function resolveType(schema, names, narrow) {
  if (!schema || schema.kind === "unknown") return { type: null, typeStatus: "unknown", candidates: [] };
  const parts = String(schema.type ?? "")
    .split(" | ")
    .map((part) => contractName(part.trim()))
    .filter((part) => part && part !== "unknown" && part !== "null");
  if (parts.length === 0) return { type: null, typeStatus: "unknown", candidates: [] };
  if (parts.length === 1) return { type: parts[0], typeStatus: "exact", candidates: parts };
  if (!narrow || names.length === 0) return { type: null, typeStatus: "ambiguous", candidates: parts };
  const matched = parts.filter((name) => typeAccepts(name, names));
  if (matched.length === 1) return { type: matched[0], typeStatus: "exact", candidates: matched };
  if (matched.length === 0) return { type: null, typeStatus: "unknown", candidates: [] };
  return { type: null, typeStatus: "ambiguous", candidates: matched };
}

function publishSlot(slot, separator, named) {
  const tainted = slot.tainted === true;
  const nestedOpen = Boolean(slot.value && slot.value.boundary && slot.value.boundary !== "exact");
  const valueRange = tainted || nestedOpen || slot.valueFrom == null
    ? null
    : { start: slot.valueFrom, end: slot.valueTo };
  let status = "complete";
  if (tainted) status = "ambiguous";
  else if (nestedOpen) status = "incomplete";
  else if (valueRange == null) status = "missing-value";
  const nameRange = named ? slot.nameRange ?? null : null;
  const colon = named ? slot.colon ?? null : null;
  let range = null;
  if (nameRange && valueRange && status === "complete") range = { start: nameRange.start, end: valueRange.end };
  else if (nameRange && colon) range = { start: nameRange.start, end: colon.end };
  else if (valueRange) range = valueRange;
  else if (nameRange) range = { ...nameRange };
  const value = tainted ? null : (slot.value ?? (valueRange ? { kind: "atom", range: valueRange } : null));
  return {
    name: named ? slot.name ?? null : null,
    nameRange,
    colon,
    value,
    valueRange,
    range,
    separator: separator ? tokenRange(separator) : null,
    status,
    reliable: status !== "ambiguous",
    related: [nameRange, colon, valueRange, separator ? tokenRange(separator) : null].filter(Boolean),
  };
}

/**
 * Разбор границ (), [] и {} по токенам грамматики.
 * `revision` чужого снимка не совпадает — `blocksFor` вернёт null.
 */
export function analyzeBlocks(text, { revision = null, tokens = null } = {}) {
  const source = typeof text === "string" ? text : "";
  const list = tokens ?? tokenize(source);
  const issues = [];
  let quiet = false;
  const root = {
    kind: "document",
    range: { start: 0, end: source.length },
    boundary: "exact",
    reliable: true,
    children: [],
    openField: null,
    openElement: null,
  };
  const blockStack = [root];
  const frames = [];
  let mode = "statement";
  let owner = null;
  let pendingKey = null;
  let pendingKeyRange = null;
  let pendingLoose = null;
  let valueKey = null;
  let callee = null;
  const snapshots = [];

  const top = () => frames.at(-1) ?? null;
  const topBlock = () => blockStack.at(-1) ?? root;

  function issue(item) {
    if (quiet) return;
    issues.push({
      code: item.code,
      message: item.message,
      range: item.range ?? null,
      precise: item.precise !== false && item.range != null,
    });
  }

  function snapshotWalk() {
    const copied = frames.map((frame) => ({
      kind: frame.kind,
      owner: frame.owner,
      key: frame.key,
      schema: frame.schema,
      seen: new Set(frame.seen),
      start: frame.start,
      callee: frame.callee ?? null,
    }));
    let modeNow = mode;
    if (modeNow === "after-class" && copied.at(-1)?.kind === "paren") modeNow = "value";
    const openParen = [...copied].reverse().find((frame) => frame.kind === "paren");
    return {
      frames: copied,
      mode: modeNow,
      owner,
      valueKey,
      callee: openParen?.callee ?? null,
    };
  }

  function activeSlot() {
    const block = topBlock();
    if (block.kind === "object") return block.openField;
    if (block.kind === "array") return block.openElement;
    return null;
  }

  function extendCalls(token) {
    for (const block of blockStack) {
      for (const slot of [block.openField, block.openElement]) {
        if (slot?.callDepth > 0 && !slot.tainted) slot.valueTo = token.end;
      }
    }
  }

  function noteValueToken(token) {
    const block = topBlock();
    if (block.kind === "array" && !block.openElement) {
      block.openElement = {
        value: null,
        valueFrom: null,
        valueTo: null,
        status: "open",
        tainted: false,
        callDepth: 0,
      };
    }
    extendCalls(token);
    const slot = activeSlot();
    if (!slot || slot.status !== "open" || slot.value || slot.tainted || slot.callDepth > 0) return;
    if (slot.valueFrom == null) {
      slot.valueFrom = token.start;
      slot.valueTo = token.end;
      slot.atom = token.type === "ident" ? "ident" : token.type;
      return;
    }
    const atom = slot.atom;
    const continues = (atom === "ident" || atom === "path") && (token.type === "." || token.type === "ident" && atom === "path");
    const dotted = (atom === "ident" || atom === "path") && token.type === ".";
    if (dotted) {
      slot.atom = "path";
      slot.valueTo = token.end;
      return;
    }
    if (continues) {
      slot.valueTo = token.end;
      return;
    }
    if (!slot.reported) {
      slot.reported = true;
      slot.tainted = true;
      issue({
        code: "ambiguous",
        message: "Граница значения неоднозначна",
        range: tokenRange(token),
        precise: false,
      });
    }
  }

  function finishField(block, separator) {
    const slot = block.openField;
    if (!slot) return;
    block.openField = null;
    const field = publishSlot(slot, separator, true);
    if (field.status === "missing-value") {
      const at = slot.colon?.end ?? separator?.start ?? block.range.end;
      issue({
        code: "missing-value",
        message: "Нет значения поля",
        range: { start: at, end: at },
        precise: true,
      });
    }
    block.fields.push(field);
  }

  function finishElement(block, separator) {
    const slot = block.openElement;
    if (!slot) return;
    block.openElement = null;
    block.elements.push(publishSlot(slot, separator, false));
  }

  function adoptChild(child) {
    const parent = blockStack.at(-2);
    if (!parent) return;
    const slot = parent.kind === "object" ? parent.openField : parent.kind === "array" ? parent.openElement : null;
    if (!slot || slot.value || slot.status !== "open" || slot.callDepth > 0) return;
    if (slot.valueFrom != null && child.kind === "paren") return;
    slot.value = child;
    slot.valueFrom = child.range.start;
    slot.valueTo = child.range.end;
  }

  function pushFrame(token, kind, walkFrame, blockOwner, key, schema, element) {
    const block = {
      kind,
      type: null,
      typeStatus: "unknown",
      candidates: [],
      elementType: null,
      range: tokenRange(token),
      boundary: "incomplete",
      reliable: true,
      open: tokenRange(token),
      close: null,
      owner: blockOwner,
      key,
      element,
      fields: kind === "object" ? [] : null,
      elements: kind === "array" ? [] : null,
      children: [],
      schema,
      openField: null,
      openElement: null,
    };
    const parent = topBlock();
    parent.children.push(block);
    blockStack.push(block);
    frames.push(walkFrame);
    adoptChild(block);
    if (kind === "object") mode = "key";
    else mode = "value";
    if (kind !== "paren") {
      pendingKey = null;
      pendingKeyRange = null;
      if (kind === "object") valueKey = null;
      pendingLoose = null;
    }
  }

  function closeFrame(token) {
    extendCalls(token);
    if (frames.length === 0) {
      issue({
        code: "mismatch",
        message: "Лишняя закрывающая скобка",
        range: tokenRange(token),
        precise: true,
      });
      quiet = true;
      return;
    }
    const block = topBlock();
    const expected = source[block.open.start] === "(" ? ")" : CLOSER[block.kind];
    const exact = token.type === expected;
    if (!exact) {
      if (block.openField && block.openField.valueFrom == null && !block.openField.value) block.openField.tainted = true;
      if (block.openElement && block.openElement.valueFrom == null && !block.openElement.value) block.openElement.tainted = true;
    } else if (block.kind !== "object" && block.kind !== "array") {
      noteValueToken(token);
    }
    if (block.kind === "object") finishField(block, null);
    if (block.kind === "array") finishElement(block, null);
    blockStack.pop();
    frames.pop();
    if (exact) {
      block.close = { start: token.start, end: token.end, exact: true };
      block.boundary = "exact";
      block.range = { start: block.open.start, end: token.end };
    } else {
      block.close = null;
      block.boundary = "ambiguous";
      block.reliable = false;
      block.range = { start: block.open.start, end: token.start };
      issue({
        code: "mismatch",
        message: "Скобка не совпадает с открывающей",
        range: tokenRange(token),
        precise: true,
      });
      if (frames.length === 0) quiet = true;
    }
    const parent = topBlock();
    const slot = parent?.openField?.value === block
      ? parent.openField
      : parent?.openElement?.value === block
        ? parent.openElement
        : null;
    if (slot) {
      if (exact && !slot.tainted) {
        slot.valueFrom = block.range.start;
        slot.valueTo = block.range.end;
      } else {
        slot.tainted = true;
        slot.value = null;
      }
    }
  }

  function openObject(token, walkOwner, blockOwner, key, schema, element) {
    noteValueToken(token);
    pushFrame(token, "object", {
      kind: "object",
      owner: walkOwner,
      key,
      schema,
      seen: new Set(),
      start: token.start,
      callee: null,
    }, blockOwner, key, schema, element);
  }

  for (const [index, token] of list.entries()) {
    if (quiet && frames.length === 0 && (token.type === "{" || token.type === "[" || token.type === "(" || (token.type === "ident" && STATEMENT_STARTS.has(token.value)))) {
      quiet = false;
    }
    if (token.type === "comment") {
      if (token.unclosed) {
        issue({
          code: "unclosed",
          message: "Комментарий не закрыт",
          range: tokenRange(token),
          precise: true,
        });
      }
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === "string") {
      noteValueToken(token);
      if (token.closed === false) {
        issue({
          code: "unclosed",
          message: "Строка не закрыта",
          range: tokenRange(token),
          precise: true,
        });
      }
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === "{") {
      if (mode === "peers-name") {
        openObject(token, null, "peers", null, schemaFor("peers"), false);
      } else if (frames.length === 0 && (mode === "statement" || mode === "legacy-eq")) {
        openObject(token, null, null, null, schemaFor(null, null), false);
      } else {
        const parent = top();
        const key = parent?.kind === "array" ? parent.key : valueKey;
        const schema = parent?.kind === "array" ? elementSchema(owner, parent.key) : schemaFor(owner, key);
        openObject(token, owner, owner, key, schema, parent?.kind === "array");
      }
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === "}") {
      closeFrame(token);
      const parent = top();
      mode = parent?.kind === "object" ? "key" : parent?.kind === "array" ? "value" : "statement";
      pendingKey = null;
      pendingKeyRange = null;
      valueKey = null;
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === "[") {
      const schema = schemaFor(owner, valueKey);
      noteValueToken(token);
      pushFrame(token, "array", {
        kind: "array",
        owner,
        key: valueKey,
        schema: null,
        seen: new Set(),
        start: token.start,
        callee: null,
      }, owner, valueKey, schema, false);
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === "]") {
      closeFrame(token);
      mode = top()?.kind === "object" ? "key" : "value";
      valueKey = null;
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === "(") {
      if (frames.length === 0 && mode === "call-name") {
        let next = index + 1;
        while (list[next]?.type === "comment") next += 1;
        if (list[next]?.type !== "{") {
          openObject(token, owner, owner, null, schemaFor(owner, null), false);
          snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
          continue;
        }
      }
      const slot = activeSlot();
      if (slot && slot.status === "open" && slot.valueFrom != null && !slot.value) {
        slot.callDepth = (slot.callDepth ?? 0) + 1;
        slot.valueTo = token.end;
      } else {
        noteValueToken(token);
      }
      pushFrame(token, "paren", {
        kind: "paren",
        owner,
        key: valueKey,
        callee,
        schema: null,
        seen: new Set(),
        start: token.start,
        callee,
      }, owner, valueKey, null, false);
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === ")") {
      const consumed = blockStack.some((block) => (block.openField?.callDepth > 0) || (block.openElement?.callDepth > 0));
      if (consumed) {
        for (let index = blockStack.length - 1; index >= 0; index -= 1) {
          const slot = blockStack[index].openField?.callDepth > 0
            ? blockStack[index].openField
            : blockStack[index].openElement?.callDepth > 0
              ? blockStack[index].openElement
              : null;
          if (!slot) continue;
          slot.callDepth -= 1;
          slot.valueTo = token.end;
          break;
        }
      }
      closeFrame(token);
      callee = null;
      mode = top()?.kind === "object" ? "key" : "statement";
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === ",") {
      const kind = top()?.kind;
      if (kind === "object") {
        const block = topBlock();
        if (block.openField) finishField(block, token);
        else {
          issue({
            code: "extra-separator",
            message: "Лишний разделитель",
            range: tokenRange(token),
            precise: true,
          });
        }
        mode = "key";
        pendingKey = null;
        pendingKeyRange = null;
        valueKey = null;
      } else if (kind === "array") {
        const block = topBlock();
        if (block.openElement) finishElement(block, token);
        else {
          issue({
            code: "extra-separator",
            message: "Лишний разделитель",
            range: tokenRange(token),
            precise: true,
          });
        }
      }
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === ":") {
      const key = pendingKey ?? pendingLoose;
      if (key && (top()?.kind === "object" || pendingLoose)) {
        top()?.seen.add(key);
        const block = topBlock();
        if (block.kind === "object" && pendingKey && pendingKeyRange) {
          if (block.openField) finishField(block, null);
          block.openField = {
            name: pendingKey,
            nameRange: pendingKeyRange,
            colon: tokenRange(token),
            value: null,
            valueFrom: null,
            valueTo: null,
            status: "open",
            tainted: false,
            callDepth: 0,
          };
        }
        valueKey = key;
        mode = "value";
      } else if (top()?.kind === "object" || top()?.kind === "array") {
        issue({
          code: "ambiguous",
          message: "Двоеточие без имени поля",
          range: tokenRange(token),
          precise: false,
        });
      }
      pendingKey = null;
      pendingKeyRange = null;
      pendingLoose = null;
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === "=") {
      if (mode === "legacy-name") mode = "legacy-eq";
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type === ".") {
      if (mode === "after-class") mode = "after-dot";
      else noteValueToken(token);
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.type !== "ident") {
      if (token.type === "number" || token.type === "operator" || token.type === "junk") noteValueToken(token);
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    callee = token.value === "withQuality" ? "withQuality" : null;
    if (mode === "after-new") {
      owner = token.value;
      mode = "after-class";
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (mode === "after-dot") {
      if (owner === "Constant" && token.value === "Group") owner = "Constant.Group";
      mode = "after-class";
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (mode === "key" && top()?.kind === "object") {
      pendingKey = token.value;
      pendingKeyRange = tokenRange(token);
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (mode === "value" || mode === "call-name" || mode === "legacy-name" || mode === "peers-name" || mode === "after-class") {
      if (mode === "value") noteValueToken(token);
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.value === "new" && frames.length === 0 && (mode === "statement" || mode === "legacy-eq")) {
      mode = "after-new";
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (frames.length > 0 || mode !== "statement") {
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (CALL_TYPES.has(token.value)) {
      owner = token.value;
      mode = "call-name";
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (LEGACY.has(token.value)) {
      owner = LEGACY.get(token.value);
      mode = "legacy-name";
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.value === "peers") {
      mode = "peers-name";
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (token.value === "group") {
      owner = "Constant.Group";
      mode = "legacy-name";
      snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
      continue;
    }
    if (VALUE_KEYS.has(token.value)) pendingLoose = token.value;
    snapshots.push({ tokenStart: token.start, tokenEnd: token.end, walk: snapshotWalk() });
  }

  while (frames.length > 0) {
    const block = topBlock();
    if (block.kind === "object") finishField(block, null);
    if (block.kind === "array") finishElement(block, null);
    blockStack.pop();
    frames.pop();
    block.close = null;
    block.boundary = "incomplete";
    block.reliable = false;
    block.range = { start: block.open.start, end: source.length };
    issue({
      code: "unclosed",
      message: "Скобка не закрыта",
      range: { start: block.open.start, end: block.open.end },
      precise: true,
    });
    const parent = topBlock();
    const slot = parent?.openField?.value === block
      ? parent.openField
      : parent?.openElement?.value === block
        ? parent.openElement
        : null;
    if (slot) slot.tainted = true;
  }

  function assign(block) {
    if (block.kind === "object") {
      const names = (block.fields ?? [])
        .filter((field) => field.name && field.reliable && field.status !== "ambiguous")
        .map((field) => field.name);
      const resolved = resolveType(block.schema, names, block.boundary !== "ambiguous");
      block.type = resolved.type;
      block.typeStatus = resolved.typeStatus;
      block.candidates = resolved.candidates;
    } else if (block.kind === "array") {
      const elementType = block.schema?.elementType ?? null;
      block.elementType = elementType && !String(elementType).includes("|") ? contractName(elementType) : null;
      block.type = null;
      block.typeStatus = "unknown";
      block.candidates = [];
    } else {
      block.type = null;
      block.typeStatus = "unknown";
      block.candidates = [];
    }
    for (const child of block.children ?? []) assign(child);
    delete block.schema;
    delete block.openField;
    delete block.openElement;
  }
  for (const child of root.children) assign(child);

  function boundaryOk(blocks) {
    for (const block of blocks) {
      if (block.boundary !== "exact" || block.reliable === false) return false;
      if (!boundaryOk(block.children ?? [])) return false;
    }
    return true;
  }

  const analysis = {
    revision,
    length: source.length,
    reliable: boundaryOk(root.children),
    blocks: root.children,
    issues,
    contextAt(caret, span = { start: caret, end: caret }) {
      let walk = {
        frames: [],
        mode: "statement",
        owner: null,
        valueKey: null,
        callee: null,
      };
      for (const snap of snapshots) {
        if (snap.tokenStart >= caret) break;
        if (span.end > span.start && snap.tokenStart >= span.start) break;
        if (snap.tokenEnd > caret) break;
        walk = snap.walk;
      }
      return walk;
    },
  };
  return analysis;
}

/** Снимок другой revision не отдаёт диапазоны. */
export function blocksFor(analysis, revision) {
  if (!analysis || analysis.revision !== revision) return null;
  return analysis;
}

export function visitBlocks(blocks, visit) {
  for (const block of blocks ?? []) {
    visit(block);
    visitBlocks(block.children ?? [], visit);
  }
}

export function blockAt(analysis, offset) {
  if (!analysis) return null;
  let found = null;
  visitBlocks(analysis.blocks, (block) => {
    if (offset >= block.range.start && offset <= block.range.end) found = block;
  });
  return found;
}
