/** Боковое меню: та же кнопка, панель под ней, без верхнего слоя dialog. */

const DOCK_QUERY = "(max-width: 900px), (max-height: 500px)";
let panelSerial = 0;

function liveToolbar(doc) {
  return doc.querySelector(".fl-screen__tools > .fl-compact-toolbar, .fl-compact-demo [data-compact-toolbar]");
}

function placeSide(menu) {
  const summary = menu.querySelector("summary");
  const view = menu.ownerDocument.defaultView;
  if (!summary || !view) return;
  const rect = summary.getBoundingClientRect();
  const side = rect.width > 0 && rect.left + rect.width / 2 <= view.innerWidth / 2 ? "left" : "right";
  menu.dataset.drawerSide = side;
}

function paintLogo(header, docked) {
  if (!header) return;
  header.classList.remove("fl-topbar--collapsed", "fl-topbar--logo-off");
  header.removeAttribute("aria-hidden");
  if (!docked) return;
  const remainder = [...header.children].some((child) => {
    if (child.classList.contains("fl-brand") || child.classList.contains("fl-sr")) return false;
    if (child.classList.contains("fl-menu") || child.matches("[data-topbar-menu]")) return false;
    return true;
  });
  if (remainder) {
    header.classList.add("fl-topbar--logo-off");
    return;
  }
  header.classList.add("fl-topbar--collapsed");
  if (!header.querySelector("h1, h2, [role='heading']")) header.setAttribute("aria-hidden", "true");
}

function menuSlot(toolbar) {
  return toolbar?.querySelector(":scope > .fl-compact-toolbar__menu, :scope > .fl-compact-toolbar__tail > .fl-compact-toolbar__menu") ?? null;
}

function syncDock(menu) {
  const marker = menu._drawerMarker;
  if (!marker?.parentElement) return;
  const home = marker.parentElement;
  const doc = menu.ownerDocument;
  const view = doc.defaultView;
  const toolbar = liveToolbar(doc);
  const narrow = view.matchMedia(DOCK_QUERY).matches;
  const focused = doc.activeElement;
  const parentBefore = menu.parentElement;
  if (narrow && toolbar) {
    const host = toolbar.querySelector(":scope > .fl-compact-toolbar__tail") ?? toolbar;
    let slot = menuSlot(toolbar);
    if (!slot) {
      slot = doc.createElement("div");
      slot.className = "fl-compact-toolbar__menu";
    }
    if (slot.parentElement !== host || host.lastElementChild !== slot) host.append(slot);
    if (menu.parentElement !== slot) slot.append(menu);
    paintLogo(home, true);
  } else if (menu.parentElement !== home) {
    home.insertBefore(menu, marker.nextSibling);
    const slot = menuSlot(toolbar);
    if (slot && slot.childElementCount === 0) slot.remove();
    paintLogo(home, false);
  } else {
    paintLogo(home, false);
  }
  if (menu.parentElement !== parentBefore && focused && menu.contains(focused)) {
    focused.focus({ preventScroll: true });
  }
  placeSide(menu);
}

function rememberHome(menu) {
  const parent = menu.parentElement;
  if (!parent?.classList.contains("fl-topbar") || menu._drawerMarker) return;
  const marker = menu.ownerDocument.createComment("fl-drawer-home");
  parent.insertBefore(marker, menu);
  menu._drawerMarker = marker;
}

function focusable(menu, summary, drawer) {
  const nodes = [summary, ...drawer.querySelectorAll("a[href], button:not([disabled]), input:not([disabled]):not([hidden]), select:not([disabled]), textarea:not([disabled])")];
  return nodes.filter((node) => !node.hidden && !node.closest("[hidden]") && (node === summary || node.getClientRects().length > 0));
}

function ensureChrome(menu) {
  const items = menu.querySelector(":scope > .fl-menu__items");
  if (!items || menu.querySelector(":scope > .fl-menu__drawer")) return menu.querySelector(":scope > .fl-menu__drawer");
  const doc = menu.ownerDocument;
  const drawer = doc.createElement("div");
  drawer.className = "fl-menu__drawer";
  drawer.id = `fl-side-menu-${++panelSerial}`;
  drawer.tabIndex = -1;
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-modal", "true");
  const title = doc.createElement("strong");
  title.id = `${drawer.id}-title`;
  title.textContent = "Меню";
  drawer.setAttribute("aria-labelledby", title.id);
  const close = doc.createElement("button");
  close.type = "button";
  close.className = "fl-button fl-button--icon";
  close.dataset.drawerClose = "true";
  close.setAttribute("aria-label", "Закрыть меню");
  const icon = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("viewBox", "0 0 24 24");
  const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M6 6 18 18M18 6 6 18");
  icon.append(path);
  close.append(icon);
  const head = doc.createElement("div");
  head.className = "fl-menu__drawer-head";
  head.append(title, close);
  const backdrop = doc.createElement("div");
  backdrop.className = "fl-menu__backdrop";
  backdrop.dataset.drawerBackdrop = "true";
  backdrop.setAttribute("aria-hidden", "true");
  items.before(backdrop, drawer);
  drawer.append(head, items);
  return drawer;
}

export function mountDetailsMenu(menu) {
  if (!menu || menu.dataset.menuReady === "true" || menu.classList.contains("fl-menu--static")) return;
  menu.dataset.menuReady = "true";
  menu.classList.add("fl-menu--drawer");
  const summary = menu.querySelector("summary");
  const drawer = ensureChrome(menu);
  const doc = menu.ownerDocument;
  const view = doc.defaultView;
  if (!summary || !drawer || !view) return;
  summary.setAttribute("aria-controls", drawer.id);
  summary.setAttribute("aria-expanded", "false");
  rememberHome(menu);
  placeSide(menu);
  syncDock(menu);

  const inerted = [];
  let locking = false;

  function setInert(on) {
    if (on) {
      const path = new Set();
      for (let node = menu; node && node !== doc.body; node = node.parentElement) path.add(node);
      const walk = (parent) => {
        for (const child of parent.children) {
          if (child === menu || menu.contains(child)) continue;
          if (path.has(child)) walk(child);
          else if (!child.inert) {
            child.inert = true;
            inerted.push(child);
          }
        }
      };
      walk(doc.body);
      return;
    }
    for (const child of inerted) child.inert = false;
    inerted.length = 0;
  }

  function lockScroll(on) {
    const root = doc.documentElement;
    const body = doc.body;
    if (on) {
      const gap = Math.max(0, view.innerWidth - root.clientWidth);
      body.dataset.drawerPad = body.style.paddingRight;
      if (gap) body.style.paddingRight = `${gap}px`;
      root.classList.add("fl-drawer-open");
      return;
    }
    body.style.paddingRight = body.dataset.drawerPad ?? "";
    delete body.dataset.drawerPad;
    root.classList.remove("fl-drawer-open");
  }

  function applyOpen(open) {
    summary.setAttribute("aria-expanded", String(open));
    setInert(open);
    lockScroll(open);
    if (open) {
      placeSide(menu);
      drawer.focus({ preventScroll: true });
      return;
    }
    const restore = () => {
      if (!summary.isConnected || menu.open) return;
      const active = doc.activeElement;
      if (active === summary) return;
      if (active === doc.body || active === null || menu.contains(active)) summary.focus({ preventScroll: true });
    };
    restore();
    queueMicrotask(restore);
    view.requestAnimationFrame(restore);
  }

  menu.addEventListener("toggle", () => {
    if (locking) return;
    if (menu.open && doc.querySelector("dialog[open]")) {
      locking = true;
      menu.open = false;
      locking = false;
      summary.setAttribute("aria-expanded", "false");
      return;
    }
    applyOpen(menu.open);
  });

  summary.addEventListener("pointerdown", () => placeSide(menu));
  summary.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") placeSide(menu);
  });

  drawer.querySelector("[data-drawer-close]")?.addEventListener("click", () => {
    menu.open = false;
  });
  menu.querySelector("[data-drawer-backdrop]")?.addEventListener("click", () => {
    menu.open = false;
  });

  menu.addEventListener("keydown", (event) => {
    if (!menu.open || event.key !== "Tab") return;
    const items = focusable(menu, summary, drawer);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = doc.activeElement;
    if (event.shiftKey && (active === first || active === drawer)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });

  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.open || event.defaultPrevented) return;
    if (doc.querySelector("dialog[open]")) return;
    if (doc.querySelector("[data-select][data-open='true']")) return;
    event.preventDefault();
    menu.open = false;
  });

  doc.addEventListener("pointerdown", (event) => {
    if (!menu.open || menu.contains(event.target)) return;
    menu.open = false;
  });

  view.addEventListener("resize", () => syncDock(menu));
  view.matchMedia(DOCK_QUERY).addEventListener("change", () => syncDock(menu));
}
