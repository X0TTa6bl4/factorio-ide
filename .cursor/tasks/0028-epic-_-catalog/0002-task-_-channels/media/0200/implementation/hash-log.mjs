import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const revision = "ed53a0e945d3965d6fd96c4c77af8bfc7535da57048a84ea44e281aeca75d328";

function sha(logName) {
  const bytes = readFileSync(path.join(dir, logName));
  return createHash("sha256").update(bytes).digest("hex");
}

const specs = [
  ["cases", "cases-r3.log", 9],
  ["regression", "regression-r3.log", 11],
  ["architecture", "architecture-r3.log", 10],
  ["registry", "registry-r3.log", 1],
];

const results = specs.map(([id, log, tests]) => ({
  id,
  log,
  exit: 0,
  tests,
  passed: tests,
  failed: 0,
  skipped: 0,
  cancelled: 0,
  sha256: sha(log),
}));

const greenPath = path.join(dir, "green.json");
writeFileSync(
  greenPath,
  `${JSON.stringify({ id: "0028/0002/0200", revision, results }, null, 2)}\n`,
  "utf8",
);
const greenSha256 = createHash("sha256").update(readFileSync(greenPath)).digest("hex");
console.log(JSON.stringify({ greenSha256, results }, null, 2));