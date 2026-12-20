#!/usr/bin/env node
/** BASE-01.01: sha256 dirty-focus в копии vs host, пропуск пути в перечне. */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const hostRoot = path.resolve(here, "../../../../..");
const isolatedRoot = path.join(here, "isolated-snapshot/tree");

function sha256File(absPath) {
  return createHash("sha256").update(readFileSync(absPath)).digest("hex");
}

function missingFromCopy(manifestPaths, copyPaths) {
  return manifestPaths.filter((p) => !copyPaths.includes(p));
}

const manifest = JSON.parse(readFileSync(path.join(here, "snapshot-manifest.json"), "utf8"));
const copyManifest = JSON.parse(readFileSync(path.join(here, "isolated-snapshot/copy-manifest.json"), "utf8"));
const dirty = manifest.git?.dirtyFocusPaths ?? [];
if (!dirty.length) {
  console.error("Нет dirty-путей в манифесте");
  process.exit(2);
}

const hashMismatches = [];
const hashVerified = [];
for (const rel of dirty) {
  const copyPath = path.join(isolatedRoot, rel);
  const hostPath = path.join(hostRoot, rel);
  if (!existsSync(copyPath)) continue;
  const copyHash = sha256File(copyPath);
  const hostHash = existsSync(hostPath) ? sha256File(hostPath) : null;
  hashVerified.push({ path: rel, copyHash, hostHash, match: hostHash === copyHash });
  if (hostHash !== copyHash) hashMismatches.push({ path: rel, copyHash, hostHash });
}

const copyRecorded = dirty.filter((rel) => existsSync(path.join(isolatedRoot, rel)));
const fullMissing = missingFromCopy(dirty, copyRecorded);
const omitted = copyRecorded[0] ?? dirty[0];
const omitMissing = missingFromCopy(dirty, copyRecorded.filter((p) => p !== omitted));

const detectsFullPresent = fullMissing.length === 0;
const detectsOmittedSkip = omitMissing.includes(omitted);
const headMatch = copyManifest.gitHeadAtCopy === manifest.git?.head;
const hashAligned = hashMismatches.length === 0 && hashVerified.length === dirty.length;

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-01.01",
  dirtyCount: dirty.length,
  hashVerifiedCount: hashVerified.length,
  hashMismatchCount: hashMismatches.length,
  hashMismatchSample: hashMismatches.slice(0, 3),
  copyPresentCount: copyRecorded.length,
  isolatedTreeSha256: copyManifest.isolatedTreeSha256,
  contentSnapshotId: manifest.git?.contentSnapshotId,
  headMatch,
  hashAligned,
  detectsFullPresent,
  omitted,
  detectsOmittedSkip,
};
const reportPath = path.join(here, "verify-snapshot-manifest-control.json");
writeFileSync(reportPath, `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out));

const pass = detectsFullPresent && detectsOmittedSkip && headMatch && hashAligned;
process.exit(pass ? 0 : 1);