#!/usr/bin/env node
/** Одноразовый прогон списка browser-тестов (test-concurrency=1). */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const listPath = process.argv[2];
if (!listPath) {
  console.error("Использование: node dev/run-targeted-browser.mjs <файл-списка>");
  process.exit(2);
}
const files = readFileSync(listPath, "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"));
const args = [
  "--import=./test/browser/playwright-test-setup.mjs",
  "--test",
  "--test-reporter=spec",
  "--test-concurrency=1",
  ...files,
];
const result = spawnSync("node", args, { cwd: root, stdio: "inherit" });
process.exit(result.status ?? 1);