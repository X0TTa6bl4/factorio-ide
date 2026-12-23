/** Автосохранение черновика редактора. Не хранит Worker, тик и историю прогона. Именованные схемы не читает и не удаляет. */

import { stabilizeNetworkRecords } from "./section-compile.js";
import { explainSectionNames, findTreeNode, normalizeDraftSnapshot } from "./project-sections.js";

export const DRAFT_DELAY_MS = 400;
export const DRAFT_FILE_FORMAT = "f-logic-draft";
export const DRAFT_FILE_VERSION = 1;
export const DRAFT_SNAPSHOT_NOT_READY = "Актуальный снимок ещё не готов";
export const LEGACY_DRAFT_KEY = "f-logic.editor-draft.v1";

export const DRAFT_NOTICE = Object.freeze({
  quota: "Локальное хранилище переполнено. Текст остаётся на экране и не записан.",
  unavailable: "Локальное хранилище недоступно. Текст остаётся на экране и не записан.",
  session: "Прежний черновик сессии недоступен. Локальная запись не изменена.",
  corrupt: "Запись черновика повреждена. Текст на экране не заменён, запись не изменена.",
  "unknown-version": "Запись черновика неизвестной версии. Текст на экране не заменён, запись не изменена.",
  conflict: "Черновик изменён в другой вкладке. Текущий ввод не заменён.",
  "foreign-format": "Это не резервная копия черновика. Текущий текст не изменён.",
  "unsupported-version": "Версия резервной копии не поддерживается. Текущий текст не изменён.",
  invalid: "Файл резервной копии повреждён. Текущий текст не изменён.",
});

const BLOCKED = new Set(["corrupt", "unknown-version"]);

export function deploymentId(pathname) {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const nested = path.match(/^(.*?)\/(?:pages|ui|dev)(?:\/|$)/);
  if (nested) return nested[1] === "" ? "/" : nested[1];
  const trimmed = path.replace(/\/index\.html$/, "").replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function draftStorageKey(pathname, slot = "workbench") {
  return `f-logic.draft.v1:${deploymentId(pathname)}:${slot}`;
}

export function draftRecoveryStorageKey(pathname, slot = "workbench") {
  return `${draftStorageKey(pathname, slot)}:recovery`;
}

export function migrationStorageKey(pathname) {
  return `f-logic.draft.v1:${deploymentId(pathname)}:migrated`;
}

export function sameSnapshot(left, right, slot = "workbench") {
  if (!left || !right) return false;
  if (slot === "workbench") {
    const a = packWorkbenchDraft(left);
    const b = packWorkbenchDraft(right);
    if (!a || !b) return false;
    return a.active === b.active && JSON.stringify(a.tree) === JSON.stringify(b.tree);
  }
  const a = left.scenario;
  const b = right.scenario;
  if (!a || !b) return false;
  return a.source === b.source
    && a.everyTick === b.everyTick
    && a.inputChanged === b.inputChanged
    && a.stateText === b.stateText
    && a.timeoutMs === b.timeoutMs
    && sameBook(left.book, right.book);
}

export function encodeDraftFile(snapshot) {
  const packed = packWorkbench(snapshot);
  const body = {
    format: DRAFT_FILE_FORMAT,
    version: DRAFT_FILE_VERSION,
    scheme: packed ? packed.scheme : snapshot?.scheme,
    scenario: packed ? packed.scenario : scenarioOf(snapshot?.scenario),
  };
  if (packed) {
    body.active = packed.active;
    body.tree = packed.tree;
  }
  const book = packed ? packed.book : bookOf(snapshot?.book);
  if (book) body.book = book;
  return JSON.stringify(body, null, 2);
}

export function decodeDraftFile(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, code: "invalid" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, code: "invalid" };
  }
  if (parsed.format !== DRAFT_FILE_FORMAT) {
    return { ok: false, code: parsed.format ? "foreign-format" : "invalid" };
  }
  if (parsed.version !== DRAFT_FILE_VERSION) {
    return { ok: false, code: "unsupported-version" };
  }
  if (typeof parsed.scheme !== "string" && parsed.tree === undefined) return { ok: false, code: "invalid" };
  if (Array.isArray(parsed.tree)) {
    const issue = explainSectionNames(parsed.tree);
    if (issue) return { ok: false, code: issue.code, message: issue.message };
  }
  const snapshot = packWorkbench({
    scheme: parsed.scheme,
    scenario: parsed.scenario,
    book: parsed.book,
    active: parsed.active,
    tree: parsed.tree,
  });
  if (!snapshot) return { ok: false, code: "invalid" };
  return { ok: true, snapshot };
}

function canonTree(nodes) {
  if (!Array.isArray(nodes)) return null;
  const next = [];
  for (const node of nodes) {
    if (node.type === "folder") {
      const children = canonTree(node.children);
      if (!children) return null;
      next.push({ id: node.id, type: node.type, name: node.name, children });
      continue;
    }
    const scenario = scenarioOf(node.scenario);
    if (!scenario || typeof node.scheme !== "string") return null;
    const section = { id: node.id, type: node.type, name: node.name, scheme: node.scheme, scenario };
    if (Array.isArray(node.networks) && node.networks.length > 0) {
      section.networks = node.networks.map((item) => ({
        name: item.name,
        color: item.color,
        ...(Object.hasOwn(item, "ownerSectionId") ? { ownerSectionId: item.ownerSectionId } : {}),
      }));
    }
    if (Object.hasOwn(node, "book")) {
      const book = bookOf(node.book);
      if (book === null) return null;
      if (book) section.book = book;
    }
    next.push(section);
  }
  return next;
}

/** Упаковка черновика без пересчёта владельцев (Worker pack-draft, подтверждённое дерево). */
export function packWorkbenchDraft(snapshot) {
  const normalized = normalizeDraftSnapshot(snapshot);
  if (!normalized) return null;
  const tree = canonTree(normalized.tree);
  if (!tree) return null;
  const section = findTreeNode(tree, normalized.active);
  const scenario = scenarioOf(section?.scenario);
  if (!section || !scenario) return null;
  const packed = { scheme: section.scheme, scenario, active: normalized.active, tree };
  if (section.book) packed.book = section.book;
  return packed;
}

export function packWorkbench(snapshot) {
  const normalized = stabilizeNetworkRecords(normalizeDraftSnapshot(snapshot));
  if (!normalized) return null;
  const tree = canonTree(normalized.tree);
  if (!tree) return null;
  const section = findTreeNode(tree, normalized.active);
  const scenario = scenarioOf(section?.scenario);
  if (!section || !scenario) return null;
  const packed = { scheme: section.scheme, scenario, active: normalized.active, tree };
  if (section.book) packed.book = section.book;
  return packed;
}

function sameBook(left, right) {
  const a = bookOf(left);
  const b = bookOf(right);
  if (a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function bookOf(value) {
  if (value === undefined || value === null) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (typeof value.migrated !== "boolean") return null;
  if (value.selected !== null && typeof value.selected !== "string") return null;
  if (value.pending !== null && !scenarioOf(value.pending)) return null;
  if (value.legacy !== null && !scenarioOf(value.legacy)) return null;
  if (!Array.isArray(value.blocks) || !Array.isArray(value.seenNetworks)) return null;
  if (!Number.isInteger(value.nextBinding) || value.nextBinding < 1) return null;
  if (value.choice !== null && (!value.choice || typeof value.choice !== "object" || Array.isArray(value.choice))) return null;
  if (value.blocks.some((block) => !block || typeof block !== "object" || typeof block.id !== "string" || typeof block.source !== "string")) {
    return null;
  }
  if (value.seenNetworks.some((network) => !network || typeof network.id !== "string" || typeof network.name !== "string")) {
    return null;
  }
  return {
    migrated: value.migrated,
    selected: value.selected,
    pending: value.pending ? scenarioOf(value.pending) : null,
    legacy: value.legacy ? scenarioOf(value.legacy) : null,
    blocks: value.blocks.map((block) => ({
      id: block.id,
      name: block.name ?? null,
      source: block.source,
      stateEdit: typeof block.stateEdit === "string" ? block.stateEdit : null,
      bindings: Array.isArray(block.bindings) ? block.bindings.map((binding) => ({
        id: binding.id,
        direction: binding.direction,
        port: binding.port,
        networkId: binding.networkId,
        network: binding.network,
        color: binding.color,
      })) : [],
    })),
    nextBinding: value.nextBinding,
    seenNetworks: value.seenNetworks.map((network) => ({
      id: network.id,
      name: network.name,
      color: network.color,
    })),
    choice: value.choice ? JSON.parse(JSON.stringify(value.choice)) : null,
  };
}

function scenarioOf(value) {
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

function storageCode(error) {
  const name = String(error?.name ?? "");
  if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || error?.code === 22 || error?.code === 1014) {
    return "quota";
  }
  return "unavailable";
}

function classify(raw, slot) {
  if (raw === null) return { status: "empty" };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "corrupt" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { status: "corrupt" };
  if (typeof parsed.version !== "number") return { status: "corrupt" };
  if (parsed.version !== 1) return { status: "unknown-version" };
  if (!Number.isInteger(parsed.revision) || parsed.revision < 1) return { status: "corrupt" };
  if (slot === "workbench") {
    const packed = packWorkbenchDraft({
      scheme: parsed.scheme,
      scenario: parsed.scenario,
      book: parsed.book,
      active: parsed.active,
      tree: parsed.tree,
    });
    if (!packed) return { status: "corrupt" };
    return { status: "ok", revision: parsed.revision, snapshot: packed };
  }
  const scenario = scenarioOf(parsed.scenario);
  if (!scenario) return { status: "corrupt" };
  if (Object.hasOwn(parsed, "book") && bookOf(parsed.book) === null) return { status: "corrupt" };
  const book = bookOf(parsed.book);
  const snapshot = { scenario };
  if (book) snapshot.book = book;
  return { status: "ok", revision: parsed.revision, snapshot };
}

function payloadOf(slot, snapshot, revision) {
  const body = {
    version: 1,
    revision,
    scenario: scenarioOf(snapshot.scenario),
  };
  const book = bookOf(snapshot.book);
  if (book) body.book = book;
  if (slot === "workbench") {
    body.scheme = snapshot.scheme;
    if (typeof snapshot.active === "string") body.active = snapshot.active;
    if (Array.isArray(snapshot.tree)) body.tree = snapshot.tree;
  }
  return JSON.stringify(body);
}

export function createDraftSession(options) {
  const slot = options.slot === "event-stand" ? "event-stand" : "workbench";
  const local = options.local;
  const session = options.session;
  const localError = options.localError ?? null;
  const sessionError = options.sessionError ?? null;
  const pathname = options.pathname;
  const key = draftStorageKey(pathname, slot);
  const migratedKey = migrationStorageKey(pathname);
  const delay = options.delay ?? DRAFT_DELAY_MS;
  const schedule = options.schedule;
  const cancel = options.cancel;
  const onResult = options.onResult ?? (() => {});
  const packager = typeof options.packager === "function" ? options.packager : null;
  const pristine = options.pristineScenario ?? (() => null);
  const recoveryKey = `${key}:recovery`;
  let expected = null;
  let saved = null;
  let pending = null;
  let timer = 0;
  let held = false;
  let opened = false;

  function readRaw(storage, itemKey) {
    if (!storage) return { ok: false, code: "unavailable" };
    try {
      return { ok: true, value: storage.getItem(itemKey) };
    } catch (error) {
      return { ok: false, code: storageCode(error) };
    }
  }

  function readLocal(itemKey) {
    if (localError) return { ok: false, code: storageCode(localError) };
    return readRaw(local, itemKey);
  }

  function writeRaw(itemKey, value) {
    if (localError) return { ok: false, code: storageCode(localError) };
    if (!local) return { ok: false, code: "unavailable" };
    try {
      local.setItem(itemKey, value);
      return { ok: true };
    } catch (error) {
      return { ok: false, code: storageCode(error) };
    }
  }

  function legacyText() {
    if (slot !== "workbench") return { ok: true, value: null };
    if (sessionError) return { ok: false, code: storageCode(sessionError) };
    if (!session) return { ok: true, value: null };
    return readRaw(session, LEGACY_DRAFT_KEY);
  }

  function markMigrated() {
    if (slot !== "workbench") return { ok: true };
    return writeRaw(migratedKey, "1");
  }

  function isMigrated() {
    if (slot !== "workbench") return true;
    const marker = readLocal(migratedKey);
    if (!marker.ok) return false;
    return marker.value === "1";
  }

  function remember(snapshot, revision) {
    expected = revision;
    saved = snapshot;
    pending = null;
    held = false;
  }

  function expose(snapshot, notice = "") {
    return {
      status: "ok",
      scheme: slot === "workbench" ? snapshot.scheme : null,
      scenario: snapshot.scenario,
      book: snapshot.book,
      active: snapshot.active ?? null,
      tree: snapshot.tree ?? null,
      notice,
    };
  }

  function write(snapshot, { force = false, replaceBlocked = false, prepacked = false } = {}) {
    let normalized;
    if (slot === "workbench") {
      normalized = prepacked ? snapshot : packWorkbench(snapshot);
      if (!normalized) return { ok: false, code: "invalid" };
    } else {
      const scenario = scenarioOf(snapshot?.scenario);
      if (!scenario) return { ok: false, code: "invalid" };
      if (snapshot?.book !== undefined && snapshot?.book !== null && bookOf(snapshot.book) === null) {
        return { ok: false, code: "invalid" };
      }
      normalized = { scenario };
      const book = bookOf(snapshot?.book);
      if (book) normalized.book = book;
    }
    const currentRaw = readLocal(key);
    if (!currentRaw.ok) return { ok: false, code: currentRaw.code };
    const current = classify(currentRaw.value, slot);
    if (BLOCKED.has(current.status) && !replaceBlocked) {
      return { ok: false, code: current.status };
    }
    if (current.status === "ok" && !force && current.revision !== expected) {
      return { ok: false, code: "conflict", snapshot: current.snapshot, revision: current.revision };
    }
    const revision = current.status === "ok" ? current.revision + 1 : 1;
    const stored = writeRaw(key, payloadOf(slot, normalized, revision));
    if (!stored.ok) return stored;
    remember(normalized, revision);
    return { ok: true, code: "ok", revision, snapshot: normalized };
  }

  function cancelTimer() {
    if (timer) cancel(timer);
    timer = 0;
  }

  let packagingSerial = 0;
  /** @type {{ serial: number, promise: Promise<unknown> } | null} */
  let packFlight = null;

  function startPackaging(snapshot) {
    if (!packager) return;
    const serial = ++packagingSerial;
    packFlight = {
      serial,
      promise: packager(snapshot),
    };
  }

  async function runPackagedFlush() {
    const next = pending;
    if (next === null) {
      packFlight = null;
      return { ok: true, code: "idle" };
    }
    if (saved && sameSnapshot(next, saved, slot)) {
      pending = null;
      packFlight = null;
      return { ok: true, code: "idle" };
    }
    if (!packager) {
      if (held) return { ok: false, code: "conflict" };
      return write(next);
    }
    try {
      let outcome;
      const flight = packFlight;
      if (flight && flight.serial === packagingSerial) {
        outcome = await flight.promise;
      } else {
        const serial = ++packagingSerial;
        outcome = await packager(next);
        if (serial !== packagingSerial) return { ok: false, code: "stale" };
      }
      if (flight && flight.serial !== packagingSerial) return { ok: false, code: "stale" };
      pending = null;
      packFlight = null;
      if (held) return { ok: false, code: "conflict" };
      if (!outcome?.ok) return outcome;
      const packed = outcome.snapshot;
      const written = write(packed, { prepacked: true, force: outcome.force, replaceBlocked: outcome.replaceBlocked });
      if (written.ok) {
        try {
          local?.removeItem?.(recoveryKey);
        } catch {
          /* recovery уже неактуален или недоступен */
        }
      }
      return written;
    } catch {
      return { ok: false, code: "unavailable" };
    }
  }

  function writeRecovery(record) {
    if (!record || typeof record !== "object") return { ok: false, code: "invalid" };
    cancelTimer();
    const body = JSON.stringify(record);
    return writeRaw(recoveryKey, body);
  }

  function readRecovery() {
    return readLocal(recoveryKey);
  }

  function clearRecovery() {
    if (!local) return { ok: true };
    try {
      local.removeItem(recoveryKey);
      return { ok: true };
    } catch (error) {
      return { ok: false, code: storageCode(error) };
    }
  }

  function readState() {
    const currentRaw = readLocal(key);
    if (!currentRaw.ok) {
      const legacy = legacyText();
      return {
        status: currentRaw.code,
        scheme: legacy.ok ? legacy.value : null,
        scenario: legacy.ok && legacy.value !== null ? pristine() : null,
        notice: DRAFT_NOTICE[currentRaw.code],
      };
    }
    const current = classify(currentRaw.value, slot);
    if (current.status === "ok") {
      remember(current.snapshot, current.revision);
      if (!isMigrated()) markMigrated();
      opened = true;
      return expose(current.snapshot);
    }
    if (BLOCKED.has(current.status)) {
      if (!isMigrated()) markMigrated();
      opened = true;
      expected = null;
      saved = null;
      return {
        status: current.status,
        scheme: null,
        scenario: null,
        notice: DRAFT_NOTICE[current.status],
      };
    }
    if (slot !== "workbench" || isMigrated()) {
      opened = true;
      return { status: "empty", scheme: null, scenario: null, notice: "" };
    }
    const legacy = legacyText();
    if (!legacy.ok) {
      opened = true;
      return { status: "empty", scheme: null, scenario: null, notice: DRAFT_NOTICE.session };
    }
    if (legacy.value === null) {
      opened = true;
      return { status: "empty", scheme: null, scenario: null, notice: "" };
    }
    const scenario = pristine();
    const migrated = write({ scheme: legacy.value, scenario }, { force: true, replaceBlocked: true });
    if (!migrated.ok) {
      return {
        status: migrated.code,
        scheme: legacy.value,
        scenario,
        notice: DRAFT_NOTICE[migrated.code] ?? DRAFT_NOTICE.unavailable,
      };
    }
    markMigrated();
    opened = true;
    return expose(migrated.snapshot);
  }

  return {
    key,
    load() {
      if (opened && saved) return expose(saved);
      return readState();
    },
    note(snapshot) {
      pending = snapshot;
      cancelTimer();
      if (typeof globalThis !== "undefined") {
        const trace = globalThis.__flDraftPackTrace ?? (globalThis.__flDraftPackTrace = []);
        trace.push({ at: Date.now(), phase: "note", held, hasPackager: Boolean(packager) });
      }
      startPackaging(snapshot);
      timer = schedule(() => {
        timer = 0;
        if (packager) {
          void runPackagedFlush().then((result) => onResult(result));
          return;
        }
        onResult(this.flush());
      }, delay);
    },
    flush() {
      cancelTimer();
      if (pending === null) return { ok: true, code: "idle" };
      if (saved && sameSnapshot(pending, saved, slot)) {
        pending = null;
        packFlight = null;
        return { ok: true, code: "idle" };
      }
      if (held) return { ok: false, code: "conflict" };
      if (packager) {
        if (!packFlight) startPackaging(pending);
        void runPackagedFlush().then((result) => onResult(result));
        return { ok: false, code: "packaging" };
      }
      const result = write(pending);
      if (!result.ok) {
        if (result.code === "conflict") held = true;
        return result;
      }
      return result;
    },
    async flushAsync() {
      cancelTimer();
      if (pending === null) return { ok: true, code: "idle" };
      if (saved && sameSnapshot(pending, saved, slot)) {
        pending = null;
        packFlight = null;
        return { ok: true, code: "idle" };
      }
      if (held) return { ok: false, code: "conflict" };
      if (packager && !packFlight) startPackaging(pending);
      const result = packager ? await runPackagedFlush() : write(pending);
      if (!result.ok && result.code === "conflict") held = true;
      return result;
    },
    writeRecovery(record) {
      return writeRecovery(record);
    },
    readRecoveryRaw() {
      const raw = readRecovery();
      return raw.ok ? raw.value : null;
    },
    clearRecovery() {
      return clearRecovery();
    },
    recoveryKey,
    clear(snapshot) {
      cancelTimer();
      pending = null;
      held = false;
      const result = write(snapshot, { force: true, replaceBlocked: true });
      if (!result.ok) return result;
      if (slot === "workbench" && session) {
        try {
          session.removeItem(LEGACY_DRAFT_KEY);
        } catch {
          /* новая запись уже лежит; старая сессия не должна затирать её при следующем чтении */
        }
      }
      markMigrated();
      opened = true;
      return result;
    },
    writeNow(snapshot, { prepacked = false } = {}) {
      cancelTimer();
      pending = null;
      held = false;
      const result = write(snapshot, { force: true, replaceBlocked: true, prepacked });
      opened = true;
      return result;
    },
    adopt(snapshot, revision) {
      cancelTimer();
      let normalized;
      if (slot === "workbench") {
        normalized = packWorkbench(snapshot);
        if (!normalized) return { ok: false, code: "invalid" };
      } else {
        const scenario = scenarioOf(snapshot?.scenario);
        if (!scenario) return { ok: false, code: "invalid" };
        if (snapshot?.book !== undefined && snapshot?.book !== null && bookOf(snapshot.book) === null) {
          return { ok: false, code: "invalid" };
        }
        normalized = { scenario };
        const book = bookOf(snapshot?.book);
        if (book) normalized.book = book;
      }
      remember(normalized, revision);
      opened = true;
      return { ok: true, snapshot: normalized };
    },
    observe(raw, memory) {
      const current = classify(raw, slot);
      if (BLOCKED.has(current.status)) {
        held = true;
        cancelTimer();
        return { kind: current.status, notice: DRAFT_NOTICE[current.status] };
      }
      if (current.status === "empty") {
        held = true;
        cancelTimer();
        return { kind: "conflict", snapshot: null, revision: null };
      }
      if (memory && sameSnapshot(memory, current.snapshot, slot)) {
        expected = current.revision;
        saved = current.snapshot;
        if (pending && sameSnapshot(pending, current.snapshot, slot)) pending = null;
        return { kind: "same", snapshot: current.snapshot, revision: current.revision };
      }
      held = true;
      cancelTimer();
      return { kind: "conflict", snapshot: current.snapshot, revision: current.revision };
    },
    savedSnapshot() {
      return saved;
    },
    savedRevision() {
      return expected;
    },
    isHeld() {
      return held;
    },
    same(left, right) {
      return sameSnapshot(left, right, slot);
    },
  };
}
