/** Полноэкранные настройки в той же вкладке: история, разделы, без модальной подложки. */

import { retainInert } from "../ui/scripts/inert-lock.js";

const HASH_PREFIX = "#settings";
const SECTIONS = new Set(["editor", "cloud"]);

export function parseSettingsHash(hash) {
  const raw = typeof hash === "string" ? hash : "";
  if (raw === HASH_PREFIX || raw === `${HASH_PREFIX}/`) return { open: true, section: "editor" };
  if (raw === `${HASH_PREFIX}/editor`) return { open: true, section: "editor" };
  if (raw === `${HASH_PREFIX}/cloud`) return { open: true, section: "cloud" };
  return { open: false, section: "editor" };
}

export function settingsHash(section = "editor") {
  return section === "cloud" ? `${HASH_PREFIX}/cloud` : HASH_PREFIX;
}

function appShellNodes(doc) {
  return [...doc.body.children].filter((node) => !node.hasAttribute("data-settings-screen"));
}

export function createSettingsScreenShell() {
  const root = document.createElement("div");
  root.className = "fl-settings-page";
  root.dataset.settingsScreen = "true";
  root.hidden = true;
  root.setAttribute("aria-hidden", "true");

  const bar = document.createElement("header");
  bar.className = "fl-settings-page__bar";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "fl-button fl-button--quiet";
  back.dataset.settingsBack = "true";
  back.textContent = "Назад";
  const title = document.createElement("h1");
  title.id = "settings-screen-title";
  title.textContent = "Настройки";
  bar.append(back, title);

  const nav = document.createElement("div");
  nav.className = "fl-settings-page__nav";
  nav.setAttribute("role", "tablist");
  nav.setAttribute("aria-labelledby", title.id);
  const tabs = {};
  for (const section of ["editor", "cloud"]) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "fl-settings-page__tab";
    tab.dataset.settingsSection = section;
    tab.setAttribute("role", "tab");
    tab.id = `settings-tab-${section}`;
    tab.textContent = section === "editor" ? "Редактор" : "Облако";
    tab.setAttribute("aria-controls", `settings-panel-${section}`);
    nav.append(tab);
    tabs[section] = tab;
  }

  const body = document.createElement("div");
  body.className = "fl-settings-page__body";

  const editorPanel = document.createElement("section");
  editorPanel.className = "fl-settings-page__panel";
  editorPanel.dataset.settingsPanel = "editor";
  editorPanel.id = "settings-panel-editor";
  editorPanel.setAttribute("role", "tabpanel");
  editorPanel.setAttribute("aria-labelledby", tabs.editor.id);
  editorPanel.dataset.settingsMount = "editor";

  const cloudPanel = document.createElement("section");
  cloudPanel.className = "fl-settings-page__panel";
  cloudPanel.dataset.settingsPanel = "cloud";
  cloudPanel.id = "settings-panel-cloud";
  cloudPanel.setAttribute("role", "tabpanel");
  cloudPanel.setAttribute("aria-labelledby", tabs.cloud.id);
  cloudPanel.hidden = true;
  const cloudIntro = document.createElement("p");
  cloudIntro.className = "fl-field__hint";
  cloudIntro.textContent = "Здесь появится подключение облака и синхронизация проектов. Пока раздел не активен.";
  cloudPanel.append(cloudIntro);

  body.append(editorPanel, cloudPanel);
  root.append(bar, nav, body);
  return { root, back, tabs, panels: { editor: editorPanel, cloud: cloudPanel } };
}

export function installSettingsScreen(view = globalThis, options = {}) {
  const doc = view.document;
  if (!doc || doc.body?.dataset.settingsScreenInstalled === "true") {
    return doc?.querySelector("[data-settings-screen]");
  }
  const deferSync = options.deferSync === true;
  doc.body.dataset.settingsScreenInstalled = "true";
  const shell = createSettingsScreenShell();
  doc.body.append(shell.root);
  const state = {
    root: shell.root,
    releaseInert: null,
    opener: null,
    pushed: false,
    docsScrollY: null,
  };

  function entryWasPushed() {
    return view.history.state?.flSettings === true;
  }

  function paintSection(section, { syncUrl = true } = {}) {
    const next = SECTIONS.has(section) ? section : "editor";
    for (const [name, tab] of Object.entries(shell.tabs)) {
      const active = name === next;
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    }
    for (const [name, panel] of Object.entries(shell.panels)) {
      panel.hidden = name !== next;
    }
    if (syncUrl) {
      const url = `${view.location.pathname}${view.location.search}${settingsHash(next)}`;
      if (`${view.location.pathname}${view.location.search}${view.location.hash}` !== url) {
        view.history.replaceState(view.history.state, "", url);
      }
    }
    return next;
  }

  function onDocumentEscape(event) {
    if (shell.root.hidden || event.key !== "Escape") return;
    if (shell.root.querySelector("[data-select][data-open='true']")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  }

  function hold() {
    state.releaseInert?.();
    state.releaseInert = retainInert(appShellNodes(doc));
    doc.documentElement.classList.add("fl-settings-open");
    shell.root.hidden = false;
    shell.root.removeAttribute("aria-hidden");
    doc.addEventListener("keydown", onDocumentEscape, true);
  }

  function release({ focus = true } = {}) {
    doc.removeEventListener("keydown", onDocumentEscape, true);
    state.releaseInert?.();
    state.releaseInert = null;
    doc.documentElement.classList.remove("fl-settings-open");
    shell.root.hidden = true;
    shell.root.setAttribute("aria-hidden", "true");
    const opener = state.opener;
    state.opener = null;
    state.pushed = false;
    const docsScrollY = state.docsScrollY;
    state.docsScrollY = null;
    if (docsScrollY != null && doc.querySelector("[data-docs]")) {
      view.requestAnimationFrame(() => view.scrollTo(0, docsScrollY));
    }
    if (!focus) return;
    const ViewElement = view.HTMLElement;
    const summary = doc.querySelector("[data-topbar-menu] summary");
    const openerInMenu = opener?.closest?.("[data-topbar-menu]");
    const candidates = (openerInMenu ? [summary, opener] : [opener, summary])
      .filter((node) => node instanceof ViewElement && node.isConnected);
    for (const node of candidates) {
      node.focus({ preventScroll: true });
      if (doc.activeElement === node) return;
    }
  }

  function open({ opener = null, section = "editor", push = true } = {}) {
    const parsed = parseSettingsHash(view.location.hash);
    const next = paintSection(section, { syncUrl: parsed.open || !push });
    const ViewElement = view.HTMLElement;
    if (ViewElement && opener instanceof ViewElement) state.opener = opener;
    else if (!state.opener) {
      const summary = doc.querySelector("[data-topbar-menu] summary");
      if (summary instanceof ViewElement) state.opener = summary;
    }
    if (doc.querySelector("[data-docs]")) state.docsScrollY = view.scrollY;
    hold();
    const base = `${view.location.pathname}${view.location.search}`;
    if (push && !parsed.open) {
      view.history.pushState({ flSettings: true, section: next }, "", `${base}${settingsHash(next)}`);
      state.pushed = true;
    } else {
      state.pushed = entryWasPushed();
      if (!parsed.open) view.history.replaceState(view.history.state, "", `${base}${settingsHash(next)}`);
    }
    shell.tabs[next]?.focus();
    return shell.panels[next];
  }

  function close({ fromHistory = false } = {}) {
    const base = `${view.location.pathname}${view.location.search}`;
    if (fromHistory) {
      release();
      return;
    }
    if (state.pushed) {
      state.pushed = false;
      view.history.back();
      return;
    }
    release();
    if (view.location.hash.startsWith(HASH_PREFIX)) {
      view.history.replaceState(view.history.state, "", base);
      view.dispatchEvent(new Event("hashchange"));
    }
  }

  function syncFromLocation() {
    const parsed = parseSettingsHash(view.location.hash);
    if (parsed.open) {
      open({ push: false, section: parsed.section });
      return true;
    }
    if (!shell.root.hidden) release({ focus: true });
    return false;
  }

  shell.back.addEventListener("click", () => close());
  for (const tab of Object.values(shell.tabs)) {
    tab.addEventListener("click", () => {
      paintSection(tab.dataset.settingsSection);
    });
  }
  navKey(shell.root, shell.tabs, paintSection);

  view.addEventListener("popstate", () => {
    const parsed = parseSettingsHash(view.location.hash);
    if (parsed.open) {
      open({ push: false, section: parsed.section });
      return;
    }
    release({ focus: true });
  });

  view.addEventListener("hashchange", () => {
    syncFromLocation();
  });

  doc.settingsScreen = {
    open,
    close,
    syncFromLocation,
    mountEditor: shell.panels.editor,
    root: shell.root,
    isOpen: () => !shell.root.hidden,
  };
  if (!deferSync) syncFromLocation();
  return shell.root;
}

function navKey(root, tabs, paintSection) {
  const order = ["editor", "cloud"];
  root.addEventListener("keydown", (event) => {
    if (!order.includes(document.activeElement?.dataset?.settingsSection)) return;
    const index = order.indexOf(document.activeElement.dataset.settingsSection);
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = order[(index + 1) % order.length];
      paintSection(next);
      tabs[next]?.focus();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = order[(index - 1 + order.length) % order.length];
      paintSection(next);
      tabs[next]?.focus();
    }
  });
}

export function openSettingsScreen(options = {}) {
  const view = options.view ?? globalThis;
  const root = installSettingsScreen(view);
  return view.document.settingsScreen?.open(options) ?? root;
}

export function closeSettingsScreen(options = {}) {
  const view = options.view ?? globalThis;
  view.document.settingsScreen?.close(options);
}

export function settingsScreenRoot(doc = document) {
  return doc.querySelector("[data-settings-screen]");
}