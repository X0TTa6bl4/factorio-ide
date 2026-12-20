#!/usr/bin/env node
/** Контрольный прогон в чистом контейнере на изолированной копии (BASE-01). */

import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, statSync, openSync, closeSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../..");
const isoTree = path.join(here, "isolated-snapshot", "tree");
const runArtifacts = path.join(isoTree, "dev/artifacts/pilot-baseline-0023-runs");
const copyManifest = JSON.parse(readFileSync(path.join(here, "isolated-snapshot", "copy-manifest.json"), "utf8"));

mkdirSync(runArtifacts, { recursive: true });

const coverageBefore = safeMtime(path.join(root, "dev/artifacts/coverage/lcov.info"));
const lcovInCopy = path.join(isoTree, "dev/artifacts/coverage/lcov.info");
const copyLcovBeforeUnit = exists(lcovInCopy);

const uid = execFileSync("id", ["-u"], { encoding: "utf8" }).trim();
const gid = execFileSync("id", ["-g"], { encoding: "utf8" }).trim();
const image = "f-logic-dev:1.56.1";

function docker(args, logFile) {
  const cmd = [
    "docker", "run", "--rm", "--init", "--ipc=host",
    "--user", `${uid}:${gid}`,
    "-e", "HOME=/tmp",
    "-e", "npm_config_cache=/tmp/npm-cache",
    "-e", "F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json",
    "-v", `${isoTree}:/workspace`,
    "-w", "/workspace",
    image,
    ...args,
  ];
  const fd = openSync(logFile, "w");
  const result = spawnSync(cmd[0], cmd.slice(1), { stdio: ["ignore", fd, fd] });
  closeSync(fd);
  if (result.status !== 0) throw new Error(`docker exit ${result.status}, log ${logFile}`);
}

const controlLog = path.join(here, "isolated-control-test.log");
docker(["node", "dev/commands.mjs", "test"], controlLog);

const coverageAfter = safeMtime(path.join(root, "dev/artifacts/coverage/lcov.info"));
const copyLcovAfterUnit = exists(lcovInCopy);

const repro = execFileSync("node", [
  path.join(here, "verify-discovery-repro.mjs"),
], { cwd: root, encoding: "utf8" });

const logTail = readFileSync(controlLog, "utf8");
const passMatch = logTail.match(/ℹ pass (\d+)/);
const failMatch = logTail.match(/ℹ fail (\d+)/);
const durationMatch = logTail.match(/ℹ duration_ms ([\d.]+)/);

const report = {
  runAt: new Date().toISOString(),
  isolatedTreeSha256: copyManifest.isolatedTreeSha256,
  command: "node dev/commands.mjs test",
  dockerImage: image,
  mount: isoTree,
  results: {
    pass: passMatch ? Number(passMatch[1]) : null,
    fail: failMatch ? Number(failMatch[1]) : null,
    durationMs: durationMatch ? Number(durationMatch[1]) : null,
  },
  discoveryRepro: repro.trim(),
  artifacts: {
    coverageWrittenInCopy: copyLcovAfterUnit && !copyLcovBeforeUnit,
    coveragePresentInCopyBeforeUnit: copyLcovBeforeUnit,
    coveragePresentInCopyAfterUnit: copyLcovAfterUnit,
    coveragePathInCopy: "dev/artifacts/coverage (только после test:full в копии)",
    runArtifactsDir: "dev/artifacts/pilot-baseline-0023-runs",
  },
  workingTreeUntouched: {
    hostCoverageLcovMtimeBefore: coverageBefore,
    hostCoverageLcovMtimeAfter: coverageAfter,
    unchanged: coverageBefore === coverageAfter,
  },
};

writeFileSync(path.join(here, "isolated-control-report.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));

function safeMtime(file) {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return null;
  }
}
function exists(file) {
  try {
    statSync(file);
    return true;
  } catch {
    return false;
  }
}