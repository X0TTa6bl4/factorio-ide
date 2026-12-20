import assert from "node:assert/strict";
import test from "node:test";
import { CONFIGURATION_EXAMPLE } from "../../../src/config-editor.js";
import { packWorkbench } from "../../../src/draft-store.js";
import {
  DEFAULT_PROJECT_NAME,
  PROJECT_IDENTITY_NOTICE,
  WORKBENCH_PROJECT_FORMAT,
  createProjectIdentitySession,
  decodeWorkbenchProject,
  encodeWorkbenchProject,
  forkProjectIdentity,
  identityFromDraft,
  projectFileBaseName,
  projectIdentityStorageKey,
  suggestProjectFileName,
} from "../../../src/project-identity.js";

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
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

function scenario() {
  return {
    source: "",
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function minimalSnapshot(name = "Main") {
  return packWorkbench({
    scheme: CONFIGURATION_EXAMPLE,
    scenario: scenario(),
    active: "s1",
    tree: [{
      id: "s1",
      type: "section",
      name,
      scheme: CONFIGURATION_EXAMPLE,
      scenario: scenario(),
    }],
  });
}

test("два проекта с одинаковым именем независимы", () => {
  const local = memoryStorage();
  const key = projectIdentityStorageKey("/");
  const snap = minimalSnapshot("Loop");
  const a = identityFromDraft(snap, { name: "Петля" });
  const b = identityFromDraft(snap, { name: "Петля" });
  assert.notEqual(a.projectId, b.projectId);
  assert.equal(a.name, b.name);

  const sessionA = createProjectIdentitySession({ local, pathname: "/" });
  sessionA.replace(a);
  local.setItem(`${key}:other`, JSON.stringify(b));
  const storedB = JSON.parse(local.getItem(`${key}:other`));
  sessionA.update({ name: "Другая метка" });
  const storedA = JSON.parse(local.getItem(key));
  assert.equal(storedB.name, "Петля");
  assert.equal(storedB.projectId, b.projectId);
  assert.equal(storedA.name, "Другая метка");
  assert.equal(storedA.projectId, a.projectId);
});

test("миграция из пустой записи и повреждённая не затирается", () => {
  const local = memoryStorage();
  const key = projectIdentityStorageKey("/pages/configure/");
  local.setItem(key, "{not-json");
  const session = createProjectIdentitySession({ local, pathname: "/pages/configure/" });
  assert.equal(session.load().status, "corrupt");
  assert.match(session.load().notice, /повреждена/);

  const broken = local.getItem(key);
  const snap = minimalSnapshot();
  const ensured = session.ensureFromDraft(snap);
  assert.equal(ensured.ok, false);
  assert.equal(ensured.code, "corrupt");
  assert.equal(local.getItem(key), broken);

  local.setItem(key, JSON.stringify({ version: 99, projectId: "00000000-0000-4000-8000-000000000001", name: "X" }));
  assert.equal(session.load().status, "unknown-version");
  assert.equal(session.ensureFromDraft(snap).ok, false);

  local.removeItem(key);
  const fresh = session.ensureFromDraft(snap);
  assert.equal(fresh.ok, true);
  assert.equal(fresh.created, true);
  assert.equal(session.load().status, "ok");
  assert.equal(session.load().identity.name, "Main");
});

test("сериализация workbench и чтение черновика f-logic-draft", () => {
  const snap = minimalSnapshot("North");
  const identity = identityFromDraft(snap, { name: "Север" });
  identity.syncEnabled = true;
  identity.driveFileId = "drive-file-1";
  const text = encodeWorkbenchProject(identity, snap);
  const parsed = JSON.parse(text);
  assert.equal(parsed.format, WORKBENCH_PROJECT_FORMAT);
  assert.equal(parsed.identity.projectId, identity.projectId);
  assert.equal(parsed.identity.driveFileId, "drive-file-1");

  const loaded = decodeWorkbenchProject(text);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.identity.projectId, identity.projectId);
  assert.equal(loaded.identity.name, "Север");
  assert.equal(loaded.snapshot.active, "s1");

  const draftOnly = JSON.stringify({
    format: "f-logic-draft",
    version: 1,
    scheme: snap.scheme,
    scenario: snap.scenario,
    active: snap.active,
    tree: snap.tree,
  });
  const fromDraft = decodeWorkbenchProject(draftOnly);
  assert.equal(fromDraft.ok, true);
  assert.equal(fromDraft.legacy, "draft");
  assert.equal(fromDraft.identity.name, "North");
  assert.notEqual(fromDraft.identity.projectId, identity.projectId);
});

test("fork и имена файлов", () => {
  const identity = identityFromDraft(minimalSnapshot(), { name: "Петля" });
  const forked = forkProjectIdentity({ ...identity, syncEnabled: true, driveFileId: "abc" });
  assert.notEqual(forked.projectId, identity.projectId);
  assert.equal(forked.name, "Петля");
  assert.equal(forked.syncEnabled, false);
  assert.equal(forked.driveFileId, "");

  assert.equal(suggestProjectFileName("Петля", []), "Петля.json");
  assert.equal(suggestProjectFileName("Петля", ["Петля.json"]), "Петля (2).json");
  assert.equal(suggestProjectFileName("Петля", ["Петля.json", "Петля (2).json"]), "Петля (3).json");
  assert.equal(projectFileBaseName('  bad<>name  '), "badname");
  assert.equal(projectFileBaseName(""), "project");
});

test("неизвестная версия файла проекта не применяется", () => {
  const snap = minimalSnapshot();
  const identity = identityFromDraft(snap);
  const valid = JSON.parse(encodeWorkbenchProject(identity, snap));
  valid.version = 2;
  const decoded = decodeWorkbenchProject(JSON.stringify(valid));
  assert.equal(decoded.ok, false);
  assert.equal(decoded.code, "unsupported-version");
});

test("имя по умолчанию для пустого дерева", () => {
  const identity = identityFromDraft({ scheme: "x", scenario: scenario() });
  assert.equal(identity.name, DEFAULT_PROJECT_NAME);
});

test("запись сессии и уведомление о переполнении", () => {
  const local = {
    getItem() {
      return null;
    },
    setItem() {
      const error = new Error("quota");
      error.name = "QuotaExceededError";
      throw error;
    },
  };
  const session = createProjectIdentitySession({ local, pathname: "/" });
  const snap = minimalSnapshot();
  const saved = session.replace(identityFromDraft(snap));
  assert.equal(saved.ok, false);
  assert.equal(saved.code, "quota");
  assert.equal(saved.notice, PROJECT_IDENTITY_NOTICE.quota);
});