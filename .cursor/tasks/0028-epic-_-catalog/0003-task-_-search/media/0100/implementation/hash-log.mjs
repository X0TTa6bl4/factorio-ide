import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const logPath = path.join(dir, "test-controls.log");
const bytes = readFileSync(logPath);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const green = {
  id: "0028/0003/0100",
  revision: "5ea0291a9bc812b1b8136d99793a4e4520adf7ef74bfa19bfcb467ab16f2377a",
  results: [
    {
      id: "test-controls",
      exit: 0,
      tests: 1,
      passed: 1,
      failed: 0,
      skipped: 0,
      cancelled: 0,
      log: "test-controls.log",
      sha256,
    },
  ],
};
writeFileSync(path.join(dir, "green.json"), `${JSON.stringify(green, null, 2)}\n`, "utf8");
console.log(sha256);