import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EVENT_WORKER_SCRIPT } from "./runtime-allowlist.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));

export function eventWorkerEntryPath() {
  return EVENT_WORKER_SCRIPT.slice(1);
}

export function eventWorkerEntryPresent() {
  return existsSync(path.join(root, eventWorkerEntryPath()));
}

export const RUNTIME_ENTRY_MISSING = "RUNTIME_ENTRY_MISSING";

function normalizeJournalPath(pathname) {
  return (pathname ?? "").split("?")[0].replace(/^\/factorio-ide\//, "/");
}

/** Доказательство ожидаемого RED: allowlist-запрос 404 на entry и файла нет на диске. */
export function proveRegisteredEntry404(journal, { mediatorOrigin, scriptPath = EVENT_WORKER_SCRIPT } = {}) {
  const diagnostics = [];
  if (!Array.isArray(journal) || journal.length === 0) {
    return { proven: false, diagnostics: ["proof: пустой journal"] };
  }
  if (!mediatorOrigin) {
    return { proven: false, diagnostics: ["proof: нет mediatorOrigin"] };
  }
  if (eventWorkerEntryPresent()) {
    return { proven: false, diagnostics: ["proof: src/application/event-worker.js есть на диске"] };
  }
  diagnostics.push("proof: entry на диске отсутствует");
  try {
    new URL(mediatorOrigin);
  } catch {
    return { proven: false, diagnostics: [...diagnostics, "proof: некорректный mediatorOrigin"] };
  }
  const hit = journal.find((row) =>
    row.origin === mediatorOrigin &&
    normalizeJournalPath(row.path) === scriptPath &&
    row.allowed === true &&
    row.status === 404);
  if (!hit) {
    const related = journal
      .filter((row) => (row.path ?? "").includes("event-worker") || row.eventWorkerScript)
      .map((row) => [row.origin ?? row.host, normalizeJournalPath(row.path), `allowed=${row.allowed}`, `status=${row.status}`].join(" "));
    diagnostics.push(`proof: нет allowlist 404 для ${scriptPath} на origin ${mediatorOrigin}`);
    if (related.length) diagnostics.push("proof: записи event-worker — " + related.join("; "));
    return { proven: false, diagnostics };
  }
  diagnostics.push(
    `proof: missing-entry origin=${hit.origin} path=${normalizeJournalPath(hit.path)} allowed=true status=404`,
  );
  if (hit.rawUrl) diagnostics.push(`proof: rawUrl=${hit.rawUrl}`);
  return { proven: true, diagnostics };
}

export function classifyRuntimeFault(error) {
  const message = error?.message ?? String(error);
  if (message.includes(RUNTIME_ENTRY_MISSING)) return "missing-entry";
  if (message.includes("RUNTIME_STAND_BROKEN")) return "broken-stand";
  return "other";
}