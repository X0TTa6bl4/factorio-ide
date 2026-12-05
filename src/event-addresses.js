/** Адреса `self` и `Раздел.Блок`: ссылка на экземпляр и снимок публичных полей. */

import { RuntimeError } from "./errors.js";
import { cloneRuntimeJson } from "./json-value.js";
import { isSectionName } from "./project-sections.js";

const RESERVED = new Set(["self", "Network", "Signal", "EventCombinator"]);
const books = new Map();
const snapshots = new Map();
const bookOrder = [];
const refIds = new WeakMap();
let active = null;

function fail(code, message) {
  throw new RuntimeError(code, message);
}

function deny() {
  fail("readonly-state", "Публичное состояние доступно только для чтения.");
}

function freezeTree(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) value[index] = freezeTree(value[index]);
    return Object.freeze(value);
  }
  for (const key of Object.keys(value)) value[key] = freezeTree(value[key]);
  return Object.freeze(value);
}

function copyNames(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((name) => typeof name === "string");
}

function rememberBook(token, book) {
  if (books.has(token)) return;
  books.set(token, book);
  bookOrder.push(token);
  while (bookOrder.length > 16) {
    const oldest = bookOrder.shift();
    if (oldest !== token) books.delete(oldest);
  }
}

function makeBook(addresses) {
  const index = new Map();
  const byId = new Map();
  const sections = new Set();
  const refs = new Map();
  for (const item of addresses ?? []) {
    if (!item || typeof item.id !== "string" || typeof item.sectionName !== "string" || typeof item.blockName !== "string") continue;
    const entry = {
      id: item.id,
      sectionName: item.sectionName,
      blockName: item.blockName,
      publicFields: copyNames(item.publicFields),
      fields: copyNames(item.fields),
    };
    index.set(`${entry.sectionName}\0${entry.blockName}`, entry);
    byId.set(entry.id, entry);
    sections.add(entry.sectionName);
  }
  return {
    index,
    byId,
    sections,
    ref(entry) {
      let ref = refs.get(entry.id);
      if (!ref) {
        ref = createRef(entry);
        refs.set(entry.id, ref);
      }
      return ref;
    },
  };
}

function buildSnapshots(addresses, devices) {
  const stateById = new Map();
  for (const view of devices ?? []) {
    if (view && typeof view.id === "string") stateById.set(view.id, view.state);
  }
  const snap = new Map();
  for (const item of addresses ?? []) {
    if (!item || typeof item.id !== "string") continue;
    const state = stateById.get(item.id);
    const published = {};
    for (const name of copyNames(item.publicFields)) {
      const value = state && typeof state === "object" && Object.hasOwn(state, name) ? state[name] : null;
      published[name] = freezeTree(cloneRuntimeJson(value));
    }
    snap.set(item.id, Object.freeze(published));
  }
  return snap;
}

function publishedValue(entry, name) {
  const snap = active?.snap?.get(entry.id);
  if (!snap || !Object.hasOwn(snap, name)) fail("unknown-field", `Поле ${name} не опубликовано.`);
  return snap[name];
}

function readField(entry, name) {
  if (typeof name !== "string" || name === "then") return undefined;
  if (!entry.publicFields.includes(name)) {
    if (entry.fields.includes(name)) fail("closed-field", `Поле ${name} закрыто.`);
    fail("unknown-field", `Поле ${name} не опубликовано.`);
  }
  return publishedValue(entry, name);
}

function createRef(entry) {
  const proxy = new Proxy(Object.create(null), {
    get(_target, prop) {
      if (typeof prop !== "string" || prop === "then") return undefined;
      return readField(entry, prop);
    },
    set() {
      deny();
    },
    deleteProperty() {
      deny();
    },
    defineProperty() {
      deny();
    },
  });
  refIds.set(proxy, entry.id);
  return proxy;
}

export function addressId(value) {
  const id = refIds.get(value);
  if (typeof id !== "string" || !active?.book?.byId.has(id)) return null;
  const entry = active.book.byId.get(id);
  if (active.book.ref(entry) !== value) return null;
  return id;
}

function blockProperty(sectionName, blockName) {
  const book = active?.book;
  if (!book || !book.sections.has(sectionName)) fail("unknown-section", `Раздел ${sectionName} не найден.`);
  const entry = book.index.get(`${sectionName}\0${blockName}`);
  if (!entry) fail("unknown-block", `Блок ${blockName} не найден в разделе ${sectionName}.`);
  return book.ref(entry);
}

function currentSectionName() {
  const entry = active?.book?.byId.get(active.currentId);
  return entry?.sectionName ?? "";
}

const sectionProxies = new Map();

function sectionProxy(name) {
  let proxy = sectionProxies.get(name);
  if (!proxy) {
    proxy = new Proxy(Object.create(null), {
      get(_target, prop) {
        if (typeof prop !== "string" || prop === "then") return undefined;
        return blockProperty(name, prop);
      },
      set() {
        deny();
      },
      deleteProperty() {
        deny();
      },
      defineProperty() {
        deny();
      },
    });
    sectionProxies.set(name, proxy);
  }
  return proxy;
}

const selfProxy = new Proxy(Object.create(null), {
  get(_target, prop) {
    if (typeof prop !== "string" || prop === "then") return undefined;
    const sectionName = currentSectionName();
    if (sectionName === "") fail("unknown-section", "Текущий раздел не задан.");
    return blockProperty(sectionName, prop);
  },
  set() {
    deny();
  },
  deleteProperty() {
    deny();
  },
  defineProperty() {
    deny();
  },
});

const addressApi = {
  get self() {
    return selfProxy;
  },
  section(name) {
    if (typeof name !== "string" || !isSectionName(name)) fail("unknown-section", "Раздел не найден.");
    return sectionProxy(name);
  },
};

globalThis.__fLogicAddresses = addressApi;

export function addressPrelude(sectionNames) {
  const lines = ["const self = globalThis.__fLogicAddresses.self;"];
  const seen = new Set();
  for (const name of sectionNames ?? []) {
    if (typeof name !== "string" || !isSectionName(name) || RESERVED.has(name) || seen.has(name)) continue;
    seen.add(name);
    lines.push(`const ${name} = globalThis.__fLogicAddresses.section(${JSON.stringify(name)});`);
  }
  return `${lines.join("\n")}\n`;
}

export function beginAddressTick(request) {
  const token = request?.addressToken ?? 0;
  const key = `${token}:${request?.runId}:${request?.stepId}`;
  let book = books.get(token);
  if (!book) {
    book = makeBook(request?.addresses);
    rememberBook(token, book);
  }
  let snap = snapshots.get(key);
  if (!snap) {
    snap = buildSnapshots(request?.addresses, request?.devices);
    snapshots.set(key, snap);
    if (snapshots.size > 32) {
      for (const old of snapshots.keys()) {
        if (old !== key) snapshots.delete(old);
      }
    }
  }
  active = { book, snap, currentId: null };
}

export function focusAddress(id) {
  if (!active) return;
  active.currentId = id ?? null;
}
