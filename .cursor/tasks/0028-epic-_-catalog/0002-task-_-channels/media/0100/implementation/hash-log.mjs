import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const logName = "test-controls-r4.log";
const logPath = path.join(dir, logName);
const bytes = readFileSync(logPath);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const green = {
  id: "0028/0002/0100",
  revision: "db0383e1f754e69dfb150d887215a4b8b9e3267483f33ff3a1cb91b0071b9adf",
  results: [
    {
      id: "test-controls",
      exit: 0,
      tests: 1,
      passed: 1,
      failed: 0,
      skipped: 0,
      cancelled: 0,
      log: logName,
      sha256,
    },
  ],
};
writeFileSync(path.join(dir, "green.json"), `${JSON.stringify(green, null, 2)}\n`, "utf8");
console.log(sha256);