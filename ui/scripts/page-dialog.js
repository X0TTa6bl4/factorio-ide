/** Окно в слое страницы: фон, фокус и Escape без верхнего слоя showModal(). */

const sessions = new WeakMap();

function focusable(dialog) {
  return [...dialog.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")].filter((node) => {
    if (node.disabled || node.hidden || node.closest("[hidden]")) return false;
    if (node.getAttribute("aria-hidden") === "true" || node.tabIndex < 0) return false;
    if (node.getAttribute("type") === "hidden") return false;
    return node.getClientRects().length > 0;
  });
}

function release(dialog) {
  const doc = dialog.ownerDocument;
  const session = sessions.get(dialog);
  if (!session) return;
  for (const child of session.inerted) child.inert = false;
  session.inerted.length = 0;
  if (!doc.querySelector("dialog.fl-dialog--page[open]")) {
    doc.documentElement.classList.remove("fl-dialog-open");
  }
}

function hold(dialog) {
  const doc = dialog.ownerDocument;
  const session = sessions.get(dialog);
  const path = new Set();
  for (let node = dialog; node && node !== doc.body; node = node.parentElement) path.add(node);
  const walk = (parent) => {
    for (const child of parent.children) {
      if (child === dialog || child === session.backdrop) continue;
      if (path.has(child)) walk(child);
      else if (!child.inert) {
        child.inert = true;
        session.inerted.push(child);
      }
    }
  };
  walk(doc.body);
  doc.documentElement.classList.add("fl-dialog-open");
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
  const session = { backdrop, inerted: [], opener: null };
  sessions.set(dialog, session);
  dialog.classList.add("fl-dialog--page");
  dialog.addEventListener("close", () => {
    session.backdrop.hidden = true;
    dialog.removeAttribute("aria-modal");
    release(dialog);
    const opener = session.opener;
    session.opener = null;
    if (!opener?.isConnected || dialog.open) return;
    const active = doc.activeElement;
    if (active && active !== doc.body && !dialog.contains(active)) return;
    opener.focus({ preventScroll: true });
  }, true);
  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !dialog.open) return;
    if (dialog.querySelector("[data-select][data-open='true']")) return;
    event.preventDefault();
    event.stopPropagation();
    dialog.close();
  }, true);
  dialog.addEventListener("keydown", (event) => {
    if (!dialog.open || event.key !== "Tab") return;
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
  hold(dialog);
}
