import test from "node:test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));

test("write green.json for 0100 r4", () => {
  const result = spawnSync(
    process.execPath,
    [path.join(dir, "hash-log.mjs")],
    { cwd: dir, encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "hash-log failed");
  }
});