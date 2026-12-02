/** Переключатели «Код / Сети / События»: шапка остаётся, меняется только область под ней. */

export function createWorkViews(root, { onChange, onSelect, stateTarget, media, initial } = {}) {
  const query = media ?? window.matchMedia("(max-width: 900px)");
  const state = stateTarget ?? root;
  const panels = new Map();
  const bound = new Set();
  let quiet = false;

  function bind(button) {
    const name = button?.dataset?.workView;
    if (!name || bound.has(button)) return;
    bound.add(button);
    const id = button.getAttribute("aria-controls");
    panels.set(name, { button, panel: id ? document.getElementById(id) : null });
    button.addEventListener("click", () => select(name));
  }

  function unbind(name) {
    const item = panels.get(name);
    if (!item) return;
    panels.delete(name);
    bound.delete(item.button);
    item.button.remove();
    if (item.panel) item.panel.hidden = true;
    if (primary === name) primary = panels.has("code") ? "code" : (panels.keys().next().value ?? "code");
    if (narrowView === name) narrowView = primary;
    paint();
  }

  for (const button of root.querySelectorAll("[data-work-view]")) bind(button);
  let primary = panels.has("code") ? "code" : (panels.keys().next().value ?? "code");
  let networksOpen = true;
  let narrowView = primary;
  if (initial?.primary && panels.has(initial.primary)) primary = initial.primary;
  if (typeof initial?.networksOpen === "boolean") networksOpen = initial.networksOpen;
  if (initial?.narrowView === "networks" || (initial?.narrowView && panels.has(initial.narrowView))) {
    narrowView = initial.narrowView;
  }

  function shown(name) {
    const narrow = query.matches;
    if (name === "networks") return narrow ? narrowView === "networks" : networksOpen;
    return narrow ? narrowView === name : primary === name;
  }

  function paint() {
    const narrow = query.matches;
    for (const [name, item] of panels) {
      const open = shown(name);
      item.button.setAttribute("aria-expanded", String(open));
      if (item.panel && !item.panel.contains(item.button)) item.panel.hidden = !open;
    }
    const codePanel = root.querySelector("#code-panel");
    if (codePanel) codePanel.hidden = false;
    state.dataset.networks = String(networksOpen);
    state.dataset.primary = primary;
    state.dataset.narrow = narrow && narrowView === "networks" ? "networks" : "";
    onChange?.({
      primary,
      networksOpen,
      narrowView,
      narrow,
    });
  }

  function select(name) {
    if (!panels.has(name)) return;
    if (name === "networks") {
      if (query.matches) narrowView = "networks";
      else networksOpen = !networksOpen;
    } else {
      primary = name;
      narrowView = name;
    }
    paint();
    if (!quiet) onSelect?.({ primary, networksOpen, narrowView });
  }

  function show(name) {
    if (!panels.has(name)) return;
    if (name === "networks") {
      networksOpen = true;
      if (query.matches) narrowView = "networks";
    } else {
      primary = name;
      narrowView = name;
    }
    paint();
    if (!quiet) onSelect?.({ primary, networksOpen, narrowView });
  }

  function restore(next = {}) {
    quiet = true;
    if (typeof next.networksOpen === "boolean") networksOpen = next.networksOpen;
    if (next.primary && panels.has(next.primary)) primary = next.primary;
    if (next.narrowView === "networks" || (next.narrowView && panels.has(next.narrowView))) narrowView = next.narrowView;
    else if (narrowView !== "networks" && !panels.has(narrowView)) narrowView = primary;
    paint();
    quiet = false;
  }

  function keepFocus() {
    const active = document.activeElement;
    if (!active) return;
    for (const [name, item] of panels) {
      if (!item.panel?.contains(active)) continue;
      if (name === "networks") {
        narrowView = "networks";
        networksOpen = true;
      } else {
        narrowView = name;
        primary = name;
      }
      return;
    }
  }

  query.addEventListener("change", () => {
    keepFocus();
    paint();
  });
  paint();

  return {
    show,
    paint,
    bind,
    unbind,
    restore,
    get primary() { return primary; },
    get networksOpen() { return networksOpen; },
    get narrowView() { return narrowView; },
  };
}
