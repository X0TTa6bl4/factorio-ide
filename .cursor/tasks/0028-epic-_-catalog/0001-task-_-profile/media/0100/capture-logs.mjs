import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mediaDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(mediaDir, "../../../../..");

function run(args, logName) {
  const result = spawnSync("./dev/f-logic", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const combined = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  writeFileSync(path.join(mediaDir, logName), combined, "utf8");
  return result.status ?? 1;
}

const casesExit = run(
  ["--timeout", "180", "test:select", "--file", "test/module/catalog/profile.test.mjs"],
  "cases-full.log",
);
const archExit = run(
  ["--timeout", "180", "test:select", "--file", "test/unit/architecture.test.mjs"],
  "architecture-full.log",
);
const regExit = run(
  [
    "--timeout",
    "600",
    "test:select",
    "--file",
    "test/integration/runner-acceptance.test.mjs",
    "--name",
    "RUN-F4 — полный набор без фикстур",
  ],
  "registry-full.log",
);
const tcExit = run(
  ["--timeout", "180", "test:select", "--file", "test/module/catalog/profile.test.mjs", "--name", "CP-00"],
  "implementation/test-controls.log",
);
console.log(JSON.stringify({ casesExit, archExit, regExit, tcExit }));