#!/usr/bin/env node
/** Запись capture record для манифеста приёмки 0016 (0321+). */

import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ACCEPTANCE_PROFILE_TEST_FILES } from "./acceptance-command-roles.mjs";

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

const [recordPath, captureId, appSha, role, logPath, exitPath, exitCode, command] = process.argv.slice(2);
if (!recordPath || !captureId || !appSha || !role || !logPath || !exitPath || exitCode === undefined) {
  console.error("usage: write-acceptance-capture-record.mjs <record.json> <captureId> <appSha> <role> <log> <exit> <exitCode> [command]");
  process.exit(2);
}

const logBytes = await readFile(logPath);
const exitBytes = await readFile(exitPath);
const record = {
  captureId,
  appSha,
  role,
  logFile: path.basename(logPath),
  exitFile: path.basename(exitPath),
  exitCode: Number(exitCode),
  logSha256: sha256(logBytes),
  exitSha256: sha256(exitBytes),
  command: command ?? role,
};
if (role === "profile") {
  record.testFiles = [...ACCEPTANCE_PROFILE_TEST_FILES];
}
await writeFile(recordPath, `${JSON.stringify(record, null, 2)}\n`);