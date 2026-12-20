#!/usr/bin/env node
/** BASE-03.02: потребители, inspectSectionsWork стенды, legacy без заглушек, согласованность crosswalk. */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { execFileSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const STUB = "discovery в registry";

const requiredSpecialFields = [
  "inspectSectionsWorkConsumers",
  "inspectSectionsWorkTimingStands",
  "inspectSectionsWorkTestAssertions",
  "inspectSectionsWorkUnlisted",
  "legacyOutsidePilot",
  "performanceStands",
];

function legacyRowsOk(rows) {
  return (rows ?? []).every((row) => {
    const cases = row.cases ?? [];
    if (cases.length === 0) return false;
    if (cases.some((c) => String(c).includes(STUB))) return false;
    return true;
  });
}

function legacyCasesAlign(registryLegacy, crosswalkLegacy) {
  for (const reg of registryLegacy) {
    const cw = crosswalkLegacy.find((r) => r.file === reg.file);
    if (!cw) return false;
    const a = [...(reg.cases ?? [])].sort().join("\0");
    const b = [...(cw.cases ?? [])].sort().join("\0");
    if (a !== b) return false;
    if (cw.retirementRoute !== reg.retirementRoute) return false;
  }
  return true;
}

// Свежий special из registry (как collect-baseline-special-consumers.mjs)
execFileSync("node", [path.join(here, "collect-baseline-special-consumers.mjs")], {
  cwd: path.resolve(here, "../../../../.."),
  stdio: "pipe",
});

const special = JSON.parse(readFileSync(path.join(here, "baseline-special-consumers.json"), "utf8"));
const registry = JSON.parse(readFileSync(path.join(here, "discovery-registry.json"), "utf8"));
const crosswalk = JSON.parse(readFileSync(path.join(here, "contract-crosswalk-inventory.json"), "utf8"));

const missingFields = requiredSpecialFields.filter((k) => special[k] === undefined);
const specialSchemaOk = missingFields.length === 0;

const unlisted = special.inspectSectionsWorkUnlisted ?? [];
const fullListed = unlisted.length === 0;

const registryLegacyOk = legacyRowsOk(registry.legacyOutsidePilot);
const crosswalkLegacyOk = legacyRowsOk(crosswalk.legacy);
const legacyAligned = legacyCasesAlign(registry.legacyOutsidePilot, crosswalk.legacy ?? []);

const pass = specialSchemaOk && fullListed && registryLegacyOk && crosswalkLegacyOk && legacyAligned;

const out = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-03.02",
  specialSchemaOk,
  missingSpecialFields: missingFields,
  inspectSectionsWorkTimingStands: special.inspectSectionsWorkTimingStands,
  inspectSectionsWorkTestAssertions: special.inspectSectionsWorkTestAssertions,
  inspectSectionsWorkUnlisted: unlisted,
  fullListed,
  registryLegacyOk,
  crosswalkLegacyOk,
  legacyAligned,
  rejectsStub: STUB,
  pass,
};
writeFileSync(path.join(here, "verify-baseline-consumers-control.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out));
process.exit(pass ? 0 : 1);