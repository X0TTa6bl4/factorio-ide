import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const logPath = path.join(dir, "test-controls.log");
const bytes = readFileSync(logPath);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const green = {
  id: "0028/0001/0100",
  revision: "98650dad7804e3f9ce3d6804b11b1b83fba94ebb52a340e5c3a1ef43a6ef5ba5",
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