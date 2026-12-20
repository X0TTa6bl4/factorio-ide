#!/usr/bin/env node
/** Зафиксировать эталон путей записи на момент съёмки копии (read-only, без прогонов). */

import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../..");

function fileSnapshot(rel) {
  const abs = path.join(root, rel);
  try {
    const st = statSync(abs);
    const sha256 = createHash("sha256").update(readFileSync(abs)).digest("hex");
    return { path: rel, exists: true, mtimeMs: st.mtimeMs, size: st.size, sha256 };
  } catch {
    return { path: rel, exists: false, mtimeMs: null, size: null, sha256: null };
  }
}

const copyManifest = JSON.parse(readFileSync(path.join(here, "isolated-snapshot/copy-manifest.json"), "utf8"));
const unitReport = JSON.parse(readFileSync(path.join(here, "isolated-control-report.json"), "utf8"));
const fullReport = JSON.parse(readFileSync(path.join(here, "isolated-test-full-report.json"), "utf8"));

const historicalMedia = [
  ".cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0009-task-_-minimization-acceptance/media/editor-1440.png",
  ".cursor/tasks/_archive/0004-epic-_-ui-minimization-round/0009-task-_-minimization-acceptance/media/editor-390.png",
  ".cursor/tasks/0020-epic-_-global-sections-and-networks/0005-task-_-acceptance/media/networks-1440-.png",
  ".cursor/tasks/0020-epic-_-global-sections-and-networks/0005-task-_-acceptance/media/networks-390-.png",
  ".cursor/tasks/0020-epic-_-global-sections-and-networks/0005-task-_-acceptance/media/tree-head.txt",
];

const isoTree = path.join(here, "isolated-snapshot", "tree");

function snapTree(rel, treeRoot) {
  const abs = path.join(treeRoot, rel);
  try {
    const st = statSync(abs);
    const sha256 = createHash("sha256").update(readFileSync(abs)).digest("hex");
    return { path: rel, exists: true, mtimeMs: st.mtimeMs, size: st.size, sha256 };
  } catch {
    return { path: rel, exists: false, mtimeMs: null, size: null, sha256: null };
  }
}

const userFocusSamples = [
  "pages/configure/index.html",
  "pages/configure/page.js",
  "src/config-editor.js",
  "dev/commands.mjs",
];

const hostCoverageMtimeMs = unitReport.workingTreeUntouched?.hostCoverageLcovMtimeBefore ?? null;
const snapshotProductInputs = userFocusSamples.map((rel) => snapTree(rel, isoTree));

const payload = {
  criterion: "BASE-01.03",
  method:
    "Эталон host coverage/media — состояние до записи browser/c8 в копии. Прогоны baseline монтируют только isolated-snapshot/tree; host media/coverage прогонами не перезаписываются. Если текущий host mtime/sha256 совпадает с эталоном, host «до»=«после». Пары «до» копии: нет lcov до test:full (rsync исключает dev/artifacts); «после» full — размер lcov и перепись acceptance PNG только в копии (mtime копии > preparedAt).",
  copyPreparedAt: copyManifest.preparedAt,
  unitRunAt: unitReport.runAt,
  fullRunAt: fullReport.runAt,
  hostBaseline: {
    coverageLcov: fileSnapshot("dev/artifacts/coverage/lcov.info"),
    coverageLcovMtimeMsAtBaseline: hostCoverageMtimeMs,
    historicalMedia: historicalMedia.map(fileSnapshot),
    userFocus: userFocusSamples.map(fileSnapshot),
    snapshotProductInputsFromCopy: snapshotProductInputs,
  },
  copyExpectations: {
    atUnitRun: { coverageLcovPresent: false },
    afterFullRun: {
      coverageLcovBytes: fullReport.c8?.lcovInCopyBytes ?? null,
      browserRewritesCopyMedia: true,
      acceptanceMediaSamples: historicalMedia.filter((p) => p.endsWith(".png")),
    },
  },
  frozenAt: new Date().toISOString(),
};

writeFileSync(path.join(here, "isolation-write-path-baseline.json"), `${JSON.stringify(payload, null, 2)}\n`);
console.log(JSON.stringify({ paths: historicalMedia.length + userFocusSamples.length + 1, frozenAt: payload.frozenAt }));