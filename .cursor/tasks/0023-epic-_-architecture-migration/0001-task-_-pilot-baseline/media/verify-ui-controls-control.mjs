#!/usr/bin/env node
/** BASE-02.02, BASE-02.03, BASE-02.05: ten-by-ten, scale-1000, invalidRepeatRuns из control-журнала. */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  validateScaleJournal,
  validateTenByTenJournal,
  validateInvalidRepeatEntry,
  validateInvalidRepeatObservation,
  creditSampleFromMeasurement,
} from "./baseline-protocol-validation.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const CONTROL = "baseline-performance-protocol-control.json";

const INVALID_CASES = [
  "missing-port",
  "unchanged-tick",
  "zero-channels-changed",
  "two-channels-changed",
  "publication-timeout",
  "step-click-blocked",
];

function auditTenByTen(payload) {
  const failures = [];
  const rows = (payload?.visibleChangeJournal ?? []).filter(
    (r) => r.label === "ten-by-ten-one-network" && r.composition,
  );
  for (const width of [390, 1440]) {
    const row = rows.find((r) => r.width === width);
    if (!row) {
      failures.push(`ten-by-ten @${width}: нет composition`);
      continue;
    }
    const comp = row.composition ?? {};
    if (comp.connectionCount !== 10) failures.push(`ten-by-ten @${width}: connectionCount=${comp.connectionCount}`);
    if (comp.signalCount !== 10) failures.push(`ten-by-ten @${width}: signalCount=${comp.signalCount}`);
    if (!comp.networkKey) failures.push(`ten-by-ten @${width}: нет networkKey`);
    if (!comp.signalKeyDom) failures.push(`ten-by-ten @${width}: нет signalKeyDom`);
    if (row.expandLinksMs?.ms == null) failures.push(`ten-by-ten @${width}: нет expandLinksMs.ms`);
    if (row.expandSignalMs?.ms == null) failures.push(`ten-by-ten @${width}: нет expandSignalMs.ms`);
    const v = validateTenByTenJournal(row);
    if (!v.valid) failures.push(`ten-by-ten @${width}: ${v.reasons.join("; ")}`);
  }
  return { failures, rows };
}

function auditScale(payload) {
  const failures = [];
  const rows = (payload?.visibleChangeJournal ?? []).filter((r) => r.label === "scale-1000-network-keys");
  if (rows.length < 2) {
    failures.push("scale: нет scale-1000-network-keys на 390 и 1440");
    return { failures, row: null };
  }
  for (const width of [390, 1440]) {
    const row = rows.find((r) => r.width === width);
    if (!row) {
      failures.push(`scale: нет образца @${width}`);
      continue;
    }
    if (row.targetNetwork !== "green_1000") failures.push(`scale @${width}: targetNetwork=${row.targetNetwork}`);
    if (row.targetChannelDom == null) failures.push(`scale @${width}: нет targetChannelDom`);
    if (row.observerThroughApply !== true) failures.push(`scale @${width}: MutationObserver не активен до применения`);
    if (!Array.isArray(row.domMutations) || row.domMutations.length < 1) failures.push(`scale @${width}: пустой domMutations`);
    if (row.domMutationCount !== row.domMutations.length) {
      failures.push(`scale @${width}: domMutationCount=${row.domMutationCount} ≠ length=${row.domMutations.length}`);
    }
    if (!row.valuesSnapshotBefore || !row.valuesSnapshotAfter) failures.push(`scale @${width}: нет valuesSnapshot до/после`);
    const v = validateScaleJournal(row);
    if (!v.valid) failures.push(`scale @${width}: ${v.reasons.join("; ")}`);
  }
  return { failures, row: rows.find((r) => r.width === 1440) ?? rows[0] };
}

function auditInvalidRepeats(payload) {
  const failures = [];
  const runs = payload?.invalidRepeatRuns ?? [];
  const byCase = Object.fromEntries(runs.map((r) => [r.case, r]));
  for (const name of INVALID_CASES) {
    const row = byCase[name];
    if (!row) {
      failures.push(`invalidRepeat: нет ${name}`);
      continue;
    }
    const entry = validateInvalidRepeatEntry(row);
    if (!entry.ok) failures.push(`invalidRepeat ${name}: ${entry.reason}`);
    const obs = validateInvalidRepeatObservation(row);
    if (!obs.ok) failures.push(`invalidRepeat ${name} observation: ${obs.reason}`);
    if (!row.reason || String(row.reason).length < 8) failures.push(`invalidRepeat ${name}: короткая причина`);
  }
  if (!payload.creditExclusionPolicy?.includes("invalidRepeatRuns")) {
    failures.push("нет политики исключения invalidRepeatRuns из credit");
  }
  return { failures, runs };
}

function audit(payload) {
  const failures = [];
  failures.push(...auditTenByTen(payload).failures);
  failures.push(...auditScale(payload).failures);
  failures.push(...auditInvalidRepeats(payload).failures);
  if (payload.runContext !== "isolated-snapshot/tree") {
    failures.push(`runContext=${payload.runContext ?? "?"}, нужен isolated-snapshot/tree`);
  }
  return failures;
}

const payload = JSON.parse(readFileSync(path.join(here, CONTROL), "utf8"));
const failures = audit(payload);
const uiControlsGreen = failures.length === 0;

const hiddenSignal = JSON.parse(JSON.stringify(payload));
const hideRow = hiddenSignal.visibleChangeJournal.find(
  (r) => r.label === "ten-by-ten-one-network" && r.width === 390 && r.composition,
);
if (hideRow) {
  hideRow.expandSignalMs.listVisible = false;
  hideRow.expandSignalMs.ok = true;
}
const detectsHiddenSignalExpand = uiControlsGreen && audit(hiddenSignal).some((f) => f.includes("сигнала") || f.includes("раскрытие"));

const flatScale = JSON.parse(JSON.stringify(payload));
const scaleRow = flatScale.visibleChangeJournal.find((r) => r.label === "scale-1000-network-keys" && r.width === 1440);
if (scaleRow) {
  scaleRow.tickAfterStep = scaleRow.tickBefore;
  scaleRow.scaleValidation = { valid: true, reasons: [] };
}
const detectsUnchangedTickScale = uiControlsGreen && audit(flatScale).some((f) => f.includes("тик не изменился"));

const scale1440Row = (payload.visibleChangeJournal ?? []).find(
  (r) => r.label === "scale-1000-network-keys" && r.width === 1440,
);
const staleScaleCredit = scale1440Row
  ? creditSampleFromMeasurement({
    ...scale1440Row,
    tickAfterStep: scale1440Row.tickBefore,
    scaleValidation: { valid: true, reasons: [] },
  }, "scale-1000-network-keys")
  : null;
const detectsStaleScaleValidationCredit = uiControlsGreen
  && staleScaleCredit?.included !== true;

const twoNet = JSON.parse(JSON.stringify(payload));
const twoRow = twoNet.visibleChangeJournal.find((r) => r.label === "scale-1000-network-keys" && r.width === 1440);
if (twoRow) {
  twoRow.changedNetworkCount = 2;
  twoRow.changedNetworks = ["green_1", "green_2"];
  twoRow.scaleValidation = { valid: true, reasons: [] };
}
const detectsTwoNetworksChanged = uiControlsGreen && audit(twoNet).some((f) => f.includes("changedNetworkCount=2"));

const emptyObs = JSON.parse(JSON.stringify(payload));
const emptyObsRow = emptyObs.visibleChangeJournal.find((r) => r.label === "scale-1000-network-keys" && r.width === 1440);
if (emptyObsRow) {
  emptyObsRow.domMutationCount = 0;
  emptyObsRow.domMutations = [];
  emptyObsRow.observerThroughApply = false;
}
const detectsEmptyDomMutations = uiControlsGreen && audit(emptyObs).some((f) =>
  f.includes("domMutations") || f.includes("DOM-мутац") || f.includes("MutationObserver"));

const badComposition = JSON.parse(JSON.stringify(payload));
const badCompRow = badComposition.visibleChangeJournal.find(
  (r) => r.label === "ten-by-ten-one-network" && r.width === 390 && r.composition,
);
if (badCompRow?.composition) {
  badCompRow.composition.connectionCount = 9;
  badCompRow.composition.signalCount = 9;
}
const detectsBadComposition = uiControlsGreen && audit(badComposition).some((f) => f.includes("connectionCount=9"));

const badCompositionCredit = badCompRow
  ? creditSampleFromMeasurement(badCompRow, "ten-by-ten-one-network")
  : null;
const detectsBadCompositionCredit = uiControlsGreen && badCompositionCredit?.included !== true;

const tenCreditRow = (payload.visibleChangeJournal ?? []).find(
  (r) => r.label === "ten-by-ten-one-network" && r.width === 390 && r.composition,
);
const missingCompositionCredit = tenCreditRow
  ? creditSampleFromMeasurement({
    expandLinksMs: tenCreditRow.expandLinksMs,
    expandSignalMs: tenCreditRow.expandSignalMs,
    compositionOk: false,
    connectionCount: 9,
    signalCount: 9,
  }, "ten-by-ten-one-network")
  : null;
const detectsMissingCompositionCredit = uiControlsGreen && missingCompositionCredit?.included !== true;

const truncatedMutations = JSON.parse(JSON.stringify(payload));
const truncatedRow = truncatedMutations.visibleChangeJournal.find((r) => r.label === "scale-1000-network-keys" && r.width === 1440);
if (truncatedRow?.domMutations?.length) {
  truncatedRow.domMutationCount = truncatedRow.domMutations.length + 100;
  truncatedRow.domMutationsTruncated = true;
}
const detectsTruncatedDomMutations = uiControlsGreen && audit(truncatedMutations).some((f) => f.includes("≠") || f.includes("усечён"));

const acceptedInvalid = JSON.parse(JSON.stringify(payload));
const missTampered = acceptedInvalid.invalidRepeatRuns?.find((r) => r.case === "missing-port");
if (missTampered) {
  missTampered.valid = true;
  missTampered.portRejected = false;
  missTampered.badNetworkLinks = 1;
}
const detectsAcceptedInvalidRepeat = uiControlsGreen && audit(acceptedInvalid).length > 0;

const timedOutGone = JSON.parse(JSON.stringify(payload));
const toutTampered = timedOutGone.invalidRepeatRuns?.find((r) => r.case === "publication-timeout");
if (toutTampered) toutTampered.timedOut = false;
const detectsMissingTimeout = uiControlsGreen
  && audit(timedOutGone).some((f) => f.includes("publication-timeout"));

const tamperCases = {
  detectsHiddenSignalExpand,
  detectsBadComposition,
  detectsBadCompositionCredit,
  detectsMissingCompositionCredit,
  detectsUnchangedTickScale,
  detectsTruncatedDomMutations,
  detectsStaleScaleValidationCredit,
  detectsTwoNetworksChanged,
  detectsEmptyDomMutations,
  detectsAcceptedInvalidRepeat,
  detectsMissingTimeout,
};

const redOk = Object.values(tamperCases).every(Boolean);

const out = {
  capturedAt: new Date().toISOString(),
  criteria: ["BASE-02.02", "BASE-02.03", "BASE-02.05"],
  controlCapturedAt: payload.capturedAt ?? null,
  runContext: payload.runContext ?? null,
  invalidCaseCount: INVALID_CASES.length,
  uiControlsGreen,
  failures,
  tamperCases,
  tenByTen: [390, 1440].map((width) => {
    const row = (payload.visibleChangeJournal ?? []).find(
      (r) => r.label === "ten-by-ten-one-network" && r.width === width && r.composition,
    );
    return {
      width,
      networkKey: row?.composition?.networkKey ?? null,
      signalKeyDom: row?.composition?.signalKeyDom ?? null,
      expandLinksMs: row?.expandLinksMs?.ms ?? null,
      expandSignalMs: row?.expandSignalMs?.ms ?? null,
    };
  }),
  scale1440: {
    networkKeyCount: (payload.visibleChangeJournal ?? []).find((r) => r.label === "scale-1000-network-keys")?.networkKeyCount ?? null,
    tickBefore: (payload.visibleChangeJournal ?? []).find((r) => r.label === "scale-1000-network-keys")?.tickBefore ?? null,
    tickAfterStep: (payload.visibleChangeJournal ?? []).find((r) => r.label === "scale-1000-network-keys")?.tickAfterStep ?? null,
    targetNetwork: "green_1000",
    portValueBefore: (payload.visibleChangeJournal ?? []).find((r) => r.label === "scale-1000-network-keys")?.portValueBefore ?? null,
    portValueAfter: (payload.visibleChangeJournal ?? []).find((r) => r.label === "scale-1000-network-keys")?.portValueAfter ?? null,
    observerThroughApply: (payload.visibleChangeJournal ?? []).find((r) => r.label === "scale-1000-network-keys")?.observerThroughApply ?? null,
    domMutationCount: (payload.visibleChangeJournal ?? []).find((r) => r.label === "scale-1000-network-keys")?.domMutationCount ?? null,
    domMutationsLength: (payload.visibleChangeJournal ?? []).find((r) => r.label === "scale-1000-network-keys")?.domMutations?.length ?? null,
  },
  invalidRepeatSummaries: INVALID_CASES.map((name) => {
    const row = (payload.invalidRepeatRuns ?? []).find((r) => r.case === name);
    return { case: name, valid: row?.valid ?? null, reason: row?.reason ?? null };
  }),
};

writeFileSync(path.join(here, "verify-ui-controls-control.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify({ uiControlsGreen, redOk, ...tamperCases }));

process.exit(uiControlsGreen && redOk ? 0 : 1);