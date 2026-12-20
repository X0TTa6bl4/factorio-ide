/** Клонирование результатов inspect для postMessage Worker без функций (contextAt, методы устройств и т.п.). */

function cloneForTransfer(value, seen = new WeakMap()) {
  if (value === null) return null;
  const type = typeof value;
  if (type === "function" || type === "symbol" || type === "undefined") return undefined;
  if (type !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Map) {
    const out = new Map();
    seen.set(value, out);
    for (const [key, entry] of value) {
      const next = cloneForTransfer(entry, seen);
      if (next !== undefined) out.set(key, next);
    }
    return out;
  }
  if (value instanceof Set) {
    const out = [];
    seen.set(value, out);
    for (const entry of value) {
      const next = cloneForTransfer(entry, seen);
      if (next !== undefined) out.push(next);
    }
    return out;
  }
  if (Array.isArray(value)) {
    const out = [];
    seen.set(value, out);
    for (const entry of value) {
      const next = cloneForTransfer(entry, seen);
      if (next !== undefined) out.push(next);
    }
    return out;
  }
  const out = {};
  seen.set(value, out);
  for (const [key, entry] of Object.entries(value)) {
    const next = cloneForTransfer(entry, seen);
    if (next !== undefined) out[key] = next;
  }
  return out;
}

export function serializableInspected(inspected) {
  return cloneForTransfer(inspected);
}

export function serializableChecked(checked) {
  return cloneForTransfer(checked);
}

/** Проверка, что значение передаётся через structuredClone / postMessage. */
export function assertPostMessageCloneable(value) {
  if (typeof structuredClone !== "function") return;
  structuredClone(value);
}