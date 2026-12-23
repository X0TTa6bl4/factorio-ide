import { annotateChannels } from "../../src/channel-view.js";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import { DRAFT_NOTICE, LEGACY_DRAFT_KEY, createDraftSession } from "../../src/draft-store.js";
import { browserDraftAccess, openBrowserStorage, removeLegacySessionDraft } from "../browser-storage.js";
import { pristineScenario, standScenario } from "./defaults.js";
import { LEAVE_DRAFT_MESSAGE, showAppConfirm } from "../../ui/scripts/app-dialog.js";
import { browserSession, mountTopbarMenu } from "../topbar-menu.js";
import { mountEventSession } from "./session-ui.js";

const stand = createDraftSession({
  ...browserDraftAccess(window),
  pathname: window.location.pathname,
  slot: "event-stand",
  pristineScenario: standScenario,
  onResult(result) {
    if (!result || result.ok || result.code === "idle") {
      showStandNote("");
      return;
    }
    showStandNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
  },
  schedule(fn, delay) {
    return setTimeout(fn, delay);
  },
  cancel(id) {
    clearTimeout(id);
  },
});
const openedStand = stand.load();

function showStandNote(text) {
  let note = document.querySelector("[data-draft-note]");
  if (!note) {
    note = document.createElement("p");
    note.dataset.draftNote = "true";
    note.setAttribute("role", "status");
    note.className = "fl-muted";
    document.querySelector("[data-event-editor-status]")?.insertAdjacentElement("afterend", note)
      ?? document.querySelector("main")?.prepend(note);
  }
  if (!note) return;
  note.hidden = !text;
  note.textContent = text || "";
}

const redBody = document.querySelector("#red-body");
const greenBody = document.querySelector("#green-body");
const workbench = document.querySelector("[data-workbench]");
const codePanel = document.querySelector("#code-panel");
const networksColumn = document.querySelector("#networks-column");
const codeView = workbench.querySelector('[data-work-view="code"]');
const networksView = workbench.querySelector('[data-work-view="networks"]');
const layoutQuery = window.matchMedia("(max-width: 900px)");
let networksOpen = true;
let narrowView = "code";

function fillSignals(body, signals) {
  body.replaceChildren();
  const labeled = annotateChannels(signals);
  if (labeled.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 2;
    cell.textContent = "Нет сигналов";
    row.append(cell);
    body.append(row);
    return;
  }
  for (const entry of labeled) {
    const row = document.createElement("tr");
    row.dataset.signal = entry.label;
    row.dataset.type = entry.type;
    row.dataset.quality = entry.quality;
    row.dataset.channel = entry.name;
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = entry.label;
    const value = document.createElement("td");
    value.className = "fl-mono";
    value.textContent = String(entry.constant);
    row.append(name, value);
    body.append(row);
  }
}

function narrowLayout() {
  return layoutQuery.matches;
}

function paintWorkbench() {
  const narrow = narrowLayout();
  const showCode = narrow ? narrowView === "code" : true;
  const showNetworks = narrow ? narrowView === "networks" : networksOpen;
  codePanel.hidden = !showCode;
  networksColumn.hidden = !showNetworks;
  workbench.dataset.networks = String(networksOpen);
  codeView.setAttribute("aria-expanded", String(showCode));
  networksView.setAttribute("aria-expanded", String(showNetworks));
}

function keepFocusedPanel() {
  const active = document.activeElement;
  if (codePanel.contains(active)) narrowView = "code";
  else if (networksColumn.contains(active)) {
    narrowView = "networks";
    networksOpen = true;
  }
}

codeView.addEventListener("click", () => {
  if (narrowLayout()) narrowView = "code";
  paintWorkbench();
});
networksView.addEventListener("click", () => {
  if (narrowLayout()) narrowView = "networks";
  else networksOpen = !networksOpen;
  paintWorkbench();
});
layoutQuery.addEventListener("change", () => {
  keepFocusedPanel();
  paintWorkbench();
});

paintWorkbench();

const session = mountEventSession(document, {
  pristine: standScenario,
  initialScenario: openedStand.scenario ?? undefined,
  onChange() {
    stand.note({ scenario: session.scenarioSnapshot() });
  },
  paintNetworks(view) {
    fillSignals(redBody, view.red);
    fillSignals(greenBody, view.green);
  },
});
showStandNote(openedStand.notice);
session.source.addEventListener("compositionend", () => {
  stand.note({ scenario: session.scenarioSnapshot() });
});
let allowLeave = false;

function currentStandSnapshot() {
  return { scenario: session.scenarioSnapshot() };
}

function storageLeaveBlocked() {
  const { storage } = openBrowserStorage(window, "localStorage");
  return !storage || typeof storage.getItem !== "function";
}

function standNeedsConfirm(result) {
  const previous = stand.savedSnapshot();
  const current = currentStandSnapshot();
  if (previous && stand.same(current, previous)) return false;
  if (!previous && stand.same(current, { scenario: standScenario() })) return false;
  if (storageLeaveBlocked()) return true;
  if (result?.ok && result.code !== "idle") return false;
  return true;
}

const workbenchDraft = browserSession();
mountTopbarMenu({
  session: workbenchDraft,
  clear() {
    const result = workbenchDraft.clear({ scheme: CONFIGURATION_EXAMPLE, scenario: pristineScenario() });
    if (!result.ok) return false;
    try {
      removeLegacySessionDraft(window, LEGACY_DRAFT_KEY);
    } catch {
      /* localStorage уже обновлён */
    }
    return true;
  },
});

for (const link of document.querySelectorAll("a[href]")) {
  link.addEventListener("click", (event) => {
    const linkNode = event.currentTarget;
    const targetHref = linkNode instanceof HTMLAnchorElement ? linkNode.href : null;
    const result = stand.flush();
    if (!standNeedsConfirm(result)) {
      allowLeave = true;
      return;
    }
    event.preventDefault();
    showStandNote(DRAFT_NOTICE[result.code] ?? DRAFT_NOTICE.unavailable);
    void confirmLeaveStand(targetHref);
  }, true);
}

async function confirmLeaveStand(targetHref) {
  const stamp = { scenario: session.scenarioSnapshot() };
  const leave = await showAppConfirm(document, {
    title: "Несохранённый черновик",
    message: LEAVE_DRAFT_MESSAGE,
    confirmLabel: "Уйти",
    danger: true,
  });
  if (!leave) return;
  const now = { scenario: session.scenarioSnapshot() };
  if (!stand.same(stamp, now)) return;
  allowLeave = true;
  if (targetHref) window.location.assign(targetHref);
}
window.addEventListener("pagehide", () => {
  stand.flush();
});
window.addEventListener("beforeunload", (event) => {
  if (allowLeave) return;
  const result = stand.flush();
  if (!standNeedsConfirm(result)) return;
  event.preventDefault();
  event.returnValue = "";
});

window.__eventPage = {
  check: session.check,
  step: session.step,
  reset: session.reset,
  stop: session.stop,
  remember: session.remember,
  restore: session.restore,
  view: session.view,
};
