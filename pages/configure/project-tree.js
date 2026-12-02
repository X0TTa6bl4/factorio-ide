/** Дерево папок и разделов. Мутации дерева выполняет страница. */

import { ConfigError } from "../../src/errors.js";
import {
  addDraftFolder,
  addDraftSection,
  moveDraftNode,
  renameDraftNode,
  retypeDraftSection,
} from "../../src/project-sections.js";
import { previewTypeChange } from "../../src/section-compile.js";

function walk(nodes, visit) {
  for (const node of nodes ?? []) {
    visit(node);
    if (Array.isArray(node.children)) walk(node.children, visit);
  }
}

function locate(nodes, id, parentId = null) {
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node.id === id) return { node, parentId, index };
    if (Array.isArray(node.children)) {
      const nested = locate(node.children, id, node.id);
      if (nested) return nested;
    }
  }
  return null;
}

function nodePath(nodes, id, trail = []) {
  for (const node of nodes ?? []) {
    const next = [...trail, node.name];
    if (node.id === id) return next.join(" / ");
    if (Array.isArray(node.children)) {
      const nested = nodePath(node.children, id, next);
      if (nested) return nested;
    }
  }
  return "";
}

function validName(name) {
  return typeof name === "string" && name.length >= 1 && name.length <= 120 && !/[\u0000-\u001f]/.test(name);
}

function messageOf(error) {
  return error instanceof Error && error.message ? error.message : "Не удалось изменить дерево";
}

export function mountProjectTree(doc, options) {
  const root = doc.querySelector("#project-tree");
  const body = root?.querySelector("[data-tree-body]");
  const openButton = doc.querySelector("[data-tree-open]");
  if (!root || !body || !openButton) throw new Error("Дерево проекта не размечено");
  const media = window.matchMedia("(max-width: 900px)");
  const frame = root.parentElement;
  const marker = doc.createComment("project-tree");
  const expanded = new Set();
  const known = new Set();
  let opener = null;

  const backdrop = doc.createElement("button");
  backdrop.type = "button";
  backdrop.className = "fl-project-tree__backdrop";
  backdrop.hidden = true;
  backdrop.setAttribute("aria-label", "Закрыть дерево");
  doc.body.append(backdrop);

  const nameDialog = doc.createElement("dialog");
  nameDialog.id = "tree-name-dialog";
  nameDialog.className = "fl-dialog";
  nameDialog.innerHTML = `
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="tree-name-title">Название</h2>
        <button class="fl-button" type="submit" value="cancel">Отмена</button>
      </div>
      <div class="fl-stack" style="padding: 12px">
        <label class="fl-field">Название
          <input class="fl-input" id="tree-name-input" name="name" type="text" maxlength="120" autocomplete="off" spellcheck="false">
        </label>
        <fieldset class="fl-stack" id="tree-create-type" hidden>
          <legend>Тип раздела</legend>
          <label class="fl-check"><input type="radio" name="create-type" value="section" checked>Локальный</label>
          <label class="fl-check"><input type="radio" name="create-type" value="global-section">Глобальный</label>
          <p class="fl-field__hint" id="tree-create-hint">Все провода раздела доступны во всём проекте. Провода с такими же именами объединяются.</p>
        </fieldset>
        <p class="fl-field__hint" id="tree-name-error" hidden></p>
        <button class="fl-button fl-button--primary" id="tree-name-submit" type="submit" value="ok">Сохранить</button>
      </div>
    </form>`;
  const moveDialog = doc.createElement("dialog");
  moveDialog.id = "tree-move-dialog";
  moveDialog.className = "fl-dialog";
  moveDialog.innerHTML = `
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="tree-move-title">Переместить</h2>
        <button class="fl-button" type="submit" value="cancel">Отмена</button>
      </div>
      <div class="fl-stack" style="padding: 12px">
        <p id="tree-move-label">Куда</p>
        <div class="fl-move-list" id="tree-move-target" role="group" aria-labelledby="tree-move-label"></div>
        <p class="fl-field__hint" id="tree-move-error" hidden></p>
      </div>
    </form>`;
  const typeDialog = doc.createElement("dialog");
  typeDialog.id = "tree-type-dialog";
  typeDialog.className = "fl-dialog";
  typeDialog.innerHTML = `
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="tree-type-title">Изменить тип</h2>
        <button class="fl-button" type="submit" value="cancel">Отмена</button>
      </div>
      <div class="fl-stack" style="padding: 12px">
        <fieldset class="fl-stack">
          <legend>Тип раздела</legend>
          <label class="fl-check"><input type="radio" name="section-type" value="section">Локальный</label>
          <label class="fl-check"><input type="radio" name="section-type" value="global-section">Глобальный</label>
        </fieldset>
        <div id="tree-type-preview"></div>
        <p class="fl-field__hint" id="tree-type-error" hidden></p>
        <button class="fl-button" type="button" id="tree-type-jump" hidden>Перейти к ошибке</button>
        <button class="fl-button fl-button--primary" id="tree-type-apply" type="button">Применить</button>
      </div>
    </form>`;
  doc.body.append(nameDialog, moveDialog, typeDialog);
  const nameTitle = nameDialog.querySelector("#tree-name-title");
  const nameInput = nameDialog.querySelector("#tree-name-input");
  const nameError = nameDialog.querySelector("#tree-name-error");
  const nameForm = nameDialog.querySelector("form");
  const nameSubmit = nameDialog.querySelector("#tree-name-submit");
  const createType = nameDialog.querySelector("#tree-create-type");
  const typePreview = typeDialog.querySelector("#tree-type-preview");
  const typeError = typeDialog.querySelector("#tree-type-error");
  const typeJump = typeDialog.querySelector("#tree-type-jump");
  const typeApply = typeDialog.querySelector("#tree-type-apply");
  const typeTitle = typeDialog.querySelector("#tree-type-title");
  let typeTarget = null;
  let typeIssue = null;
  const moveTarget = moveDialog.querySelector("#tree-move-target");
  const moveError = moveDialog.querySelector("#tree-move-error");
  let moveChoice = null;

  function tree() {
    return options.nodes?.() ?? options.snapshot()?.tree ?? [];
  }

  function narrow() {
    return media.matches;
  }

  function syncRole() {
    const overlay = narrow() && root.dataset.open === "true";
    if (overlay) {
      root.setAttribute("role", "dialog");
      root.setAttribute("aria-modal", "true");
      backdrop.hidden = false;
    } else {
      root.removeAttribute("role");
      root.removeAttribute("aria-modal");
      backdrop.hidden = true;
    }
  }

  function focusables() {
    return [...root.querySelectorAll("button, summary, a[href], input, select")].filter((node) => {
      if (node.disabled || node.hidden) return false;
      return node.getClientRects().length > 0;
    });
  }

  function parkOverlay() {
    if (!narrow() || !frame) return;
    if (root.parentElement !== doc.body) {
      frame.insertBefore(marker, root);
      doc.body.append(root);
    }
  }

  function restoreOverlay() {
    if (marker.parentNode) marker.replaceWith(root);
  }

  function openPanel(from) {
    opener = from ?? openButton;
    parkOverlay();
    root.dataset.open = "true";
    syncRole();
    const first = root.querySelector("[data-tree-close]") ?? focusables()[0];
    first?.focus();
  }

  function closePanel() {
    root.dataset.open = "false";
    restoreOverlay();
    syncRole();
    const back = opener ?? openButton;
    opener = null;
    back?.focus();
  }

  function rememberFolders(nodes) {
    walk(nodes, (node) => {
      if (node.type !== "folder" || known.has(node.id)) return;
      known.add(node.id);
      expanded.add(node.id);
    });
  }

  function button(className, text, attrs) {
    const node = doc.createElement("button");
    node.type = "button";
    if (className) node.className = className;
    node.textContent = text;
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }

  function icon(path) {
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const shape = doc.createElementNS("http://www.w3.org/2000/svg", "path");
    shape.setAttribute("d", path);
    svg.append(shape);
    return svg;
  }

  function globe() {
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("fl-tree-globe");
    const circle = doc.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", "12");
    circle.setAttribute("cy", "12");
    circle.setAttribute("r", "8");
    const meridians = doc.createElementNS("http://www.w3.org/2000/svg", "path");
    meridians.setAttribute("d", "M4 12h16M12 4c2.4 2.6 2.4 13.4 0 16M12 4c-2.4 2.6-2.4 13.4 0 16");
    svg.append(circle, meridians);
    return svg;
  }

  function menu(node) {
    const details = doc.createElement("details");
    details.className = "fl-menu fl-menu--static fl-tree-menu";
    const summary = doc.createElement("summary");
    summary.textContent = "⋯";
    summary.setAttribute("aria-label", `Действия, ${node.name}`);
    const items = doc.createElement("div");
    items.className = "fl-menu__items";
    const actions = [
      button("", "Новая папка", { "data-tree-action": "folder" }),
      button("", "Новый раздел", { "data-tree-action": "section" }),
      button("", "Переименовать", { "data-tree-action": "rename" }),
      button("", "Переместить…", { "data-tree-action": "move" }),
    ];
    if (node.type !== "folder") actions.push(button("", "Изменить тип…", { "data-tree-action": "retype" }));
    items.append(...actions);
    details.append(summary, items);
    return details;
  }

  function renderNodes(nodes, full) {
    const list = doc.createElement("ul");
    list.className = "fl-tree-list";
    for (const node of nodes) {
      const item = doc.createElement("li");
      item.dataset.treeNode = node.id;
      item.dataset.nodeType = node.type;
      const row = doc.createElement("div");
      row.className = "fl-tree-row";
      if (node.type === "folder") {
        const open = expanded.has(node.id);
        const toggle = button("", "", {
          "data-tree-toggle": node.id,
          "aria-expanded": open ? "true" : "false",
        });
        const mark = icon("m9 6 6 6-6 6");
        mark.classList.add("fl-tree-chevron");
        const folderName = doc.createElement("span");
        folderName.textContent = node.name;
        toggle.append(mark, folderName);
        row.append(toggle, menu(node));
        item.append(row);
        if (Array.isArray(node.children) && node.children.length > 0) {
          const nested = renderNodes(node.children, full);
          nested.hidden = !open;
          item.append(nested);
        }
      } else {
        const path = nodePath(full, node.id);
        const openSection = button("", "", {
          "data-tree-section": node.id,
          title: path,
          "aria-description": path,
        });
        if (node.id === options.active()) openSection.setAttribute("aria-current", "true");
        if (node.type === "global-section") openSection.append(globe());
        const label = doc.createElement("span");
        label.className = "fl-tree-node__name";
        label.textContent = node.name;
        openSection.append(label);
        if (node.type === "global-section") {
          const status = doc.createElement("span");
          status.className = "fl-sr";
          status.textContent = "Глобальный раздел";
          openSection.append(status);
        }
        row.append(openSection, menu(node));
        item.append(row);
      }
      list.append(item);
    }
    return list;
  }

  function paint() {
    const nodes = tree();
    rememberFolders(nodes);
    body.replaceChildren();
    if (nodes.length === 0) {
      const empty = doc.createElement("p");
      empty.className = "fl-muted";
      empty.textContent = "В проекте нет разделов";
      body.append(empty);
      return;
    }
    body.append(renderNodes(nodes, nodes));
  }

  function apply(next) {
    if (!next) return false;
    options.apply(next);
    return true;
  }

  function askName(title, initial, hint, kind) {
    nameTitle.textContent = title;
    nameInput.value = initial ?? "";
    nameError.hidden = !hint;
    nameError.textContent = hint ?? "";
    const section = kind === "section";
    createType.hidden = !section;
    nameSubmit.textContent = section ? "Создать" : "Сохранить";
    if (section) {
      for (const radio of createType.querySelectorAll("input")) radio.checked = radio.value === "section";
    }
    nameDialog.returnValue = "";
    nameDialog.showModal();
    nameInput.focus();
    nameInput.select();
    return new Promise((resolve) => {
      const finish = () => {
        nameDialog.removeEventListener("close", finish);
        resolve(nameDialog.returnValue === "ok" ? nameInput.value : null);
      };
      nameDialog.addEventListener("close", finish);
    });
  }

  nameForm.addEventListener("submit", (event) => {
    const submitter = event.submitter;
    if (submitter?.value !== "ok") return;
    if (validName(nameInput.value)) return;
    event.preventDefault();
    nameError.hidden = false;
    nameError.textContent = "Имя — строка от 1 до 120 символов без управляющих знаков";
  });

  function chosenType() {
    return createType.querySelector("input:checked")?.value === "global-section" ? "global-section" : "section";
  }

  async function commit(title, initial, change, kind) {
    let value = initial;
    let hint = "";
    while (true) {
      const answer = await askName(title, value, hint, kind);
      if (answer === null) return;
      value = answer;
      try {
        const next = change(value);
        if (!next) {
          hint = "Не удалось сохранить имя";
          continue;
        }
        apply(next);
        return;
      } catch (error) {
        if (!(error instanceof ConfigError) && !(error instanceof Error)) throw error;
        hint = messageOf(error);
      }
    }
  }

  function createFolder(parentId, index) {
    if (parentId) expanded.add(parentId);
    return commit("Новая папка", "Новая папка", (name) => addDraftFolder(options.snapshot(), { name, parentId, index }));
  }

  function createSection(parentId, index) {
    if (parentId) expanded.add(parentId);
    return commit("Новый раздел", "Новый раздел", (name) => addDraftSection(options.snapshot(), {
      name,
      type: chosenType(),
      parentId,
      index,
    }), "section");
  }

  function rename(id) {
    const current = locate(tree(), id);
    if (!current) return;
    return commit("Переименовать", current.node.name, (name) => renameDraftNode(options.snapshot(), id, name));
  }

  function destinationOptions(id) {
    const choices = [{ id: "", label: "Корень проекта" }];
    const visit = (nodes, trail) => {
      for (const node of nodes ?? []) {
        if (node.id === id) continue;
        if (node.type !== "folder") continue;
        const label = [...trail, node.name].join(" / ");
        choices.push({ id: node.id, label });
        visit(node.children, [...trail, node.name]);
      }
    };
    visit(tree(), []);
    return choices;
  }

  function askMove(id, name, hint) {
    const choices = destinationOptions(id);
    moveChoice = null;
    moveTarget.replaceChildren();
    for (const choice of choices) {
      const option = doc.createElement("button");
      option.type = "button";
      option.className = "fl-button";
      option.textContent = choice.label;
      option.addEventListener("click", () => {
        moveChoice = choice.id;
        moveDialog.close("ok");
      });
      moveTarget.append(option);
    }
    moveError.hidden = !hint;
    moveError.textContent = hint ?? "";
    moveDialog.querySelector("#tree-move-title").textContent = `Переместить «${name}»`;
    moveDialog.returnValue = "";
    moveDialog.showModal();
    moveTarget.querySelector("button")?.focus();
    return new Promise((resolve) => {
      const finish = () => {
        moveDialog.removeEventListener("close", finish);
        resolve(moveDialog.returnValue === "ok" ? moveChoice : null);
      };
      moveDialog.addEventListener("close", finish);
    });
  }

  async function move(id) {
    let hint = "";
    while (true) {
      const current = locate(tree(), id);
      if (!current) return;
      const parentId = await askMove(id, current.node.name, hint);
      if (parentId === null) return;
      try {
        const next = moveDraftNode(options.snapshot(), id, parentId === "" ? null : parentId);
        if (!next) {
          hint = "Не удалось переместить";
          continue;
        }
        apply(next);
        return;
      } catch (error) {
        if (!(error instanceof ConfigError) && !(error instanceof Error)) throw error;
        hint = messageOf(error);
      }
    }
  }

  body.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-tree-toggle]");
    if (toggle && body.contains(toggle)) {
      const id = toggle.dataset.treeToggle;
      if (expanded.has(id)) expanded.delete(id);
      else expanded.add(id);
      paint();
      body.querySelector(`[data-tree-toggle="${id}"]`)?.focus();
      return;
    }
    const section = event.target.closest("[data-tree-section]");
    if (section && body.contains(section)) {
      options.open(section.dataset.treeSection);
      return;
    }
    const action = event.target.closest("[data-tree-action]");
    if (!action || !body.contains(action)) return;
    const id = action.closest("[data-tree-node]")?.dataset.treeNode;
    const placed = id ? locate(tree(), id) : null;
    if (!placed) return;
    const inside = placed.node.type === "folder";
    const parentId = inside ? placed.node.id : placed.parentId;
    const index = inside ? placed.node.children.length : placed.index + 1;
    if (action.dataset.treeAction === "folder") createFolder(parentId, index);
    else if (action.dataset.treeAction === "section") createSection(parentId, index);
    else if (action.dataset.treeAction === "rename") rename(id);
    else if (action.dataset.treeAction === "move") move(id);
    else if (action.dataset.treeAction === "retype") changeType(id);
  });

  root.querySelector("[data-tree-root='folder']")?.addEventListener("click", () => createFolder(null));
  root.querySelector("[data-tree-root='section']")?.addEventListener("click", () => createSection(null));
  root.querySelector("[data-tree-close]")?.addEventListener("click", () => closePanel());
  openButton.addEventListener("click", () => {
    if (narrow() && root.dataset.open === "true") closePanel();
    else openPanel(openButton);
  });
  backdrop.addEventListener("click", () => closePanel());
  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || root.dataset.open !== "true" || !narrow()) return;
    if (doc.querySelector("dialog[open]")) return;
    event.preventDefault();
    closePanel();
  });
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || root.dataset.open !== "true" || !narrow()) return;
    const items = focusables();
    if (items.length === 0) return;
    const first = items[0];
    const last = items.at(-1);
    if (event.shiftKey && doc.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && doc.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  media.addEventListener("change", () => {
    if (!narrow()) {
      restoreOverlay();
      root.dataset.open = "false";
    }
    syncRole();
  });

  function selectedType() {
    return typeDialog.querySelector("input[name='section-type']:checked")?.value === "global-section"
      ? "global-section"
      : "section";
  }

  function paintTypePreview() {
    const id = typeTarget;
    if (!id) return;
    const preview = previewTypeChange(options.snapshot(), id, selectedType());
    typeIssue = preview.ok ? null : (preview.diagnostics?.[0] ?? null);
    typeApply.disabled = preview.ok !== true;
    typeError.hidden = preview.ok === true;
    typeJump.hidden = !typeIssue;
    if (!preview.ok) {
      typePreview.replaceChildren();
      typeError.textContent = preview.diagnostics?.[0]?.message || preview.message || "Не удалось рассчитать смену типа";
      return;
    }
    typeError.textContent = "";
    const titles = [
      ["becomeGlobal", "Станут глобальными"],
      ["becomeLocal", "Станут локальными"],
      ["stayGlobal", "Останутся глобальными"],
    ];
    typePreview.replaceChildren();
    for (const [key, title] of titles) {
      const heading = doc.createElement("h3");
      heading.textContent = title;
      const list = doc.createElement("ul");
      const rows = preview.groups[key] ?? [];
      if (rows.length === 0) {
        const item = doc.createElement("li");
        item.textContent = "Нет";
        list.append(item);
      } else {
        for (const row of rows) {
          const item = doc.createElement("li");
          const names = row.sections.filter(Boolean).join(", ");
          let text = row.name;
          if (names) text += ` — ${names}`;
          if (key === "stayGlobal" && row.others.length > 0) text += `. Ещё использует ${row.others.join(", ")}`;
          item.textContent = text;
          list.append(item);
        }
      }
      typePreview.append(heading, list);
    }
  }

  function changeType(id) {
    const current = locate(tree(), id);
    if (!current || current.node.type === "folder") return;
    typeTarget = id;
    typeTitle.textContent = `Изменить тип «${current.node.name}»`;
    const next = current.node.type === "global-section" ? "section" : "global-section";
    for (const radio of typeDialog.querySelectorAll("input[name='section-type']")) {
      radio.checked = radio.value === next;
    }
    paintTypePreview();
    typeDialog.returnValue = "";
    typeDialog.showModal();
    typeDialog.querySelector("input[name='section-type']:checked")?.focus();
  }

  let pendingApply = null;
  typeDialog.addEventListener("change", (event) => {
    if (event.target?.name !== "section-type") return;
    paintTypePreview();
  });
  typeApply.addEventListener("click", () => {
    if (typeApply.disabled || !typeTarget) return;
    pendingApply = { id: typeTarget, type: selectedType() };
    typeDialog.close("apply");
  });
  typeJump.addEventListener("click", () => {
    const issue = typeIssue;
    pendingApply = null;
    typeDialog.close("cancel");
    if (issue) options.onIssue?.(issue);
  });
  typeDialog.addEventListener("close", () => {
    const pending = pendingApply;
    pendingApply = null;
    typeTarget = null;
    if (!pending?.id || !pending.type) return;
    try {
      const next = retypeDraftSection(options.snapshot(), pending.id, pending.type);
      if (next) apply(next);
    } catch (error) {
      if (!(error instanceof ConfigError) && !(error instanceof Error)) throw error;
    }
  });

  return { refresh: paint, openPanel, closePanel, changeType };
}
