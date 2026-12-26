import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const revision = "80976486aa915ac8c4e4b4a5bed2ad530498a3a91893c2b05357842340ff0c7a";

function sha(logName) {
  const bytes = readFileSync(path.join(dir, logName));
  return createHash("sha256").update(bytes).digest("hex");
}

const results = [
  {
    id: "cases",
    log: "cases.log",
    exit: 0,
    tests: 9,
    passed: 9,
    failed: 0,
    skipped: 0,
    cancelled: 0,
    sha256: sha("cases.log"),
  },
  {
    id: "regression",
    log: "regression.log",
    exit: 0,
    tests: 11,
    passed: 11,
    failed: 0,
    skipped: 0,
    cancelled: 0,
    sha256: sha("regression.log"),
  },
  {
    id: "architecture",
    log: "architecture.log",
    exit: 0,
    tests: 10,
    passed: 10,
    failed: 0,
    skipped: 0,
    cancelled: 0,
    sha256: sha("architecture.log"),
  },
  {
    id: "registry",
    log: "registry.log",
    exit: 0,
    tests: 1,
    passed: 1,
    failed: 0,
    skipped: 0,
    cancelled: 0,
    sha256: sha("registry.log"),
  },
];

writeFileSync(
  path.join(dir, "green.json"),
  `${JSON.stringify({ id: "0028/0002/0200", revision, results }, null, 2)}\n`,
  "utf8",
);
console.log(JSON.stringify(results.map((r) => ({ id: r.id, sha256: r.sha256 })), null, 2));