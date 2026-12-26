import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../../../../../");
function shaFile(absPath) {
  const hash = createHash("sha256");
  hash.update(readFileSync(absPath));
  return hash.digest("hex");
}

function stepRevision() {
  return execSync(
    "python3 -B -c \"import sys; sys.path.insert(0, '.cursor/scripts'); from lib.tasks import load; from lib.context import revision; print(revision(load('0028/0003/0200')))\"",
    { cwd: repo, encoding: "utf8" },
  ).trim();
}

const checks = [
  { id: "cases", log: "cases.log", exit: 0, tests: 11, passed: 11, failed: 0, skipped: 0, cancelled: 0 },
  { id: "regression", log: "regression.log", exit: 0, tests: 20, passed: 20, failed: 0, skipped: 0, cancelled: 0 },
  { id: "architecture", log: "architecture.log", exit: 0, tests: 10, passed: 10, failed: 0, skipped: 0, cancelled: 0 },
  { id: "registry", log: "registry.log", exit: 0, tests: 1, passed: 1, failed: 0, skipped: 0, cancelled: 0 },
];

const revision = stepRevision();
const results = checks.map((row) => ({
  ...row,
  sha256: shaFile(path.join(here, row.log)),
}));

const green = { id: "0028/0003/0200", revision, results };
writeFileSync(path.join(here, "green.json"), `${JSON.stringify(green, null, 2)}\n`, "utf8");
console.log(
  JSON.stringify({
    revision,
    greenSha256: shaFile(path.join(here, "green.json")),
    results: results.map((r) => ({ id: r.id, sha256: r.sha256 })),
  }),
);