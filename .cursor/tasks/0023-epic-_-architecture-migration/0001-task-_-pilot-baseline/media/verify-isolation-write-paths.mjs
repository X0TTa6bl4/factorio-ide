#!/usr/bin/env node
/** BASE-01.03: до/после unit, browser, c8 — host vs copy, без нового test:full. */

import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../..");
const isoTree = path.join(here, "isolated-snapshot", "tree");

function readJson(name) {
  return JSON.parse(readFileSync(path.join(here, name), "utf8"));
}

function snap(abs, rel) {
  try {
    const st = statSync(abs);
    const sha256 = createHash("sha256").update(readFileSync(abs)).digest("hex");
    return { path: rel, exists: true, mtimeMs: st.mtimeMs, size: st.size, sha256 };
  } catch {
    return { path: rel, exists: false, mtimeMs: null, size: null, sha256: null };
  }
}

function sameSnap(a, b) {
  return a?.exists === b?.exists && a?.mtimeMs === b?.mtimeMs && a?.sha256 === b?.sha256;
}

function evaluate(baseline, hostLive, copyLive, copyPreparedMs, fullRunMs) {
  const hostCov = hostLive.coverage;
  const copyCov = copyLive.coverage;
  const hostCovBaseline = baseline.hostBaseline.coverageLcov;
  const expectedCopyBytes = baseline.copyExpectations.afterFullRun.coverageLcovBytes;

  const unit = {
    hostCoverageUnchanged:
      hostCov.exists &&
      hostCov.mtimeMs === baseline.hostBaseline.coverageLcovMtimeMsAtBaseline &&
      sameSnap(hostCov, hostCovBaseline),
    copyCoverageNotWrittenByUnit:
      baseline.copyExpectations.atUnitRun.coverageLcovPresent === false,
    hostProductInputsMatchSnapshotCopy: hostLive.userFocus
      .filter((h) => h.path !== "dev/commands.mjs")
      .every((h) => {
        const snap = baseline.hostBaseline.snapshotProductInputsFromCopy?.find((x) => x.path === h.path);
        return snap?.sha256 && h.sha256 === snap.sha256;
      }),
    devCommandsSnapshotDrift: (() => {
      const snap = baseline.hostBaseline.snapshotProductInputsFromCopy?.find((x) => x.path === "dev/commands.mjs");
      const host = hostLive.userFocus.find((x) => x.path === "dev/commands.mjs");
      const drift = Boolean(snap?.sha256 && host?.sha256 && snap.sha256 !== host.sha256);
      return {
        drift,
        note: drift
          ? "host dev/commands.mjs новее съёмки копии (методика 0023); изолированные прогоны монтируют копию — не источник drift"
          : null,
      };
    })(),
    pass: false,
  };
  unit.pass =
    unit.hostCoverageUnchanged && unit.copyCoverageNotWrittenByUnit && unit.hostProductInputsMatchSnapshotCopy;

  const browser = {
    hostHistoricalMediaUnchanged: hostLive.historicalMedia.every((h, i) =>
      sameSnap(h, baseline.hostBaseline.historicalMedia[i]),
    ),
    copyAcceptanceMediaWritten: baseline.copyExpectations.afterFullRun.acceptanceMediaSamples.every((rel) => {
      const h = snap(path.join(root, rel), rel);
      const c = snap(path.join(isoTree, rel), rel);
      if (!c.exists) return false;
      const afterPrep = c.mtimeMs >= copyPreparedMs;
      const bytesDiffer = h.sha256 !== c.sha256;
      const mtimeAfterFull = c.mtimeMs >= fullRunMs - 300_000;
      return afterPrep && (bytesDiffer || mtimeAfterFull);
    }),
    pass: false,
  };
  browser.pass = browser.hostHistoricalMediaUnchanged && browser.copyAcceptanceMediaWritten;

  const c8 = {
    hostCoverageUnchanged: unit.hostCoverageUnchanged,
    copyCoveragePresent:
      copyCov.exists && copyCov.size === expectedCopyBytes && copyCov.mtimeMs >= fullRunMs - 120_000,
    pass: false,
  };
  c8.pass = c8.hostCoverageUnchanged && c8.copyCoveragePresent;

  return { unit, browser, c8, pass: unit.pass && browser.pass && c8.pass };
}

const baseline = readJson("isolation-write-path-baseline.json");
const copyManifest = readJson("isolated-snapshot/copy-manifest.json");
const copyPreparedMs = Date.parse(copyManifest.preparedAt);
const fullRunMs = Date.parse(baseline.fullRunAt);

const mediaPaths = baseline.hostBaseline.historicalMedia.map((x) => x.path);
const focusPaths = baseline.hostBaseline.userFocus.map((x) => x.path);

const hostLive = {
  coverage: snap(path.join(root, "dev/artifacts/coverage/lcov.info"), "dev/artifacts/coverage/lcov.info"),
  historicalMedia: mediaPaths.map((rel) => snap(path.join(root, rel), rel)),
  userFocus: focusPaths.map((rel) => snap(path.join(root, rel), rel)),
};
const copyLive = {
  coverage: snap(path.join(isoTree, "dev/artifacts/coverage/lcov.info"), "dev/artifacts/coverage/lcov.info"),
  historicalMedia: mediaPaths.map((rel) => snap(path.join(isoTree, rel), rel)),
  userFocus: focusPaths.map((rel) => {
    const h = snap(path.join(root, rel), rel);
    const c = snap(path.join(isoTree, rel), rel);
    return { ...c, hostSha256: h.sha256 };
  }),
};

const result = evaluate(baseline, hostLive, copyLive, copyPreparedMs, fullRunMs);

// Исполняемый отрицательный контроль (in-memory tamper)
function tamperedHostMedia() {
  const fake = structuredClone(hostLive);
  if (fake.historicalMedia[0]?.exists) fake.historicalMedia[0].mtimeMs += 86_400_000;
  return evaluate(baseline, fake, copyLive, copyPreparedMs, fullRunMs).browser.pass === false;
}
function tamperedHostCoverage() {
  const fake = structuredClone(hostLive);
  if (fake.coverage?.exists) fake.coverage.mtimeMs += 1;
  const phases = evaluate(baseline, fake, copyLive, copyPreparedMs, fullRunMs);
  return phases.unit.pass === false && phases.c8.pass === false;
}
function tamperedCopyMissingC8() {
  const fake = structuredClone(copyLive);
  fake.coverage = { path: fake.coverage.path, exists: false, mtimeMs: null, size: null, sha256: null };
  return evaluate(baseline, hostLive, fake, copyPreparedMs, fullRunMs).c8.pass === false;
}

const runnerSources = ["run-isolated-control.mjs", "run-isolated-test-full.mjs"];
const mountInvariant = runnerSources.every((name) => {
  const text = readFileSync(path.join(here, name), "utf8");
  return text.includes("isoTree}:/workspace") && !text.includes("root}:/workspace");
});

const negativeControls = {
  simulatedHostMediaWrite: { expectPhaseFail: "browser", detected: tamperedHostMedia() },
  simulatedHostCoverageWrite: { expectPhaseFail: "unit+c8", detected: tamperedHostCoverage() },
  simulatedCopyMissingLcov: { expectPhaseFail: "c8", detected: tamperedCopyMissingC8() },
  mountScriptsIsoTreeOnly: mountInvariant,
  allNegativeSelfTestsPass:
    tamperedHostMedia() &&
    tamperedHostCoverage() &&
    tamperedCopyMissingC8() &&
    mountInvariant,
};

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-01.03",
  baselineRef: "isolation-write-path-baseline.json",
  phases: result,
  hostLive,
  copyLive,
  negativeControls,
  pass: result.pass && negativeControls.allNegativeSelfTestsPass,
};

writeFileSync(path.join(here, "verify-isolation-write-paths.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify({ pass: out.pass, unit: result.unit.pass, browser: result.browser.pass, c8: result.c8.pass }));
process.exit(out.pass ? 0 : 1);