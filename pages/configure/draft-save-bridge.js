/** Упаковка черновика в Worker, recovery и pagehide (0009 BG-DRAFT). */

import { findTreeNode } from "../../src/project-sections.js";
import { applyNetworkOwnersFromPlan } from "../../src/section-compile.js";
import { DRAFT_SNAPSHOT_NOT_READY, packWorkbenchDraft } from "../../src/draft-store.js";

export { DRAFT_SNAPSHOT_NOT_READY };

/** Наложить :recovery на seed до инициализации редактора (BG-DRAFT.05г). */
export function mergeRecoveryIntoSeed(seed, { draft, readStorageRevision }) {
  const raw = draft.readRecoveryRaw?.();
  if (!raw || !seed) return seed;
  let record;
  try {
    record = JSON.parse(String(raw));
  } catch {
    return seed;
  }
  const base = record.baseRevision ?? record.baseDraftRevision ?? null;
  const loadedRevision = (
    typeof readStorageRevision === "function"
      ? readStorageRevision()
      : draft.savedRevision?.()
  );
  if (base == null || loadedRevision == null || String(base) !== String(loadedRevision)) {
    return seed;
  }
  if (record.crossTabRecovery) {
    return seed;
  }
  const sectionId = record.sectionId ?? record.activeSection ?? record.active;
  const scheme = String(record.scheme ?? record.sectionScheme ?? record.text ?? "");
  if (!scheme || !sectionId) return seed;
  const tree = structuredClone(seed.tree ?? []);
  const node = findTreeNode(tree, sectionId);
  if (node) node.scheme = scheme;
  return {
    ...seed,
    scheme: sectionId === seed.active ? scheme : seed.scheme,
    tree,
  };
}

export function createWorkbenchDraftSaveBridge({
  draft,
  configAnalysis,
  readSnapshot,
  readEditorRevision,
  manySections,
  readSavedRevision,
  readStorageRevision,
  hasIncompleteScheme,
  syncBeforePagehide,
}) {
  let confirmedOwnerTree = null;
  let packInFlight = false;
  let lastPacked = null;
  let pagehideFlushActive = false;

  function rememberConfirmedTree(tree) {
    if (!Array.isArray(tree)) return;
    confirmedOwnerTree = structuredClone(tree);
  }

  function snapshotForPackaging(base) {
    const snap = base ?? readSnapshot();
    if (!manySections(snap) || !confirmedOwnerTree) return snap;
    const tree = structuredClone(confirmedOwnerTree);
    const liveNode = findTreeNode(snap.tree, snap.active);
    const node = findTreeNode(tree, snap.active);
    if (node && liveNode) {
      node.scheme = liveNode.scheme;
      if (liveNode.book) node.book = structuredClone(liveNode.book);
    }
    return { ...snap, tree };
  }

  async function packager(_pendingSnapshot) {
    const inputRevision = readEditorRevision();
    const payload = snapshotForPackaging(readSnapshot());
    if (typeof globalThis !== "undefined") {
      const trace = globalThis.__flDraftPackTrace ?? (globalThis.__flDraftPackTrace = []);
      trace.push({
        at: Date.now(),
        phase: "packager",
        held: draft.isHeld?.() ?? null,
        inputRevision,
      });
    }
    packInFlight = true;
    try {
      if (configAnalysis?.active) {
        const message = await configAnalysis.packDraft({
          revision: inputRevision,
          snapshot: payload,
        });
        const packed = message?.draft?.snapshot ?? null;
        if (!packed) return { ok: false, code: "invalid" };
        lastPacked = { revision: inputRevision, snapshot: packed };
        return { ok: true, snapshot: packed };
      }
      const { packWorkbenchDraft } = await import("../../src/draft-store.js");
      const packed = packWorkbenchDraft(payload);
      if (!packed) return { ok: false, code: "invalid" };
      lastPacked = { revision: inputRevision, snapshot: packed };
      return { ok: true, snapshot: packed };
    } finally {
      packInFlight = false;
    }
  }

  function applyOwnersFromInspection(snapshot, inspected) {
    if (!snapshot || !inspected?.plan) return snapshot;
    applyNetworkOwnersFromPlan(snapshot, inspected.plan);
    rememberConfirmedTree(snapshot.tree);
    return snapshot;
  }

  function syncLastPacked() {
    const revision = readEditorRevision();
    const payload = snapshotForPackaging(readSnapshot());
    const packed = packWorkbenchDraft(payload);
    if (packed) lastPacked = { revision, snapshot: packed };
  }

  function snapshotReadyForExport() {
    if (packInFlight) return false;
    if (!lastPacked?.snapshot) return false;
    const revision = readEditorRevision();
    return String(lastPacked.revision) === String(revision);
  }

  function packagingReadyForPagehide() {
    if (packInFlight) return false;
    const revision = readEditorRevision();
    if (!lastPacked?.snapshot) return false;
    return String(lastPacked.revision) === String(revision);
  }

  function isPagehideFlushActive() {
    return pagehideFlushActive;
  }

  function writeRecoveryOnPagehide({
    baseRevision,
    baseDraftRevision,
    crossTabRecovery,
    sectionId,
    inputRevision,
    scheme,
  }) {
    const recoveryBody = {
      baseRevision,
      baseDraftRevision,
      crossTabRecovery,
      sectionId,
      activeSection: sectionId,
      inputRevision,
      r: inputRevision,
      scheme,
      sectionScheme: scheme,
      text: scheme,
    };
    const written = draft.writeRecovery(recoveryBody);
    if (!written.ok) return { ok: false, code: "unavailable" };
    return { ok: false, code: "recovery" };
  }

  function flushPagehide() {
    pagehideFlushActive = true;
    try {
    syncBeforePagehide?.();
    const packagingReady = packagingReadyForPagehide();
    const inputRevision = readEditorRevision();
    const baseRevision = readSavedRevision();
    const snap = readSnapshot();
    const scheme = snap?.scheme ?? "";

    const recoveryRaw = draft.readRecoveryRaw?.();
    if (recoveryRaw) {
      try {
        const record = JSON.parse(String(recoveryRaw));
        const r = record.inputRevision ?? record.r ?? null;
        if (r != null && String(r) === String(inputRevision)) {
          return { ok: false, code: "recovery" };
        }
      } catch {
        /* recovery битая — пробуем обычный путь */
      }
    }

    const storageRevision = typeof readStorageRevision === "function"
      ? readStorageRevision()
      : readSavedRevision();
    const sessionRevision = readSavedRevision();
    const storageDiverged = storageRevision != null
      && sessionRevision != null
      && String(storageRevision) !== String(sessionRevision);

    if (typeof hasIncompleteScheme === "function" && hasIncompleteScheme()) {
      return writeRecoveryOnPagehide({
        baseRevision: storageRevision ?? sessionRevision,
        baseDraftRevision: storageRevision ?? sessionRevision,
        crossTabRecovery: storageDiverged,
        sectionId: snap?.active ?? null,
        inputRevision,
        scheme,
      });
    }

    const savedSnapEarly = draft.savedSnapshot?.();
    const livePackedEarly = snapshotForPackaging(snap);
    const incomplete = typeof hasIncompleteScheme === "function" && hasIncompleteScheme();
    if (
      !packagingReady
      && (savedSnapEarly == null || scheme !== savedSnapEarly.scheme)
    ) {
      return writeRecoveryOnPagehide({
        baseRevision: storageRevision ?? sessionRevision,
        baseDraftRevision: storageRevision ?? sessionRevision,
        crossTabRecovery: storageDiverged,
        sectionId: snap?.active ?? null,
        inputRevision,
        scheme,
      });
    }
    if (
      savedSnapEarly
      && scheme === savedSnapEarly.scheme
      && !incomplete
      && !storageDiverged
    ) {
      return {
        ok: true,
        code: "ok",
        revision: storageRevision ?? sessionRevision,
        snapshot: savedSnapEarly,
      };
    }

    if (
      lastPacked?.snapshot
      && String(lastPacked.revision) === String(inputRevision)
    ) {
      const livePacked = snapshotForPackaging(snap);
      const savedSnap = draft.savedSnapshot?.();
      if (savedSnap && draft.same?.(lastPacked.snapshot, savedSnap)) {
        return {
          ok: true,
          code: "ok",
          revision: storageRevision ?? draft.savedRevision(),
          snapshot: lastPacked.snapshot,
        };
      }
      if (storageDiverged) {
        const recoveryBody = {
          baseRevision: storageRevision,
          baseDraftRevision: storageRevision,
          crossTabRecovery: true,
          sectionId: snap?.active ?? null,
          activeSection: snap?.active ?? null,
          inputRevision,
          r: inputRevision,
          scheme,
          sectionScheme: scheme,
          text: scheme,
        };
        const written = draft.writeRecovery(recoveryBody);
        if (!written.ok) return { ok: false, code: "unavailable" };
        return { ok: false, code: "recovery" };
      }
      if (
        livePacked
        && !draft.same?.(lastPacked.snapshot, livePacked)
      ) {
        return writeRecoveryOnPagehide({
          baseRevision: storageRevision ?? sessionRevision,
          baseDraftRevision: storageRevision ?? sessionRevision,
          crossTabRecovery: storageDiverged,
          sectionId: snap?.active ?? null,
          inputRevision,
          scheme,
        });
      }
      if (savedSnap && draft.same?.(livePacked ?? lastPacked.snapshot, savedSnap)) {
        return {
          ok: true,
          code: "ok",
          revision: storageRevision ?? draft.savedRevision(),
          snapshot: savedSnap,
        };
      }
      if (!packagingReady) {
        return writeRecoveryOnPagehide({
          baseRevision: storageRevision ?? sessionRevision,
          baseDraftRevision: storageRevision ?? sessionRevision,
          crossTabRecovery: storageDiverged,
          sectionId: snap?.active ?? null,
          inputRevision,
          scheme,
        });
      }
      return draft.writeNow(lastPacked.snapshot, { prepacked: true });
    }

    return writeRecoveryOnPagehide({
      baseRevision: storageRevision ?? sessionRevision ?? baseRevision,
      baseDraftRevision: storageRevision ?? sessionRevision ?? baseRevision,
      crossTabRecovery: storageDiverged,
      sectionId: snap?.active ?? null,
      inputRevision,
      scheme,
    });
    } finally {
      pagehideFlushActive = false;
    }
  }

  function tryApplyRecoveryOnLoad(loaded) {
    const raw = draft.readRecoveryRaw?.();
    if (!raw) return { snapshot: loaded, kind: "ok" };
    let record;
    try {
      record = JSON.parse(String(raw));
    } catch {
      return { snapshot: loaded, kind: "ok" };
    }
    const base = record.baseRevision ?? record.baseDraftRevision ?? null;
    const loadedRevision = (
      typeof readStorageRevision === "function"
        ? readStorageRevision()
        : (loaded?.revision ?? readSavedRevision())
    );
    if (base != null && loadedRevision != null && String(base) !== String(loadedRevision)) {
      return { kind: "recovery-conflict", record, snapshot: loaded };
    }
    const sectionId = record.sectionId ?? record.activeSection ?? record.active;
    const scheme = record.scheme ?? record.sectionScheme ?? record.text ?? "";
    if (!scheme || !sectionId) return { snapshot: loaded, kind: "ok" };
    if (
      record.crossTabRecovery
      && String(loaded.scheme ?? "") !== String(scheme)
    ) {
      return { kind: "recovery-conflict", record, snapshot: loaded };
    }
    const tree = structuredClone(loaded.tree ?? []);
    const node = findTreeNode(tree, sectionId);
    if (node) node.scheme = scheme;
    return {
      kind: "ok",
      snapshot: {
        ...loaded,
        scheme: sectionId === loaded.active ? scheme : loaded.scheme,
        tree,
      },
    };
  }

  return {
    packager,
    rememberConfirmedTree,
    applyOwnersFromInspection,
    snapshotReadyForExport,
    flushPagehide,
    isPagehideFlushActive,
    tryApplyRecoveryOnLoad,
    syncLastPacked,
    readLastPacked: () => lastPacked,
  };
}