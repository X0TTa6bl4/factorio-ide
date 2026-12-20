#!/usr/bin/env node
/** test:full в изолированной копии; c8 только в копии. */

import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, openSync, closeSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../..");
const isoTree = path.join(here, "isolated-snapshot", "tree");
const runDir = path.join(isoTree, "dev/artifacts/pilot-baseline-0023-runs");
const logFile = path.join(runDir, "test-full-isolated-final.log");
const copyManifest = JSON.parse(readFileSync(path.join(here, "isolated-snapshot/copy-manifest.json"), "utf8"));

mkdirSync(runDir, { recursive: true });

const hostLcovBefore = safeMtime(path.join(root, "dev/artifacts/coverage/lcov.info"));
const uid = execFileSync("id", ["-u"], { encoding: "utf8" }).trim();
const gid = execFileSync("id", ["-g"], { encoding: "utf8" }).trim();
const image = "f-logic-dev:1.56.1";

const cmd = [
  "docker", "run", "--rm", "--init", "--ipc=host",
  "--user", `${uid}:${gid}`,
  "-e", "HOME=/tmp",
  "-e", "npm_config_cache=/tmp/npm-cache",
  "-e", "F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json",
  "-v", `${isoTree}:/workspace`,
  "-w", "/workspace",
  image,
  "node", "dev/commands.mjs", "test:full",
];
const fd = openSync(logFile, "w");
const t0 = Date.now();
const result = spawnSync(cmd[0], cmd.slice(1), { stdio: ["ignore", fd, fd] });
closeSync(fd);

const text = readFileSync(logFile, "utf8");
const pass = Number(text.match(/ℹ pass (\d+)/)?.[1] ?? 0);
const fail = Number(text.match(/ℹ fail (\d+)/)?.[1] ?? 0);
const durationMs = Number(text.match(/ℹ duration_ms ([\d.]+)/)?.[1] ?? 0);
const hostLcovAfter = safeMtime(path.join(root, "dev/artifacts/coverage/lcov.info"));
const copyLcov = path.join(isoTree, "dev/artifacts/coverage/lcov.info");

const report = {
  runAt: new Date().toISOString(),
  isolatedTreeSha256: copyManifest.isolatedTreeSha256,
  command: "node dev/commands.mjs test:full",
  logPath: logFile,
  wallSeconds: Math.round((Date.now() - t0) / 100) / 10,
  results: { pass, fail, durationMs, exitCode: result.status ?? 1 },
  c8: {
    lcovInCopy: safeExists(copyLcov),
    lcovInCopyBytes: safeSize(copyLcov),
    hostLcovUnchanged: hostLcovBefore === hostLcovAfter,
  },
};

writeFileSync(path.join(here, "isolated-test-full-report.json"), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(path.join(here, "test-full-isolated-copy.log"), text);
console.log(JSON.stringify(report));
if (pass !== 1160 || fail !== 0) process.exit(1);

function safeMtime(file) {
  try { return statSync(file).mtimeMs; } catch { return null; }
}
function safeExists(file) {
  try { statSync(file); return true; } catch { return false; }
}
function safeSize(file) {
  try { return statSync(file).size; } catch { return null; }
}