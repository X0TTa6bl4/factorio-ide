import { EVENT_WORKER_SCRIPT } from "./runtime-allowlist.mjs";

const MEDIATOR_MARKERS = [
  "event-runtime-mediator.html",
  "event-runtime-mediator.mjs",
  "event-worker.js",
  "/preparation/",
];

function shortText(value, max = 180) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max) + "…" : text;
}

export function formatRuntimeStandReport({
  journal = [],
  mediatorOrigin,
  appOrigin,
  prefix = "",
  pageTrace = {},
  workerStarts = [],
  entryOnDisk,
} = {}) {
  const lines = [];
  const guestPath = EVENT_WORKER_SCRIPT;
  const guestUrl = mediatorOrigin ? mediatorOrigin + guestPath : guestPath;
  lines.push(`mediator guest script (expected): ${guestUrl}`);
  if (entryOnDisk) lines.push(`event-worker entry на диске: ${entryOnDisk}`);
  if (appOrigin && prefix) {
    lines.push(`app shell: ${appOrigin}${prefix}/test/fixtures/engine-events/event-runtime-app.html`);
  }

  const hits = journal.filter((row) =>
    MEDIATOR_MARKERS.some((mark) => (row.path ?? "").includes(mark) || (row.rawUrl ?? "").includes(mark)));
  if (hits.length) {
    lines.push("journal (mediator chain):");
    for (const row of hits) {
      const bits = [
        row.host,
        row.path ?? row.rawUrl,
        row.allowed === false ? "403-deny" : null,
        row.status != null ? "status=" + row.status : null,
        row.mediatorHtml ? "mediator-html" : null,
        row.mediatorModule ? "mediator-mjs" : null,
        row.eventWorkerScript ? "event-worker" : null,
      ].filter(Boolean);
      lines.push("  " + bits.join(" "));
    }
  } else {
    lines.push("journal: нет записей по HTML/модулю посредника или event-worker.js");
  }

  const worker404 = hits.find((row) =>
    row.eventWorkerScript && row.allowed === true && row.status === 404);
  if (worker404) {
    lines.push(`registered 404 entry: ${worker404.path}`);
  }

  const denied = journal.filter((row) => row.allowed === false && row.status === 403);
  if (denied.length) {
    lines.push("allowlist 403:");
    for (const row of denied.slice(0, 8)) {
      lines.push("  " + [row.host, row.path ?? row.rawUrl].join(" "));
    }
  }

  if (workerStarts?.length) {
    lines.push("page Worker URLs: " + [...new Set(workerStarts)].join("; "));
  }

  for (const [key, label] of [
    ["pageerror", "pageerror"],
    ["requestfailed", "requestfailed"],
    ["consoleError", "console.error"],
  ]) {
    const items = pageTrace[key] ?? [];
    if (!items.length) continue;
    lines.push(label + ":");
    for (const item of items.slice(0, 6)) {
      lines.push("  " + shortText(typeof item === "string" ? item : JSON.stringify(item)));
    }
  }

  return lines.join("\n");
}