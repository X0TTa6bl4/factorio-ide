import assert from "node:assert/strict";
import test from "node:test";
import {
  DRAFT_FILE_FORMAT,
  DRAFT_NOTICE,
  LEGACY_DRAFT_KEY,
  createDraftSession,
  decodeDraftFile,
  deploymentId,
  draftStorageKey,
  encodeDraftFile,
  migrationStorageKey,
} from "../../../src/draft-store.js";

const pristine = () => ({
  source: "export class Arrival {}",
  everyTick: true,
  inputChanged: false,
  stateText: "{}",
  timeoutMs: "1000",
});

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

function clock() {
  let id = 0;
  const jobs = new Map();
  return {
    jobs,
    schedule(fn, delay) {
      id += 1;
      jobs.set(id, { fn, delay, cancelled: false, ran: false });
      return id;
    },
    cancel(handle) {
      const job = jobs.get(handle);
      if (job) job.cancelled = true;
    },
    run() {
      for (const job of jobs.values()) {
        if (!job.cancelled && !job.ran) {
          job.ran = true;
          job.fn();
        }
      }
    },
    pending() {
      return [...jobs.values()].filter((job) => !job.cancelled && !job.ran).length;
    },
  };
}

function sessionFor(local, session, pathname = "/", slot = "workbench", time = clock(), extra = {}) {
  const notices = [];
  const draft = createDraftSession({
    local,
    session,
    pathname,
    slot,
    pristineScenario: pristine,
    delay: 400,
    schedule: time.schedule,
    cancel: time.cancel,
    onResult(result) {
      notices.push(result);
    },
    ...extra,
  });
  return { draft, time, notices };
}

test("размещение отделяет страницы одного приложения и чужой префикс", () => {
  assert.equal(deploymentId("/"), "/");
  assert.equal(deploymentId("/index.html"), "/");
  assert.equal(deploymentId("/pages/configure/"), "/");
  assert.equal(deploymentId("/pages/configure/index.html"), "/");
  assert.equal(deploymentId("/factorio-ide/"), "/factorio-ide");
  assert.equal(deploymentId("/factorio-ide/index.html"), "/factorio-ide");
  assert.equal(deploymentId("/factorio-ide/pages/event/"), "/factorio-ide");
  assert.equal(deploymentId("/other-app/pages/configure/"), "/other-app");
  assert.notEqual(draftStorageKey("/"), draftStorageKey("/factorio-ide/"));
  assert.equal(draftStorageKey("/pages/configure/"), draftStorageKey("/"));
  assert.equal(draftStorageKey("/factorio-ide/pages/event/", "event-stand"), "f-logic.draft.v1:/factorio-ide:event-stand");
});

test("пустой, ошибочный и точный текст пишутся с задержкой и сбрасываются сразу", () => {
  const local = memoryStorage();
  const { draft, time } = sessionFor(local, memoryStorage(), "/");
  assert.equal(draft.load().status, "empty");
  const broken = "Arithmetic({\n";
  draft.note({ scheme: broken, scenario: pristine() });
  assert.equal(local.getItem(draft.key), null);
  assert.equal(time.pending(), 1);
  const early = draft.flush();
  assert.equal(early.ok, true);
  assert.equal(time.pending(), 0);
  assert.equal(JSON.parse(local.getItem(draft.key)).scheme, broken);
  time.run();
  assert.equal(JSON.parse(local.getItem(draft.key)).scheme, broken);

  draft.note({ scheme: "", scenario: { ...pristine(), source: "ещё", timeoutMs: "2500" } });
  draft.note({ scheme: "", scenario: { ...pristine(), source: "ещё\n", stateText: "{\n" } });
  assert.equal(time.pending(), 1);
  time.run();
  const stored = JSON.parse(local.getItem(draft.key));
  assert.equal(stored.version, 1);
  assert.equal(stored.scheme, "");
  assert.equal(stored.scenario.source, "ещё\n");
  assert.equal(stored.scenario.stateText, "{\n");
  assert.equal(stored.scenario.timeoutMs, "1000");
  assert.equal(Object.hasOwn(stored, "tick"), false);
});

test("отмена таймера после очистки не возвращает старый текст", () => {
  const local = memoryStorage();
  const session = memoryStorage({ [LEGACY_DRAFT_KEY]: "legacy" });
  const { draft, time } = sessionFor(local, session);
  draft.load();
  draft.note({ scheme: "ghost", scenario: pristine() });
  const handle = [...time.jobs.keys()].at(-1);
  const cleared = draft.clear({ scheme: "example", scenario: pristine() });
  assert.equal(cleared.ok, true);
  assert.equal(time.jobs.get(handle).cancelled, true);
  time.jobs.get(handle).fn();
  assert.equal(JSON.parse(local.getItem(draft.key)).scheme, "example");
  assert.equal(session.getItem(LEGACY_DRAFT_KEY), null);
  assert.equal(local.getItem(migrationStorageKey("/")), "1");
  draft.note({ scheme: "ghost", scenario: pristine() });
  draft.clear({ scheme: "example", scenario: pristine() });
  time.run();
  assert.equal(JSON.parse(local.getItem(draft.key)).scheme, "example");
});

test("старая сессия переносится один раз и не затирает новую запись", () => {
  const local = memoryStorage();
  const session = memoryStorage({ [LEGACY_DRAFT_KEY]: "" });
  const first = sessionFor(local, session);
  const loaded = first.draft.load();
  assert.equal(loaded.scheme, "");
  assert.equal(local.getItem(migrationStorageKey("/")), "1");
  assert.equal(session.getItem(LEGACY_DRAFT_KEY), "");
  session.setItem(LEGACY_DRAFT_KEY, "older");
  const again = sessionFor(local, session);
  assert.equal(again.draft.load().scheme, "");
  assert.equal(JSON.parse(local.getItem(again.draft.key)).scheme, "");

  const occupied = memoryStorage({
    [draftStorageKey("/")]: JSON.stringify({
      version: 1,
      revision: 4,
      scheme: "kept",
      scenario: pristine(),
    }),
  });
  const legacy = memoryStorage({ [LEGACY_DRAFT_KEY]: "older" });
  const existing = sessionFor(occupied, legacy);
  assert.equal(existing.draft.load().scheme, "kept");
  assert.equal(JSON.parse(occupied.getItem(draftStorageKey("/"))).scheme, "kept");
  assert.equal(legacy.getItem(LEGACY_DRAFT_KEY), "older");
});

test("сбой записи не помечает перенос и оставляет текст", () => {
  const local = memoryStorage();
  const original = local.setItem;
  local.setItem = (key, value) => {
    if (key === draftStorageKey("/")) throw new DOMException("quota", "QuotaExceededError");
    original.call(local, key, value);
  };
  const session = memoryStorage({ [LEGACY_DRAFT_KEY]: "legacy-text" });
  const { draft } = sessionFor(local, session);
  const loaded = draft.load();
  assert.equal(loaded.status, "quota");
  assert.equal(loaded.scheme, "legacy-text");
  assert.equal(local.getItem(draft.key), null);
  assert.equal(local.getItem(migrationStorageKey("/")), null);
  assert.equal(session.getItem(LEGACY_DRAFT_KEY), "legacy-text");
});

test("повреждение, неизвестная версия, quota и отказ не затирают запись", () => {
  const corrupt = memoryStorage({ [draftStorageKey("/")]: "{" });
  const broken = sessionFor(corrupt, memoryStorage());
  const loaded = broken.draft.load();
  assert.equal(loaded.status, "corrupt");
  assert.equal(loaded.scheme, null);
  assert.equal(loaded.notice, DRAFT_NOTICE.corrupt);
  broken.draft.note({ scheme: "typed", scenario: pristine() });
  const refused = broken.draft.flush();
  assert.equal(refused.ok, false);
  assert.equal(refused.code, "corrupt");
  assert.equal(corrupt.getItem(draftStorageKey("/")), "{");

  const unknownBody = JSON.stringify({ version: 9, revision: 1, scheme: "secret", scenario: pristine() });
  const unknown = memoryStorage({ [draftStorageKey("/")]: unknownBody });
  const future = sessionFor(unknown, memoryStorage());
  assert.equal(future.draft.load().status, "unknown-version");
  future.draft.note({ scheme: "typed", scenario: pristine() });
  assert.equal(future.draft.flush().code, "unknown-version");
  assert.equal(unknown.getItem(draftStorageKey("/")), unknownBody);

  const denied = {
    getItem() {
      throw new DOMException("denied", "SecurityError");
    },
    setItem() {
      throw new Error("нельзя");
    },
    removeItem() {},
  };
  const blocked = sessionFor(denied, memoryStorage({ [LEGACY_DRAFT_KEY]: "memory" }));
  const access = blocked.draft.load();
  assert.equal(access.status, "unavailable");
  assert.equal(access.scheme, "memory");
  assert.match(access.notice, /не записан/);

  const full = memoryStorage();
  full.setItem = () => {
    throw new DOMException("quota", "QuotaExceededError");
  };
  const { draft, notices } = sessionFor(full, memoryStorage());
  draft.load();
  draft.note({ scheme: "keep", scenario: pristine() });
  const failed = draft.flush();
  assert.equal(failed.code, "quota");
  assert.equal(notices.length, 0);
  assert.equal(full.getItem(draft.key), null);
});

test("явная очистка заменяет повреждённую запись и не трогает чужой ключ", () => {
  const local = memoryStorage({
    [draftStorageKey("/")]: "{",
    "f-logic.projects.v1": "{\"named\":1}",
    [draftStorageKey("/", "event-stand")]: JSON.stringify({
      version: 1,
      revision: 2,
      scenario: { ...pristine(), source: "stand" },
    }),
  });
  const { draft } = sessionFor(local, memoryStorage({ [LEGACY_DRAFT_KEY]: "legacy" }));
  draft.load();
  const cleared = draft.clear({ scheme: "example", scenario: pristine() });
  assert.equal(cleared.ok, true);
  assert.equal(JSON.parse(local.getItem(draft.key)).scheme, "example");
  assert.equal(local.getItem("f-logic.projects.v1"), "{\"named\":1}");
  assert.equal(JSON.parse(local.getItem(draftStorageKey("/", "event-stand"))).scenario.source, "stand");
  assert.equal(local.getItem(LEGACY_DRAFT_KEY) ?? null, null);
});

test("две записи одного ключа не затирают друг друга молча", () => {
  const local = memoryStorage();
  const first = sessionFor(local, memoryStorage());
  const second = sessionFor(local, memoryStorage());
  first.draft.load();
  second.draft.load();
  first.draft.note({ scheme: "from-a", scenario: pristine() });
  assert.equal(first.draft.flush().ok, true);
  second.draft.note({ scheme: "from-b", scenario: pristine() });
  const conflict = second.draft.flush();
  assert.equal(conflict.code, "conflict");
  assert.equal(JSON.parse(local.getItem(first.draft.key)).scheme, "from-a");
  const observed = second.draft.observe(local.getItem(first.draft.key), {
    scheme: "from-b",
    scenario: pristine(),
  });
  assert.equal(observed.kind, "conflict");
  second.time.run();
  assert.equal(JSON.parse(local.getItem(first.draft.key)).scheme, "from-a");
  assert.equal(second.draft.writeNow({ scheme: "from-b", scenario: pristine() }).ok, true);
  assert.equal(JSON.parse(local.getItem(first.draft.key)).scheme, "from-b");
  const adopted = first.draft.observe(local.getItem(first.draft.key), { scheme: "from-a", scenario: pristine() });
  assert.equal(adopted.kind, "conflict");
  first.draft.adopt(adopted.snapshot, adopted.revision);
  assert.equal(first.draft.savedSnapshot().scheme, "from-b");
  assert.equal(JSON.parse(local.getItem(first.draft.key)).revision, adopted.revision);
});

test("файл копии отличается от схемы и не применяет чужой или битый текст", () => {
  const snapshot = {
    scheme: "wire red_1 {}",
    scenario: { ...pristine(), source: "export class Arrival {\n  main() { globalThis.__ran = true; }\n}\n", timeoutMs: "2500" },
  };
  const file = encodeDraftFile({ ...snapshot, tick: 4, status: "ready" });
  const decoded = decodeDraftFile(file);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.snapshot.scheme, snapshot.scheme);
  assert.equal(decoded.snapshot.scenario.source, snapshot.scenario.source);
  assert.equal(decoded.snapshot.scenario.timeoutMs, "2500");
  assert.equal(decoded.snapshot.tick, undefined);
  assert.equal(JSON.parse(file).format, DRAFT_FILE_FORMAT);
  assert.notEqual(JSON.parse(file).format, "f-logic-project");

  const project = JSON.stringify({ format: "f-logic-project", version: 1, name: "Схема", devices: [] });
  assert.equal(decodeDraftFile(project).code, "foreign-format");
  assert.equal(decodeDraftFile("{").code, "invalid");
  assert.equal(decodeDraftFile(JSON.stringify({ format: DRAFT_FILE_FORMAT, version: 2, scheme: "x", scenario: pristine() })).code, "unsupported-version");
  const invalid = decodeDraftFile(JSON.stringify({ format: DRAFT_FILE_FORMAT, version: 1, scheme: "x" }));
  assert.equal(invalid.ok, false);
  assert.equal(invalid.snapshot, undefined);
});

test("стенд хранится отдельно и не подменяет сценарий редактора", () => {
  const local = memoryStorage();
  const workbench = sessionFor(local, memoryStorage());
  const stand = sessionFor(local, memoryStorage(), "/pages/event/", "event-stand");
  workbench.draft.load();
  workbench.draft.writeNow({ scheme: "scheme", scenario: { ...pristine(), source: "workbench" } });
  stand.draft.load();
  stand.draft.writeNow({ scenario: { ...pristine(), source: "stand-only" } });
  assert.equal(JSON.parse(local.getItem(workbench.draft.key)).scenario.source, "workbench");
  assert.equal(JSON.parse(local.getItem(stand.draft.key)).scenario.source, "stand-only");
  assert.equal(Object.hasOwn(JSON.parse(local.getItem(stand.draft.key)), "scheme"), false);
  const other = sessionFor(local, memoryStorage(), "/other-app/");
  other.draft.load();
  other.draft.writeNow({ scheme: "other", scenario: pristine() });
  assert.equal(JSON.parse(local.getItem(workbench.draft.key)).scheme, "scheme");
  assert.equal(JSON.parse(local.getItem(other.draft.key)).scheme, "other");
});

test("отказ local и session не смешивает перенос и запись", () => {
  const localError = Object.assign(new Error("blocked"), { name: "SecurityError" });
  const session = memoryStorage({ [LEGACY_DRAFT_KEY]: "from-session" });
  const blocked = sessionFor(null, session, "/", "workbench", clock(), { localError });
  const loaded = blocked.draft.load();
  assert.equal(loaded.status, "unavailable");
  assert.equal(loaded.scheme, "from-session");
  assert.equal(loaded.notice, DRAFT_NOTICE.unavailable);
  assert.notEqual(loaded.notice, DRAFT_NOTICE.quota);
  assert.notEqual(loaded.notice, DRAFT_NOTICE.session);
  blocked.draft.note({ scheme: "typed", scenario: pristine() });
  assert.equal(blocked.draft.flush().code, "unavailable");
  assert.equal(session.getItem(LEGACY_DRAFT_KEY), "from-session");
  assert.equal(blocked.draft.load().scheme, "from-session");

  const local = memoryStorage();
  const sessionError = Object.assign(new Error("blocked"), { name: "SecurityError" });
  const sessionOnly = sessionFor(local, null, "/", "workbench", clock(), { sessionError });
  const empty = sessionOnly.draft.load();
  assert.equal(empty.status, "empty");
  assert.equal(empty.notice, DRAFT_NOTICE.session);
  assert.equal(local.getItem(migrationStorageKey("/")), null);
  assert.equal(local.getItem(draftStorageKey("/")), null);
  sessionOnly.draft.note({ scheme: "kept-local", scenario: pristine() });
  assert.equal(sessionOnly.draft.flush().ok, true);
  assert.match(local.getItem(draftStorageKey("/")), /kept-local/);
  assert.equal(local.getItem(migrationStorageKey("/")), null);

  const throwingSession = {
    getItem() {
      throw new DOMException("denied", "SecurityError");
    },
    setItem() {},
    removeItem() {
      throw new Error("нельзя стереть");
    },
  };
  const readable = memoryStorage();
  const method = sessionFor(readable, throwingSession);
  assert.equal(method.draft.load().notice, DRAFT_NOTICE.session);
  assert.equal(readable.getItem(migrationStorageKey("/")), null);
  method.draft.note({ scheme: "after-get", scenario: pristine() });
  assert.equal(method.draft.flush().code, "ok");

  const occupied = memoryStorage({
    [draftStorageKey("/")]: JSON.stringify({
      version: 1,
      revision: 2,
      scheme: "local-scheme",
      scenario: pristine(),
    }),
  });
  const kept = sessionFor(occupied, null, "/", "workbench", clock(), { sessionError });
  const ready = kept.draft.load();
  assert.equal(ready.status, "ok");
  assert.equal(ready.scheme, "local-scheme");
  assert.equal(ready.notice, "");
  assert.equal(occupied.getItem(migrationStorageKey("/")), "1");
});
