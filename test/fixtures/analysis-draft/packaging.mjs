/** Наблюдение упаковки черновика в Worker (BG-DRAFT, DRAFT-PACK). */

import assert from "node:assert/strict";
import { draftStorageKey } from "./draft-storage-key.mjs";
import { CONFIGURE_PATH, DRAFT_PACKAGING_KIND, DRAFT_SNAPSHOT_NOT_READY } from "./expected.mjs";
import { readDraftObserve, readStoredDraft } from "./observe.mjs";

export async function readPackagingOutbound(page) {
  return page.evaluate((kind) => (
    (globalThis.__flWorkerMessageProbe?.outbound ?? []).filter((row) => row.kind === kind)
  ), DRAFT_PACKAGING_KIND);
}

export async function waitForPackagingOutbound(page, timeoutMs = 20_000) {
  await page.waitForFunction((kind) => (
    (globalThis.__flWorkerMessageProbe?.outbound ?? []).some((row) => row.kind === kind)
  ), DRAFT_PACKAGING_KIND, { timeout: timeoutMs });
  return readPackagingOutbound(page);
}

export async function waitForPackagingInbound(page, requestId, timeoutMs = 20_000) {
  await page.waitForFunction(({ id }) => {
    const inbound = globalThis.__flWorkerMessageProbe?.inbound ?? [];
    return inbound.some((row) => row.id === id && row.kind === "result" && !row.inspected && !row.checked);
  }, { id: requestId }, { timeout: timeoutMs });
  return page.evaluate(({ id }) => {
    const inbound = globalThis.__flWorkerMessageProbe?.inbound ?? [];
    return inbound.filter((row) => row.id === id).at(-1) ?? null;
  }, { id: requestId });
}

export function assertPackagingRevision(outboundRow, expectedRevision, label = "упаковка") {
  assert.ok(outboundRow, `${label}: нет исходящей команды ${DRAFT_PACKAGING_KIND}`);
  assert.ok(expectedRevision != null && expectedRevision !== "", `${label}: не задана r ввода`);
  const revision = outboundRow.revision ?? null;
  assert.ok(revision != null && revision !== "", `${label}: outbound без r: ${JSON.stringify(outboundRow)}`);
  assert.equal(String(revision), String(expectedRevision), `${label}: r outbound не совпала с вводом`);
}

export async function waitForFullSlotCommit(page, {
  pathname = CONFIGURE_PATH,
  scheme = null,
  minRevision = null,
  timeoutMs = 30_000,
} = {}) {
  const key = draftStorageKey(pathname);
  await page.waitForFunction(({ storageKey, expectedScheme, minRev }) => {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    try {
      const body = JSON.parse(raw);
      if (expectedScheme != null && body.scheme !== expectedScheme) return false;
      if (minRev != null && (body.revision ?? 0) < minRev) return false;
      return true;
    } catch {
      return false;
    }
  }, { storageKey: key, expectedScheme: scheme, minRev: minRevision }, { timeout: timeoutMs });
  return readStoredDraft(page, pathname);
}

export async function assertFullSlotUnchangedWhileHeld(page, baseline, label = "hold упаковки") {
  const current = await readStoredDraft(page);
  assert.equal(current?.scheme, baseline?.scheme, `${label}: текст полного слота изменился`);
  assert.equal(current?.revision, baseline?.revision, `${label}: v полного слота изменилась`);
}

export async function assertReportNotConfirmedForRevision(page, inputRevision, label = "reportDraft") {
  const observe = await readDraftObserve(page);
  const reports = observe?.reportDraftCalls ?? [];
  const confirmed = reports.filter((row) => row?.ok === true && row?.scheme != null);
  for (const row of confirmed) {
    const attempts = observe?.writeAttempts ?? [];
    const linked = attempts.find((item) => item.schemeAfter === row.scheme);
    if (linked?.r != null && String(linked.r) === String(inputRevision)) {
      throw new Error(`${label}: report уже подтвердил r=${inputRevision}`);
    }
  }
}

export async function waitForInboundPackagingSameRevision(page, outboundRow, timeoutMs = 20_000) {
  const requestId = outboundRow?.id ?? null;
  assert.ok(requestId, "нет id запроса упаковки");
  const inbound = await waitForPackagingInbound(page, requestId, timeoutMs);
  assert.ok(inbound, "нет inbound упаковки");
  if (outboundRow.revision != null && inbound.revision != null) {
    assert.equal(String(inbound.revision), String(outboundRow.revision), "inbound упаковки: та же r");
  }
  return inbound;
}

export function assertRecoveryRecord(record, {
  baseRevision,
  activeSection = "s1",
  inputRevision,
  schemeFragment,
  label = "recovery",
}) {
  assert.ok(record && !record.corrupt, `${label}: запись отсутствует или битая`);
  const base = record.baseDraftRevision ?? record.baseRevision ?? record.baseV ?? record.draftRevision;
  assert.equal(base, baseRevision, `${label}: базовая v`);
  const section = record.sectionId ?? record.activeSectionId ?? record.active;
  assert.equal(section, activeSection, `${label}: раздел`);
  const r = record.inputRevision ?? record.r ?? record.editorRevision;
  assert.ok(inputRevision != null && inputRevision !== "", `${label}: ожидали r ввода в тесте`);
  assert.equal(String(r), String(inputRevision), `${label}: r в записи`);
  const text = String(record.scheme ?? record.sectionScheme ?? record.text ?? "");
  assert.match(text, schemeFragment, `${label}: текст раздела`);
}

export async function clickDraftExport(page) {
  await page.locator("[data-topbar-menu] summary").click();
  const downloadPromise = page.waitForEvent("download", { timeout: 3_000 }).catch(() => null);
  await page.locator("[data-draft-export]").click();
  return downloadPromise;
}

export async function readVisibleDraftNote(page) {
  return page.evaluate(() => {
    const note = document.querySelector("[data-draft-note]");
    if (!note) return { present: false, visible: false, text: "" };
    const style = window.getComputedStyle(note);
    const visible = !note.hidden
      && style.display !== "none"
      && style.visibility !== "hidden"
      && note.getClientRects().length > 0;
    return {
      present: true,
      visible,
      text: String(note.textContent ?? "").trim(),
    };
  });
}

export function assertDraftSnapshotNotReadyNote(note, label = "экспорт") {
  assert.equal(note?.visible, true, `${label}: видимое сообщение о неготовом снимке`);
  assert.match(
    note?.text ?? "",
    new RegExp(`^${DRAFT_SNAPSHOT_NOT_READY}\\.?$`, "u"),
    `${label}: ожидалось «${DRAFT_SNAPSHOT_NOT_READY}», получено «${note?.text ?? ""}»`,
  );
}

export async function readDownloadUtf8(download) {
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

export function parseExportedDraftFile(text, label = "экспорт") {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${label}: файл не JSON (${error.message})`);
  }
  assert.equal(parsed?.format, "f-logic-draft", `${label}: формат f-logic-draft`);
  return parsed;
}

export function treeSectionScheme(parsed, sectionId) {
  const node = (parsed?.tree ?? []).find((row) => row?.id === sectionId);
  return node?.scheme ?? null;
}