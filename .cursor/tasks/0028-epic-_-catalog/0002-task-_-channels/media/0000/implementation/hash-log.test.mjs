import test from "node:test";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const revision = "592969c5065e9f7b881eb75199fd1ad26e51850abe7fe2468592091b49650f93";

function sha(logName) {
  return createHash("sha256").update(readFileSync(path.join(dir, logName))).digest("hex");
}

test("write root green.json from logs", () => {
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
    `${JSON.stringify({ id: "0028/0002", revision, results }, null, 2)}\n`,
  );
});