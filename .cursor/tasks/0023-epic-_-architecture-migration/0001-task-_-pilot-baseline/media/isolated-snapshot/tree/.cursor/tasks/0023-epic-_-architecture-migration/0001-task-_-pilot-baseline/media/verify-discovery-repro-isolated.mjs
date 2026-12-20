#!/usr/bin/env node
/** Discovery repro на изолированной копии (два прогона collector → один sha256). */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const isoTree = path.join(here, "isolated-snapshot", "tree");
const collector = path.join(here, "collect-discovery.mjs");
const registryInCopy = path.join(here, "discovery-registry-isolated-snapshot.json");

function stableHash() {
  execFileSync("node", [collector], {
    cwd: path.resolve(here, "../../../../.."),
    stdio: "ignore",
    env: {
      ...process.env,
      BASELINE_ROOT: isoTree,
      BASELINE_MEDIA_OUT: here,
      BASELINE_REGISTRY_NAME: "discovery-registry-isolated-snapshot.json",
    },
  });
  const payload = JSON.parse(readFileSync(registryInCopy, "utf8"));
  delete payload.capturedAt;
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

const first = stableHash();
const second = stableHash();
const out = {
  isolatedTreeSha256: JSON.parse(readFileSync(path.join(here, "isolated-snapshot/copy-manifest.json"), "utf8")).isolatedTreeSha256,
  discoveryContentSha256: first,
  reproMatch: first === second,
  registryArtifact: "media/discovery-registry-isolated-snapshot.json",
  baselineRoot: isoTree,
};
writeFileSync(path.join(here, "discovery-repro-isolated.json"), `${JSON.stringify(out, null, 2)}\n`);
let hostRepro = {};
try {
  hostRepro = JSON.parse(readFileSync(path.join(here, "discovery-repro.json"), "utf8"));
} catch {
  hostRepro = {};
}
writeFileSync(path.join(here, "discovery-repro.json"), `${JSON.stringify({ ...hostRepro, isolated: out }, null, 2)}\n`);
console.log(JSON.stringify(out));