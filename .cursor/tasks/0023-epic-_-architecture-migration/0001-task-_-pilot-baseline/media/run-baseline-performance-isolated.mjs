#!/usr/bin/env node
/** BASE-02: протокол на mount изолированной копии. */

import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const isoTree = path.join(here, "isolated-snapshot", "tree");
const scriptInCopy = ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/baseline-performance-protocol.mjs";

const uid = execFileSync("id", ["-u"], { encoding: "utf8" }).trim();
const gid = execFileSync("id", ["-g"], { encoding: "utf8" }).trim();
const image = "f-logic-dev:1.56.1";

const cmd = [
  "docker", "run", "--rm", "--init", "--ipc=host",
  "--user", `${uid}:${gid}`,
  "-e", "HOME=/tmp",
  "-e", "F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json",
  "-e", "BASELINE_UI_REPS=30",
  "-e", "BASELINE_UI_WARMUP=3",
  "-e", "BASELINE_PORT_DEBOUNCE_REPS=9",
  "-e", "BASELINE_ISOLATED_COPY=1",
  "-e", "BASELINE_PROTOCOL_OUT=baseline-performance-protocol-isolated.json",
  "-v", `${isoTree}:/workspace`,
  "-w", "/workspace",
  image,
  "node", scriptInCopy,
];
const result = spawnSync(cmd[0], cmd.slice(1), { stdio: "inherit" });
const outHost = path.join(here, "baseline-performance-protocol-isolated.json");
const outCopy = path.join(isoTree, ".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/baseline-performance-protocol-isolated.json");
try {
  copyFileSync(outCopy, outHost);
} catch { /* keep copy-local only */ }
process.exit(result.status ?? 1);