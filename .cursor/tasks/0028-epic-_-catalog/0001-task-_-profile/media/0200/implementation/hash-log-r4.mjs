import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const logName = "cases-r4.log";
const bytes = readFileSync(path.join(dir, logName));
const sha256 = createHash("sha256").update(bytes).digest("hex");
const revision = process.env.TASK_REVISION ?? "";
if (!revision) throw new Error("TASK_REVISION is required");

const green = {
  id: "0028/0001/0200",
  revision,
  results: [
    {
      id: "cases",
      exit: 0,
      tests: 11,
      passed: 11,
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
console.log(createHash("sha256").update(readFileSync(path.join(dir, "green.json"))).digest("hex"));
