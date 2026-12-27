import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

export async function verifyPublicSignatures(t, criterion = "PW-00") {
  const workersEntry = path.join(root, "src/workers/index.js");
  assert.ok(existsSync(workersEntry), `отсутствует ${workersEntry}`);
  const workers = await import(pathToFileURL(workersEntry).href);
  for (const name of ["bootstrap", "createChannel", "createWorkers", "bindWorker"]) {
    assert.equal(typeof workers[name], "function", `${name} — ${criterion}`);
  }

  const catalogEntry = path.join(root, "src/catalog/index.js");
  assert.ok(existsSync(catalogEntry));
  const { Catalog } = await import(pathToFileURL(catalogEntry).href);
  assert.equal(typeof Catalog?.open, "function", `Catalog.open — ${criterion}`);

  const projectEntry = path.join(root, "src/project/index.js");
  assert.ok(existsSync(projectEntry));
  const { createProject } = await import(pathToFileURL(projectEntry).href);
  assert.equal(typeof createProject, "function", `createProject — ${criterion}`);

  const documentEntry = path.join(root, "src/project/document.js");
  assert.ok(existsSync(documentEntry));

  const bad = createProject({});
  assert.equal(bad.ok, false);
  assert.equal(bad.error?.code, "invalid-input");

  const opened = createProject({ version: "2.1.24" });
  assert.equal(opened.ok, true);
  const project = opened.value;
  for (const method of [
    "create",
    "open",
    "snapshot",
    "read",
    "children",
    "findSection",
    "apply",
  ]) {
    assert.equal(typeof project[method], "function", `Project.${method} — ${criterion}`);
  }

  t.diagnostic(`${criterion}: сигнатуры workers, Catalog.open, createProject и методов Project сверены`);
  return { workers, Catalog, createProject, project };
}