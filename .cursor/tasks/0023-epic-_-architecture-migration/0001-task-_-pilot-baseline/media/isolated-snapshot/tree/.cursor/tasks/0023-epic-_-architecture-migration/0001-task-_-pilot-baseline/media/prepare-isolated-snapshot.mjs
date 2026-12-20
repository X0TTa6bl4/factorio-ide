#!/usr/bin/env node
/** Копия рабочего дерева (включая незакоммиченное 0020) для прогонов baseline. */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../..");
const isoRoot = path.join(here, "isolated-snapshot");
const tree = path.join(isoRoot, "tree");
const exclude = [
  ".git",
  "node_modules",
  "dev/artifacts",
  ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/isolated-snapshot",
];

mkdirSync(isoRoot, { recursive: true });
const args = ["-a", "--delete", ...exclude.flatMap((item) => ["--exclude", item]), `${root}/`, `${tree}/`];
execFileSync("rsync", args, { stdio: "inherit" });

const manifestPath = path.join(isoRoot, "copy-manifest.json");
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const porcelain = execFileSync("git", ["status", "--porcelain=v1"], { cwd: root, encoding: "utf8" });
const treeHash = createHash("sha256");
for (const line of execFileSync("find", [tree, "-type", "f"], { encoding: "utf8" }).trim().split("\n").filter(Boolean).sort()) {
  const rel = path.relative(tree, line);
  if (rel.includes("/node_modules/")) continue;
  treeHash.update(rel);
  treeHash.update(readFileSync(line));
}
const payload = {
  preparedAt: new Date().toISOString(),
  sourceRoot: root,
  isolatedTree: tree,
  gitHeadAtCopy: head,
  dirtyEntryCount: porcelain.trim() ? porcelain.trim().split("\n").length : 0,
  isolatedTreeSha256: treeHash.digest("hex"),
  rsyncExcludes: exclude,
  artifactsInCopyOnly: {
    coverage: "dev/artifacts/coverage",
    editorTiming: "dev/artifacts/editor-timing",
    runOutputs: "dev/artifacts/pilot-baseline-0023-runs",
  },
};
writeFileSync(manifestPath, `${JSON.stringify(payload, null, 2)}\n`);
console.log(`isolated tree sha256=${payload.isolatedTreeSha256.slice(0, 16)}… files under ${tree}`);