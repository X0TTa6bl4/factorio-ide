#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../..");
const registry = path.join(here, "discovery-registry.json");
const collector = path.join(here, "collect-discovery.mjs");

function stableHash() {
  execFileSync("node", [collector], { cwd: root, stdio: "ignore" });
  const payload = JSON.parse(readFileSync(registry, "utf8"));
  delete payload.capturedAt;
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

const first = stableHash();
const second = stableHash();
const out = { discoveryContentSha256: first, reproMatch: first === second };
writeFileSync(path.join(here, "discovery-repro.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out));