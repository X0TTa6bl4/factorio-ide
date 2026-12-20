#!/usr/bin/env node
/** RUN-05.01: отрицательные контроли discovery на мини-фикстурах (без test:full). */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  detectsDuplicateInReportCopy,
  detectsDuplicateRunnerList,
  detectsDuplicateTitleGapControl,
  detectsOmittedExecutableCase,
  detectsSkipInReportCopy,
  evaluateDiscoveryFixture,
} from "../../../../../test/fixtures/runner-acceptance/discovery-control.mjs";
import { GOOD_DISCOVERY_INPUT } from "../../../../../test/fixtures/runner-acceptance/discovery-input.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

const result = {
  capturedAt: new Date().toISOString(),
  criterion: "RUN-05.01",
  fixturePass: evaluateDiscoveryFixture(GOOD_DISCOVERY_INPUT).pass,
  detectsOmittedCase: detectsOmittedExecutableCase(),
  detectsDuplicateList: detectsDuplicateRunnerList(),
  detectsSkipInReportCopy: detectsSkipInReportCopy(),
  detectsDuplicateInReportCopy: detectsDuplicateInReportCopy(),
  detectsDuplicateTitleGap: detectsDuplicateTitleGapControl(),
};

result.pass =
  result.fixturePass &&
  result.detectsOmittedCase &&
  result.detectsDuplicateList &&
  result.detectsSkipInReportCopy &&
  result.detectsDuplicateInReportCopy &&
  result.detectsDuplicateTitleGap;

const out = path.join(here, "verify-runner-acceptance-discovery-control.json");
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result));
process.exit(result.pass ? 0 : 1);