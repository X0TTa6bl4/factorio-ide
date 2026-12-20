#!/usr/bin/env node
/** BASE-01.03: агрегатор путей записи + доступность хоста (без test:full). */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

function runScript(name) {
  execFileSync("node", [path.join(here, name)], { stdio: "inherit" });
}

if (!existsSync(path.join(here, "isolation-write-path-baseline.json"))) {
  runScript("collect-isolation-write-baseline.mjs");
}
runScript("verify-isolation-write-paths.mjs");
runScript("verify-host-app-availability.mjs");

const paths = JSON.parse(readFileSync(path.join(here, "verify-isolation-write-paths.json"), "utf8"));
const availability = JSON.parse(readFileSync(path.join(here, "verify-host-app-availability.json"), "utf8"));
const unitReport = JSON.parse(readFileSync(path.join(here, "isolated-control-report.json"), "utf8"));

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-01.03",
  unitReportCoverageWrittenInCopy: unitReport.artifacts?.coverageWrittenInCopy,
  phases: paths.phases,
  negativeControls: paths.negativeControls,
  hostAppAvailability: {
    pass: availability.pass,
    http: availability.http,
    fileChecks: availability.fileChecks?.map((f) => ({
      path: f.path,
      productInputsMatchCopy: f.productInputsMatchCopy,
    })),
  },
  pass: paths.pass && availability.pass,
};

writeFileSync(path.join(here, "verify-isolation-host-control.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify({ pass: out.pass }));
process.exit(out.pass ? 0 : 1);