import { invalid } from "./syntax.js";

export const types = new Map([
  ["Item", "item"], ["Fluid", "fluid"], ["Entity", "entity"], ["Recipe", "recipe"],
  ["Signal", "virtual"], ["SpaceLocation", "space-location"], ["AsteroidChunk", "asteroid-chunk"],
  ["Quality", "quality"],
]);

export function signal(node, catalog, report) {
  const [prefix, key, quality, extra] = node.parts;
  const type = types.get(prefix.value);
  if (!type) invalid(prefix, "unknown-id");
  if (extra) invalid(extra, "invalid-syntax");
  const entry = catalog.getByKey(type, key.value);
  if (!entry.ok || !entry.value) {
    report(entry.ok ? "unknown-entry" : entry.error.code, key);
    return null;
  }
  if (entry.value.role === "meta") {
    if (quality) invalid(quality);
    return key.value;
  }
  const checked = catalog.validateSignal({
    type, name: entry.value.name, quality: quality?.value ?? "normal",
  });
  if (!checked.ok) {
    const { code } = checked.error;
    report(code, code === "unsupported-quality" && quality ? quality : node);
    return null;
  }
  return checked.value;
}

export function sectionValues(declarations, catalog, report) {
  const constants = new Map();
  const resolved = new Map();
  const used = new Set();
  for (const declaration of declarations) {
    if (declaration.type.value === "const") constants.set(declaration.name.value, declaration);
  }

  function literal(node) {
    if (node.kind === "path") return signal(node, catalog, report);
    if (node.kind !== "number" || !Number.isFinite(Number(node.value))) invalid(node);
    return Number(node.value);
  }

  // Ссылка имеет ровно одну цель. Обходим цепочку без рекурсии, включая ссылки вперёд.
  function resolve(start) {
    const chain = new Set();
    let node = start;
    while (node.kind === "identifier") {
      const name = node.value;
      if (!constants.has(name)) invalid(node, "unknown-id");
      if (chain.has(name)) invalid(node, "cyclic-reference");
      if (resolved.has(name)) break;
      chain.add(name);
      node = constants.get(name).value;
      if (node.kind === "identifier") used.add(node.value);
    }
    const value = node.kind === "identifier" ? resolved.get(node.value) : literal(node);
    for (const name of chain) resolved.set(name, value);
    return value;
  }

  for (const { name } of constants.values()) resolve(name);

  function read(node) {
    if (node.kind !== "identifier") return literal(node);
    used.add(node.value);
    if (!resolved.has(node.value)) invalid(node, "unknown-id");
    return resolved.get(node.value);
  }

  function warnUnused() {
    for (const { name } of constants.values()) {
      if (!used.has(name.value)) report("unused-const", name, "warning");
    }
  }

  return { read, warnUnused };
}
