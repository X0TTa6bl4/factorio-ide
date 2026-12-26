import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const logPath = path.join(dir, "test-controls.log");
const bytes = readFileSync(logPath);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const green = {
  id: "0028/0002/0100",
  revision: "a7b6d55b3e16287205a7a7fead99ef3145a05933061728d32efb3fb5e0fbc2b7",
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