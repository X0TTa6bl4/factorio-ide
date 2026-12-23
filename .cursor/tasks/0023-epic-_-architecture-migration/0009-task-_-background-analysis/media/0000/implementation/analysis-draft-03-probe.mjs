/** Одноразовый probe BG-DRAFT.03 (IMPLEMENTATION attempt 1). */
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { startServer } from "../../../../../../../dev/server.mjs";
import {
  installDraftObserve,
  openDraftPage,
  productionDraftContext,
  projectDraft03,
  replaceNamedPort,
} from "../../../../../../../test/fixtures/analysis-draft/harness.mjs";
import { armDraftClock, advanceDraftClock } from "../../../../../../../test/fixtures/analysis-draft/observe.mjs";
import { AUTOSAVE_MS, HEAVY_DEBOUNCE_MS } from "../../../../../../../test/fixtures/analysis-draft/expected.mjs";
import { installWorkerMessageProbe } from "../../../../../../../test/fixtures/analysis-worker/harness.mjs";

const require = createRequire(process.env.F_LOGIC_DEV_PACKAGE ?? "/opt/f-logic-dev/package.json");
const { chromium } = require("playwright");

async function readProbe(page) {
  return page.evaluate(() => {
    const bridge = window.__analysisEditorBridge;
    const metrics = document.__flProjectAnalysisMetrics;
    const outbound = globalThis.__flWorkerMessageProbe?.outbound ?? [];
    const inspects = outbound.filter((row) => row.kind === "inspect-project");
    return {
      ready: bridge?.isReady?.() ?? null,
      accepted: bridge?.readAcceptedRevision?.() ?? null,
      pendingTopology: metrics?.pendingTopology?.() ?? null,
      pendingBridge: bridge?.readPendingTopology?.() ?? null,
      telemetry: bridge?.controller?.readTelemetry?.() ?? null,
      journal: bridge?.readJournal?.() ?? null,
      publication: bridge?.graphPort?.readPublication?.() ?? null,
      documentState: document.querySelector("#document-state")?.textContent ?? null,
      blocks: document.querySelectorAll("#live-signals [data-signal-body] .fl-network-block").length,
      inspectCount: inspects.length,
      lastInspect: inspects.at(-1) ?? null,
      checking: document.querySelector("#editor-status")?.dataset?.kind ?? null,
    };
  });
}

const server = await startServer({ host: "127.0.0.1", port: 0 });
const port = server.address().port;
const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await productionDraftContext(browser);
await installDraftObserve(context);
await installWorkerMessageProbe(context);
const draft = projectDraft03();
const page = await openDraftPage(context, port, draft);
await armDraftClock(page);
await page.evaluate(() => globalThis.__flWorkerTransportGate?.setHoldInspectProject?.(true));
await replaceNamedPort(page, "x", "red_1");
await advanceDraftClock(page, AUTOSAVE_MS);
await advanceDraftClock(page, HEAVY_DEBOUNCE_MS);
const beforeRelease = await readProbe(page);
await page.evaluate(() => {
  globalThis.__flWorkerTransportGate?.setHoldInspectProject?.(false);
  globalThis.__flWorkerTransportGate?.releaseHeld?.();
});
for (let i = 0; i < 40; i += 1) {
  await page.waitForTimeout(250);
  const probe = await readProbe(page);
  if (probe.ready === true) {
    console.log(JSON.stringify({ phase: "ready", tick: i, probe }, null, 2));
    break;
  }
  if (i === 5 || i === 15 || i === 39) {
    console.log(JSON.stringify({ phase: "poll", tick: i, probe }, null, 2));
  }
}
const after = await readProbe(page);
console.log(JSON.stringify({ beforeRelease, after }, null, 2));
await page.close();
await context.close();
await browser.close();
await new Promise((resolve) => server.close(resolve));