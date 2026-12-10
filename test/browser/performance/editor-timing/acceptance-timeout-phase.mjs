/** Сопоставление stack trace таймаута с выражением waitForFunction в исходнике теста. */

import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * @param {string} detail
 * @param {string} testFile
 */
export function parseTimeoutStackLine(detail, testFile) {
  const base = testFile.replace(/\\/g, "/").split("/").pop();
  const pattern = new RegExp(`${base.replace(".", "\\.")}:(\\d+):`);
  const match = detail.replace(/\r\n/g, "\n").match(pattern);
  if (!match) return null;
  const line = Number(match[1]);
  return Number.isInteger(line) && line > 0 ? line : null;
}

/**
 * @param {string[]} lines
 * @param {number} stackLine one-based
 */
export function extractWaitForFunctionBlock(lines, stackLine) {
  const target = stackLine - 1;
  if (target < 0 || target >= lines.length) return null;
  let start = target;
  while (start >= 0 && !lines[start].includes("waitForFunction")) {
    start -= 1;
  }
  if (start < 0) return null;
  let depth = 0;
  let started = false;
  const chunk = [];
  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i];
    chunk.push(line);
    for (const ch of line) {
      if (ch === "(") {
        depth += 1;
        started = true;
      } else if (ch === ")") {
        depth -= 1;
      }
    }
    if (started && depth <= 0) {
      return chunk.join("\n");
    }
  }
  return chunk.join("\n");
}

/**
 * @param {string} sourceFile repo-relative
 * @param {number} stackLine one-based
 * @param {readonly string[]} sourceMarkers
 * @param {string} repoRoot
 */
export async function lineMatchesTimeoutPhase(sourceFile, stackLine, sourceMarkers, repoRoot) {
  const absolute = path.join(repoRoot, sourceFile);
  const source = await readFile(absolute, "utf8");
  const block = extractWaitForFunctionBlock(source.split("\n"), stackLine);
  if (!block) return false;
  return sourceMarkers.every((marker) => block.includes(marker));
}