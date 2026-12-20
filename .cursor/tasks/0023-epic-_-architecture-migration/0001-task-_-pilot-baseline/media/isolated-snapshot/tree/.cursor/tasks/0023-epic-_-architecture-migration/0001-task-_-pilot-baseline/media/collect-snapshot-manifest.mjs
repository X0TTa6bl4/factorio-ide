#!/usr/bin/env node
/** Манифест исходного снимка для baseline 0023/0001. */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../..");

function sh(cmd, args) {
  return execFileSync(cmd, args, { cwd: root, encoding: "utf8" }).trim();
}

function hashFile(relative) {
  const data = readFileSync(path.join(root, relative));
  return createHash("sha256").update(data).digest("hex");
}

const head = sh("git", ["rev-parse", "HEAD"]);
const headTree = sh("git", ["rev-parse", "HEAD^{tree}"]);
const porcelain = sh("git", ["status", "--porcelain=v1"]);
const dirtyLines = porcelain ? porcelain.split("\n").filter(Boolean) : [];

const focusRoots = ["test", "src", "pages", "ui", "dev/commands.mjs", "dev/f-logic", "dev/run-targeted-browser.mjs"];
const tracked = sh("git", ["ls-files"]).split("\n").filter(Boolean);
const trackedFocus = tracked.filter((file) => focusRoots.some((prefix) => file === prefix || file.startsWith(`${prefix}/`)));

const dirtyPaths = dirtyLines.map((line) => line.slice(3).trim());
const dirtyFocus = dirtyPaths.filter((file) => trackedFocus.includes(file) || focusRoots.some((prefix) => file.startsWith(`${prefix}/`)));

const fingerprintParts = [
  `HEAD:${head}`,
  `TREE:${headTree}`,
  ...trackedFocus.map((file) => `T:${file}:${sh("git", ["hash-object", file])}`),
  ...dirtyFocus.map((file) => `W:${file}:${hashFile(file)}`),
];
const contentSnapshotId = createHash("sha256").update(fingerprintParts.join("\n")).digest("hex");

const versionsEnv = readFileSync(path.join(root, "dev/versions.env"), "utf8");
const parse = (key) => versionsEnv.match(new RegExp(`^${key}=(.+)$`, "m"))?.[1] ?? null;

function readJson(name) {
  const p = path.join(here, name);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, "utf8"));
}

const runtime = readJson("runtime-environment.json");
const isolatedCopy = readJson("isolated-snapshot/copy-manifest.json");
const isolatedControl = readJson("isolated-control-report.json");

const payload = {
  capturedAt: new Date().toISOString(),
  git: {
    head,
    headTree,
    contentSnapshotId,
    dirtyEntryCount: dirtyLines.length,
    dirtyFocusPaths: dirtyFocus.sort(),
  },
  environment: {
    image: parse("LOCAL_TAG"),
    imageRef: parse("IMAGE_REF"),
    node: parse("NODE"),
    npm: parse("NPM"),
    playwright: parse("PLAYWRIGHT"),
    c8: parse("C8"),
    testRunner: parse("TEST_RUNNER"),
    chromium: runtime?.chromium ?? null,
    dockerCpu: runtime?.docker ?? null,
  },
  isolatedSnapshot: isolatedCopy
    ? {
        treePath: isolatedCopy.isolatedTree,
        treeSha256: isolatedCopy.isolatedTreeSha256,
        rsyncExcludes: isolatedCopy.rsyncExcludes,
        artifactsOnlyInCopy: isolatedCopy.artifactsInCopyOnly,
      }
    : null,
  isolatedControlRun: isolatedControl,
  runProfile: {
    dockerUser: "host uid:gid via ./dev/f-logic",
    testFullIpc: "host",
    testConcurrencyFull: 1,
    browserViewportPreload: { width: 768, height: 1024 },
    browserArgs: ["--no-sandbox", "--disable-dev-shm-usage"],
    workerPreloadTestFull: { __configAnalysisNoWorker: true, __topologyDebounceMs: 0 },
    workerProductionDefault: { __configAnalysisNoWorker: false, __topologyDebounceMs: 1000 },
    publicFixture: "data/examples/rail-stations-dispatcher.f-logic-draft.json",
    isolatedArtifactsDir: "isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs",
    baselinePerformanceViewports: [390, 1440],
  },
  fingerprintMethod:
    "sha256(HEAD, HEAD^{tree}, git hash-object для tracked focus-файлов, sha256 файлов для dirty focus-путей)",
};

writeFileSync(path.join(here, "snapshot-manifest.json"), `${JSON.stringify(payload, null, 2)}\n`);
writeFileSync(path.join(here, "git-status-porcelain.txt"), porcelain ? `${porcelain}\n` : "");
console.log(`snapshot contentSnapshotId=${contentSnapshotId.slice(0, 12)}… dirtyFocus=${dirtyFocus.length}`);