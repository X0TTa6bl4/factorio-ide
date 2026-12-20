#!/usr/bin/env node
/** RUN-05.02: контроль охранных проверок на фикстурах (без вложенного test:full). */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  detectsHostMediaTamper,
  evaluateGuardFixture,
  rejectsNestedFullSuite,
} from "../../../../../test/fixtures/runner-acceptance/guard-control.mjs";
import { GOOD_GUARD_INPUT } from "../../../../../test/fixtures/runner-acceptance/guard-input.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

const result = {
  capturedAt: new Date().toISOString(),
  criterion: "RUN-05.02",
  fixturePass: evaluateGuardFixture(GOOD_GUARD_INPUT).pass,
  detectsHostMediaTamper: detectsHostMediaTamper(),
  rejectsNestedFullSuite: rejectsNestedFullSuite(),
  referencedScripts: {
    coverage: "dev/check-coverage.mjs",
    ui: "ui/tests/check.mjs",
  },
};

result.pass = result.fixturePass && result.detectsHostMediaTamper && result.rejectsNestedFullSuite;

const out = path.join(here, "verify-runner-acceptance-guard-control.json");
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result));
process.exit(result.pass ? 0 : 1);