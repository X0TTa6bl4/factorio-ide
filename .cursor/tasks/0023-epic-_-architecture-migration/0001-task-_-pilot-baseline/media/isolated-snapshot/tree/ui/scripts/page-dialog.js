/** Окно в слое страницы: фон, фокус и Escape без верхнего слоя showModal(). */

import { inertRoots, retainInert } from "./inert-lock.js";

const sessions = new WeakMap();

function focusable(dialog) {
  return [...dialog.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")].filter((node) => {
    if (node.disabled || node.hidden || node.closest("[hidden]")) return false;
    if (node.getAttribute("aria-hidden") === "true" || node.tabIndex < 0) return false;
    if (node.getAttribute("type") === "hidden") return false;
    return node.getClientRects().length > 0;
  });
}

function openPageDialogs(doc) {
  return [...doc.querySelectorAll("dialog[open]")].filter((dialog) => sessions.has(dialog));
}

function topOpenPageDialog(doc) {
  return openPageDialogs(doc).at(-1) ?? null;
}

function releaseSessionInert(dialog) {
  const session = sessions.get(dialog);
  if (!session) return;
  session.releaseInert?.();
  session.releaseInert = null;
}

function hold(dialog) {
  const doc = dialog.ownerDocument;
  const session = sessions.get(dialog);
  const skip = [session.backdrop, ...openPageDialogs(doc)];
  session.releaseInert = retainInert(inertRoots(dialog, skip));
  doc.documentElement.classList.add("fl-dialog-open");
}

/** Одна блокировка фона: только верхнее открытое окно, без inert на себе и нижних удержаний. */
function refreshInertStack(doc, { focusTop = false } = {}) {
  for (const open of openPageDialogs(doc)) releaseSessionInert(open);
  for (const dialog of doc.querySelectorAll("dialog")) {
    if (sessions.has(dialog)) dialog.inert = false;
  }
  const top = topOpenPageDialog(doc);
  if (!top) {
    doc.documentElement.classList.remove("fl-dialog-open");
    return;
  }
  hold(top);
  if (!focusTop) return;
  const active = doc.activeElement;
  if (!top.contains(active) || active === doc.body) {
    const items = focusable(top);
    if (items.length) items[0].focus({ preventScroll: true });
  }
}

function ensure(dialog) {
  const existing = sessions.get(dialog);
  if (existing) return existing;
  const doc = dialog.ownerDocument;
  const backdrop = doc.createElement("div");
  backdrop.className = "fl-dialog-backdrop";
  backdrop.dataset.dialogBackdrop = "true";
  backdrop.hidden = true;
  backdrop.setAttribute("aria-hidden", "true");
  dialog.before(backdrop);
  const session = { backdrop, releaseInert: null, opener: null };
  sessions.set(dialog, session);
  dialog.classList.add("fl-dialog--page");
  dialog.addEventListener("close", () => {
    session.backdrop.hidden = true;
    dialog.removeAttribute("aria-modal");
    releaseSessionInert(dialog);
    refreshInertStack(doc, { focusTop: true });
    const opener = session.opener;
    session.opener = null;
    if (!opener?.isConnected || dialog.open) return;
    const top = topOpenPageDialog(doc);
    const active = doc.activeElement;
    if (top && top.contains(active) && active !== doc.body) return;
    if (active && active !== doc.body && !dialog.contains(active)) return;
    if (top?.contains(opener)) opener.focus({ preventScroll: true });
  }, true);
  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || topOpenPageDialog(doc) !== dialog || !dialog.open) return;
    if (dialog.querySelector("[data-select][data-open='true']")) return;
    event.preventDefault();
    event.stopPropagation();
    if (dialog.open) dialog.close();
  }, true);
  dialog.addEventListener("keydown", (event) => {
    if (!dialog.open || event.key !== "Tab" || topOpenPageDialog(doc) !== dialog) return;
    const items = focusable(dialog);
    if (items.length === 0) return;
    const first = items[0];
    const last = items.at(-1);
    const active = doc.activeElement;
    if (event.shiftKey && (active === first || !dialog.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  });
  return session;
}

export function ensurePageDialog(dialog) {
  return ensure(dialog);
}

export function showPageDialog(dialog) {
  const doc = dialog.ownerDocument;
  const session = ensure(dialog);
  const active = doc.activeElement;
  const ViewElement = doc.defaultView?.HTMLElement;
  if (ViewElement && active instanceof ViewElement && active !== doc.body && !dialog.contains(active)) {
    session.opener = active;
  }
  session.backdrop.hidden = false;
  if (!dialog.open) dialog.show();
  dialog.setAttribute("aria-modal", "true");
  const host = dialog.parentElement ?? doc.body;
  host.append(session.backdrop, dialog);
  refreshInertStack(doc, { focusTop: true });
}