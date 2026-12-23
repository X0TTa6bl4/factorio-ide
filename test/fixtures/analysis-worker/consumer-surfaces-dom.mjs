/** Снимок DOM четырёх потребителей + journal наблюдения (__flConsumerObserve). */

function wireNamesFromAccepted(acceptedGraphKey) {
  if (!acceptedGraphKey) return [];
  try {
    const parsed = JSON.parse(acceptedGraphKey);
    if (Array.isArray(parsed?.uses)) {
      return parsed.uses.filter((name) => typeof name === "string" && /^red_/u.test(name));
    }
  } catch {
    // graphKey не JSON — fallback на подстроки
  }
  return [...acceptedGraphKey.matchAll(/red_\d+/gu)].map((m) => m[0]);
}

/** Имя сети из блоков панели, согласованное с accepted (не из textarea). */
export function resolvePanelWire(panel, acceptedGraphKey = "", textareaWire = "", acceptedToken = "") {
  const blockNames = (panel?.networks ?? []).map((n) => n.name);
  const fromBlocks = blockNames.filter((name) => /^red_/u.test(name));
  const blockSet = new Set(blockNames);
  const jumpNetworks = [...new Set((panel?.jumps ?? []).map((j) => j.network).filter(Boolean))];
  const acceptedHaystack = acceptedToken || acceptedGraphKey;
  const acceptedWires = wireNamesFromAccepted(acceptedGraphKey);
  if (
    textareaWire
    && acceptedHaystack.includes(textareaWire)
    && blockSet.has(textareaWire)
  ) {
    return textareaWire;
  }
  for (const name of acceptedWires) {
    if (blockSet.has(name)) return name;
  }
  for (const name of jumpNetworks) {
    if (blockSet.has(name)) return name;
  }
  return fromBlocks[0] ?? jumpNetworks[0] ?? acceptedWires[0] ?? "";
}

export function readConsumerDomSnapshot() {
  const area = document.querySelector("#document");
  const editor = area?.closest(".fl-editor");
  const paint = editor?.querySelector(".fl-editor__paint");
  const gutter = editor?.querySelector(".fl-editor__gutter");

  const textareaWireMatch = area?.value?.match(/red_output:\s*(red_\w+)/u);
  const textareaWire = textareaWireMatch?.[1] ?? "";

  const journal = globalThis.__flConsumerApplyJournal;
  const bridgeAccepted = window.__analysisEditorBridge?.readAcceptedRevision?.() ?? "";
  const bridgeGraphKey = bridgeAccepted.includes("\u0000")
    ? bridgeAccepted.slice(0, bridgeAccepted.indexOf("\u0000"))
    : bridgeAccepted;
  const graphKeyNow = bridgeGraphKey || "";
  const lastJournal = (consumer) => {
    if (!Array.isArray(journal)) return null;
    for (let index = journal.length - 1; index >= 0; index -= 1) {
      const row = journal[index];
      if (row?.consumer === consumer) return row;
    }
    return null;
  };
  const contentMark = (content) => {
    if (!content) return "";
    return `${content.kind ?? ""}|${content.itemsFingerprint ?? ""}|${content.documentState ?? content.summary ?? ""}`;
  };
  const journalDiagnostics = lastJournal("diagnostics");
  const journalPanel = lastJournal("panel");
  const journalIndex = lastJournal("index");
  const journalHints = lastJournal("hints");

  const kind = document.querySelector("#editor-status")?.dataset?.kind ?? "";
  const summary = document.querySelector("#document-state")?.textContent?.trim()
    ?? document.querySelector("#status-list")?.getAttribute("aria-label")?.trim()
    ?? "";
  const items = [...document.querySelectorAll("#diagnostics-list [data-notice]")].map((node) => ({
    code: node.dataset.code ?? "",
    field: node.dataset.field ?? "",
    binding: node.dataset.binding ?? "",
    text: node.querySelector("p:last-child")?.textContent?.trim() ?? "",
    noticeRevision: node.dataset.revision ?? "",
  }));

  const blocks = [
    ...document.querySelectorAll("#live-signals .fl-network-block[data-network]"),
  ];
  const networks = blocks.map((node) => ({
    name: node.dataset.network ?? "",
    scope: node.dataset.scope ?? "",
    id: node.dataset.networkId ?? "",
  }));
  const jumps = [...document.querySelectorAll("#live-signals button[data-connection-jump]")].map((btn) => ({
    network: btn.closest(".fl-network-block")?.dataset?.network ?? "",
    label: btn.textContent?.trim() ?? "",
  }));

  const panel = {
    networks,
    jumps,
    networkFingerprint: networks.map((n) => n.name).sort().join("|"),
  };
  const fromBlocks = networks.map((n) => n.name).filter((name) => /^red_/u.test(name));
  const jumpNetworks = [...new Set(jumps.map((j) => j.network).filter(Boolean))];
  let panelWire = "";
  for (const name of jumpNetworks) {
    if (fromBlocks.includes(name)) {
      panelWire = name;
      break;
    }
  }
  if (!panelWire) panelWire = fromBlocks[0] ?? jumpNetworks[0] ?? "";

  const builds = paint?.dataset?.builds ?? "";
  const constIndex = area?.value?.indexOf("Constant(") ?? -1;
  const constLine = constIndex >= 0 && area
    ? area.value.slice(0, constIndex).split("\n").length
    : 0;
  const lineHeight = area ? Number.parseFloat(getComputedStyle(area).lineHeight) || 22 : 22;
  const padTop = area ? Number.parseFloat(getComputedStyle(area).paddingTop) || 16 : 16;
  const gutterLineCount = gutter
    ? (Number(gutter.dataset.lineCount ?? 0) || gutter.textContent.split("\n").length)
    : 0;

  function badgeLineForNode(node) {
    const parentTop = node.parentElement?.offsetTop ?? node.offsetTop;
    let line = 0;
    if (gutter && area && lineHeight > 0) {
      const badgeMid = node.getBoundingClientRect().top + node.getBoundingClientRect().height / 2;
      const gutterRect = gutter.getBoundingClientRect();
      const yInContent = badgeMid - gutterRect.top + gutter.scrollTop - padTop;
      line = Math.max(1, Math.round(yInContent / lineHeight) + 1);
      if (gutterLineCount > 0 && line > gutterLineCount) line = 0;
    }
    if (!line && paint && lineHeight > 0) {
      line = Math.max(1, Math.round((parentTop - padTop) / lineHeight) + 1);
    }
    return line;
  }

  const badges = [...(paint?.querySelectorAll(".fl-combinator-index") ?? [])].map((node) => ({
    label: node.textContent?.trim() ?? "",
    top: Math.round(node.parentElement?.offsetTop ?? node.offsetTop),
    line: badgeLineForNode(node),
  }));
  const badgeOnConstant = badges.find((b) => b.line === constLine && constLine > 0)
    ?? badges.find((b) => b.line === constLine + 1)
    ?? badges[0]
    ?? null;

  const combinatorFingerprint = journalIndex?.content?.combinatorFingerprint
    ?? journalIndex?.content?.marksFingerprint
    ?? "";
  const tickText = document.querySelector("#tick-value")?.textContent ?? "";
  const running = Boolean(tickText && tickText !== "—");
  const usedMap = journalIndex?.content?.usedMap === true;
  const idleCombinatorFingerprint = combinatorFingerprint;
  const idleConstantLine = constLine;
  const idleConstantLabel = badgeOnConstant?.label ?? "";
  const domFingerprint = `${builds}|${badges.map((b) => `${b.line}:${b.label}@${b.top}`).join(",")}`;
  const domItemsFingerprint = items.map((i) => `${i.code}:${i.field}:${i.text}`).join("|");
  const domDiagnosticsMark = contentMark({
    kind,
    itemsFingerprint: domItemsFingerprint,
    documentState: summary,
  });
  const journalDiagnosticsMark = contentMark(journalDiagnostics?.content);
  const renderStatusMark = journalDiagnosticsMark;
  const panelJournalMark = journalPanel?.content?.networkFingerprint ?? "";
  const hintsJournalMark = journalHints?.content?.domOptionsFingerprint
    ?? journalHints?.content?.optionsFingerprint
    ?? "";

  const menu = document.querySelector("[data-suggest='caret']");
  const hintsOpen = Boolean(menu?.matches(":popover-open"));
  const options = hintsOpen
    ? [...menu.querySelectorAll(".fl-suggest__option")].map((node) => ({
      value: node.dataset.value ?? "",
      text: node.querySelector(".fl-wire-name, .fl-suggest__snippet, span:last-child")?.textContent?.trim()
        ?? node.textContent?.trim()
        ?? "",
    }))
    : [];
  const active = hintsOpen
    ? menu.querySelector("[data-active='true'], .fl-suggest__option[aria-selected='true']")
    : null;

  return {
    textareaWire,
    observedGraphKey: graphKeyNow,
    expectedWire: panelWire,
    journal: {
      diagnostics: journalDiagnostics,
      panel: journalPanel,
      index: journalIndex,
      hints: journalHints,
    },
    diagnostics: {
      kind,
      summary,
      items,
      itemFingerprint: items.map((i) => `${i.code}:${i.field}:${i.text}:${i.noticeRevision}`).join("|"),
      renderStatusMark,
      domDiagnosticsMark,
    },
    panel,
    index: {
      builds,
      wire: combinatorFingerprint,
      textareaWire,
      constLine,
      badges,
      badgeOnConstant: badgeOnConstant?.label ?? "",
      badgeOnConstantLine: badgeOnConstant?.line ?? 0,
      combinatorFingerprint,
      idleCombinatorFingerprint,
      idleConstantLine,
      idleConstantLabel,
      usedMap,
      running,
      domFingerprint,
      journalMark: `${combinatorFingerprint || idleCombinatorFingerprint}\u0000${domFingerprint}`,
      bindingFingerprint: `${panelWire}|${domFingerprint}`,
    },
    hints: hintsOpen
      ? {
        open: true,
        options,
        activeValue: active?.dataset.value ?? options[0]?.value ?? "",
        activeText: active?.textContent?.trim() ?? "",
        optionsFingerprint: options.slice(0, 12).map((o) => o.value).join("|"),
        journalMark: hintsJournalMark,
      }
      : {
        open: false,
        options: [],
        activeValue: "",
        activeText: "",
        optionsFingerprint: "",
        journalMark: "",
      },
  };
}