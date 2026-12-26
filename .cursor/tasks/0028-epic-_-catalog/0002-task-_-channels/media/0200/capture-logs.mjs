import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mediaDir = path.dirname(fileURLToPath(import.meta.url));
const implDir = path.join(mediaDir, "implementation");
const root = path.resolve(mediaDir, "../../../../../..");

function run(args, logName) {
  const result = spawnSync("./dev/f-logic", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const combined = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  writeFileSync(path.join(implDir, logName), combined, "utf8");
  return { exit: result.status ?? 1, combined };
}

const cases = run(
  ["--timeout", "180", "test:select", "--file", "test/module/catalog/channels.test.mjs"],
  "cases.log",
);
const regression = run(
  ["--timeout", "600", "test:select", "--file", "test/module/catalog/profile.test.mjs"],
  "regression.log",
);
const architecture = run(
  ["--timeout", "180", "test:select", "--file", "test/unit/architecture.test.mjs"],
  "architecture.log",
);
const registry = run(
  [
    "--timeout",
    "600",
    "test:select",
    "--file",
    "test/integration/runner-acceptance.test.mjs",
    "--name",
    "RUN-F4 — полный набор без фикстур",
  ],
  "registry.log",
);

console.log(
  JSON.stringify({
    casesExit: cases.exit,
    regressionExit: regression.exit,
    architectureExit: architecture.exit,
    registryExit: registry.exit,
  }),
);