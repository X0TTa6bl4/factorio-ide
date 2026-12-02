/** Обзор проводов глобального раздела. Список и «Где используется» не исполняют схему. */

export function mountSectionOverview(doc, options) {
  const root = doc.querySelector("#overview-view");
  const filter = doc.querySelector("#overview-filter");
  const list = doc.querySelector("#overview-wires");
  const empty = doc.querySelector("#overview-empty");
  const detail = doc.querySelector("#overview-detail");
  const name = doc.querySelector("#overview-name");
  const scope = doc.querySelector("#overview-scope");
  const uses = doc.querySelector("#overview-uses");
  const owners = doc.querySelector("#overview-owners");
  const closeButton = doc.querySelector("[data-overview-close]");
  if (!root || !filter || !list || !empty || !detail || !name || !scope || !uses || !owners || !closeButton) {
    throw new Error("Обзор раздела не размечен");
  }
  const media = window.matchMedia("(max-width: 900px)");
  const chosen = new Map();
  const scrolls = new Map();
  let opener = null;

  function narrow() {
    return media.matches;
  }

  function wireButton(wire, pressed) {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "fl-overview__wire";
    button.dataset.overviewWire = wire.name;
    button.dataset.color = wire.color;
    button.dataset.scope = wire.scope;
    button.setAttribute("aria-pressed", pressed ? "true" : "false");
    const dot = doc.createElement("span");
    dot.className = "fl-wire-dot";
    dot.dataset.color = wire.color;
    dot.setAttribute("aria-hidden", "true");
    const label = doc.createElement("span");
    label.className = wire.scope === "global" ? "fl-wire-name fl-wire-name--global" : "fl-wire-name";
    label.textContent = wire.name;
    button.append(dot, label);
    if (wire.scope === "global") {
      const status = doc.createElement("span");
      status.className = "fl-sr";
      status.textContent = "Глобальная сеть";
      button.append(status);
    }
    const mark = doc.createElement("span");
    mark.className = "fl-overview__go";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "›";
    button.append(mark);
    return button;
  }

  function directionText(use) {
    const verb = use.direction === "out" ? "Пишет" : "Читает";
    return `${verb} · ${use.port}`;
  }

  function paintDetail(wire) {
    if (!wire) {
      detail.hidden = true;
      detail.dataset.open = "false";
      return;
    }
    detail.hidden = narrow() ? detail.dataset.open !== "true" : false;
    name.textContent = wire.name;
    name.className = wire.scope === "global" ? "fl-overview__name fl-wire-name fl-wire-name--global" : "fl-overview__name fl-wire-name";
    scope.textContent = wire.scope === "global" ? "Глобальная сеть" : "Локальная сеть";
    uses.replaceChildren();
    for (const use of wire.uses) {
      const row = doc.createElement("button");
      row.type = "button";
      row.className = "fl-overview__use";
      row.dataset.overviewUse = "true";
      const title = doc.createElement("span");
      title.textContent = `${use.path || "Раздел"} / ${use.block}`;
      const meta = doc.createElement("span");
      meta.className = "fl-field__hint";
      meta.textContent = directionText(use);
      row.append(title, meta);
      row.addEventListener("click", () => options.openUse?.(use));
      uses.append(row);
    }
    const ownerNames = wire.owners.map((owner) => owner.name).filter(Boolean);
    owners.textContent = ownerNames.length > 0 ? ownerNames.join(", ") : "Локальная сеть раздела";
  }

  function paint() {
    const sectionId = options.active();
    const catalog = options.catalog() ?? { wires: [] };
    const query = filter.value.trim().toLowerCase();
    const wires = (catalog.wires ?? []).filter((wire) => !query || wire.name.toLowerCase().includes(query));
    empty.hidden = (catalog.wires ?? []).length > 0;
    list.hidden = (catalog.wires ?? []).length === 0;
    const current = chosen.get(sectionId) ?? "";
    const selected = wires.find((wire) => wire.name === current)
      ?? (catalog.wires ?? []).find((wire) => wire.name === current)
      ?? wires[0]
      ?? null;
    if (selected && chosen.get(sectionId) !== selected.name) chosen.set(sectionId, selected.name);
    list.replaceChildren();
    for (const wire of wires) list.append(wireButton(wire, selected?.name === wire.name && selected?.color === wire.color));
    paintDetail(selected);
    if (!narrow()) detail.dataset.open = selected ? "true" : "false";
  }

  function openDetail(button) {
    opener = button;
    scrolls.set(options.active(), list.scrollTop);
    detail.hidden = false;
    detail.dataset.open = "true";
    closeButton.focus();
  }

  function closeDetail() {
    detail.dataset.open = "false";
    if (narrow()) detail.hidden = true;
    const back = opener;
    opener = null;
    const top = scrolls.get(options.active());
    back?.focus({ preventScroll: true });
    if (Number.isFinite(top)) list.scrollTop = top;
  }

  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-overview-wire]");
    if (!button || !list.contains(button)) return;
    const top = list.scrollTop;
    chosen.set(options.active(), button.dataset.overviewWire);
    paint();
    list.scrollTop = top;
    const next = list.querySelector(`[data-overview-wire="${CSS.escape(button.dataset.overviewWire)}"]`);
    if (narrow()) openDetail(next ?? button);
    else next?.focus();
  });
  filter.addEventListener("input", () => paint());
  closeButton.addEventListener("click", () => closeDetail());
  root.addEventListener("click", (event) => {
    const open = event.target.closest("[data-overview-open]");
    if (!open || !root.contains(open)) return;
    options.openView?.(open.dataset.overviewOpen);
  });
  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || detail.dataset.open !== "true" || !narrow()) return;
    if (doc.querySelector("dialog[open]")) return;
    event.preventDefault();
    closeDetail();
  });
  media.addEventListener("change", () => {
    if (!narrow()) {
      detail.dataset.open = detail.hidden ? "false" : "true";
      if ((options.catalog()?.wires ?? []).length > 0) detail.hidden = false;
    } else if (detail.dataset.open !== "true") detail.hidden = true;
  });

  return { refresh: paint, closeDetail };
}
