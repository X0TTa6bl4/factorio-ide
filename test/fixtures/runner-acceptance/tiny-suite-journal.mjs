const RECURSIVE_SKIP =
  /run\(\) is being called recursively within a test file\. skipping running files/;

function stripAnsi(text) {
  return text.replace(/\u001b\[[0-9;]*m/g, "");
}

function summaryCounts(text, label) {
  return [...text.matchAll(new RegExp(`^\\s*ℹ ${label} (\\d+)\\s*$`, "gm"))].map((match) =>
    Number(match[1]),
  );
}

export function declaredTestNames(source) {
  const names = [];
  const pattern = /^\s*test\(\s*"((?:\\.|[^"\\])*)"/gm;
  for (const match of source.matchAll(pattern)) {
    names.push(match[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\"));
  }
  return names;
}

/**
 * Журнал малого набора: путь, имя и исход.
 * Отказ при предупреждении recursive skip, при `tests 0` / `pass 0`
 * и при отсутствии pass каждого запрошенного файла.
 *
 * @param {string} journal
 * @param {{ path: string, names: string[] }[]} files
 */
export function assessTinySuiteExecution(journal, files) {
  const text = stripAnsi(journal);
  const reasons = [];
  if (RECURSIVE_SKIP.test(text)) reasons.push("recursive-skip");

  const testCounts = summaryCounts(text, "tests");
  const passCounts = summaryCounts(text, "pass");
  if (testCounts.length === 0 || testCounts.some((count) => count === 0)) {
    reasons.push("tests-0");
  }
  if (passCounts.length === 0 || passCounts.some((count) => count === 0)) {
    reasons.push("pass-0");
  }

  const namesByPath = new Map(files.map((file) => [file.path, new Set(file.names)]));
  const rows = [];
  const linePattern = /^\s*(✔|✖)\s+(.+?)(?:\s+\([\d.]+ms\))?\s*$/gm;
  for (const match of text.matchAll(linePattern)) {
    const outcome = match[1] === "✔" ? "pass" : "fail";
    const name = match[2].trim();
    for (const [filePath, names] of namesByPath) {
      if (!names.has(name)) continue;
      rows.push({ path: filePath, name, outcome });
    }
  }

  for (const file of files) {
    if (!rows.some((row) => row.path === file.path && row.outcome === "pass")) {
      reasons.push(`missing-pass:${file.path}`);
    }
  }

  return { ok: reasons.length === 0, reasons, rows, testCounts, passCounts };
}

export function formatTinySuiteJournal(rows) {
  return rows.map((row) => `${row.path}\t${row.name}\t${row.outcome}`).join("\n");
}
