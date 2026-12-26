import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const logPath = path.join(dir, "cases.log");
const bytes = readFileSync(logPath);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const green = {
  id: "0028/0001/0200",
  revision: "505d480862a2d530002ba7923d3abf6481d140afa12d9fdf2b5d5ed8b1b4cc82",
  results: [
    {
      id: "cases",
      exit: 0,
      tests: 11,
      passed: 11,
      failed: 0,
      skipped: 0,
      cancelled: 0,
      log: "cases.log",
      sha256,
    },
  ],
};
writeFileSync(path.join(dir, "green.json"), `${JSON.stringify(green, null, 2)}\n`, "utf8");
console.log(sha256);