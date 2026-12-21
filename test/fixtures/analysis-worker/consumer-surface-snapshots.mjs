/** Захват и восстановление фрагментов DOM потребителей для CUT-02.01 негативов. */

export async function captureConsumerJournalSnapshot(page) {
  return page.evaluate(() => {
    const journal = globalThis.__flConsumerApplyJournal ?? [];
    const lastFor = (consumer) => {
      for (let index = journal.length - 1; index >= 0; index -= 1) {
        if (journal[index]?.consumer === consumer) return journal[index];
      }
      return null;
    };
    return {
      diagnostics: lastFor("diagnostics"),
      panel: lastFor("panel"),
      index: lastFor("index"),
      hints: lastFor("hints"),
    };
  });
}

export async function captureDomConsumerSnapshots(page) {
  const journal = await captureConsumerJournalSnapshot(page);
  const dom = await page.evaluate(() => {
    const live = document.querySelector("#live-signals");
    const paint = document.querySelector("#document")
      ?.closest(".fl-editor")
      ?.querySelector(".fl-editor__paint");
    const status = document.querySelector("#editor-status");
    const list = document.querySelector("#diagnostics-list");
    const menu = document.querySelector("[data-suggest='caret']");
    const hintsOpen = Boolean(menu?.matches(":popover-open"));
    return {
      panelHtml: live?.innerHTML ?? "",
      diagnostics: {
        kind: status?.dataset.kind ?? "",
        summary: document.querySelector("#document-state")?.textContent?.trim() ?? "",
        statusRevision: status?.dataset.revision ?? "",
        statusHidden: Boolean(status?.hidden),
        listHtml: list?.innerHTML ?? "",
      },
      index: {
        anchorHtml: [...(paint?.querySelectorAll(".fl-combinator-index") ?? [])]
          .map((badge) => badge.parentElement?.outerHTML ?? badge.outerHTML)
          .join(""),
        builds: paint?.dataset.builds ?? "",
      },
      hints: hintsOpen
        ? {
          options: [...menu.querySelectorAll(".fl-suggest__option")].map((node, index) => ({
            index,
            value: node.dataset.value ?? "",
            html: node.innerHTML,
            active: node.matches("[data-active='true'], [aria-selected='true']"),
          })),
        }
        : null,
    };
  });
  return { ...dom, journal };
}

export async function restoreDomConsumerFromSnapshot(page, consumer, snapshotA) {
  await page.evaluate(({ consumer: target, snap }) => {
    const journalEntry = snap.journal?.[target] ?? null;
    const restoreJournal = (entry) => {
      if (!globalThis.__flConsumerObserve) return;
      const journal = [...(globalThis.__flConsumerApplyJournal ?? [])];
      const cleared = journal.filter((row) => row.consumer !== target);
      if (entry) cleared.push(entry);
      globalThis.__flConsumerApplyJournal = cleared;
    };
    if (target === "panel") {
      const live = document.querySelector("#live-signals");
      if (live && snap.panelHtml) live.innerHTML = snap.panelHtml;
      restoreJournal(journalEntry);
      return;
    }
    if (target === "diagnostics") {
      const status = document.querySelector("#editor-status");
      const list = document.querySelector("#diagnostics-list");
      const docState = document.querySelector("#document-state");
      const d = snap.diagnostics ?? {};
      if (status) {
        status.dataset.kind = d.kind ?? status.dataset.kind;
        status.dataset.revision = d.statusRevision ?? "";
        status.hidden = d.statusHidden ?? false;
      }
      if (docState && typeof d.summary === "string") docState.textContent = d.summary;
      if (list && typeof d.listHtml === "string") list.innerHTML = d.listHtml;
      restoreJournal(journalEntry);
      return;
    }
    if (target === "index") {
      const paint = document.querySelector("#document")
        ?.closest(".fl-editor")
        ?.querySelector(".fl-editor__paint");
      if (!paint) return;
      for (const badge of [...paint.querySelectorAll(".fl-combinator-index")]) {
        const anchor = badge.parentElement;
        if (anchor?.querySelector(".fl-combinator-index")) anchor.remove();
      }
      if (snap.index?.builds) paint.dataset.builds = snap.index.builds;
      if (snap.index?.anchorHtml) {
        const holder = document.createElement("span");
        holder.innerHTML = snap.index.anchorHtml;
        for (const child of [...holder.children]) {
          paint.append(child);
        }
      }
      restoreJournal(journalEntry);
      return;
    }
    if (target === "hints") {
      const menu = document.querySelector("[data-suggest='caret']");
      const hints = snap.hints;
      if (!menu || !hints?.options?.length) return;
      const nodes = [...menu.querySelectorAll(".fl-suggest__option")];
      for (const row of hints.options) {
        const node = nodes[row.index];
        if (!node) continue;
        node.dataset.value = row.value;
        node.innerHTML = row.html;
        if (row.active) {
          node.setAttribute("data-active", "true");
          node.setAttribute("aria-selected", "true");
        } else {
          node.removeAttribute("data-active");
          node.removeAttribute("aria-selected");
        }
      }
      restoreJournal(journalEntry);
    }
  }, { consumer, snap: snapshotA });
}

export function baselineBFromSurfaces(surfaces) {
  return {
    wire: surfaces.expectedWire ?? surfaces.index?.wire ?? "",
    accepted: surfaces.accepted ?? "",
    acceptedGraphKey: surfaces.acceptedGraphKey ?? "",
    diagnosticsMark: surfaces.diagnostics?.renderStatusMark ?? "",
    domDiagnosticsMark: surfaces.diagnostics?.domDiagnosticsMark ?? "",
    panelMark: surfaces.panel?.networkFingerprint ?? "",
    panelJournalMark: surfaces.journal?.panel?.content?.networkFingerprint
      ?? surfaces.panel?.networkFingerprint
      ?? "",
    indexJournalMark: surfaces.index?.journalMark ?? "",
    hintsMark: surfaces.hints?.optionsFingerprint ?? "",
    hintsDomMark: surfaces.hints?.optionsFingerprint ?? "",
  };
}