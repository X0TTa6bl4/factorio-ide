/** Дерево папок и разделов. Мутации дерева выполняет страница. */

import { ConfigError } from "../../src/errors.js";
import {
  addDraftFolder,
  addDraftSection,
  duplicateDraftSection,
  moveDraftNode,
  removeDraftNode,
  renameDraftNode,
  retypeDraftSection,
  SECTION_NAME_HINT,
  sectionNameProblem,
} from "../../src/project-sections.js";
import { previewTypeChange } from "../../src/section-compile.js";
import { showPageDialog } from "../../ui/scripts/page-dialog.js";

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

function ancestorIds(nodes, id, trail = []) {
  for (const node of nodes ?? []) {
    if (node.id === id) return trail;
    if (Array.isArray(node.children)) {
      const nested = ancestorIds(node.children, id, [...trail, node.id]);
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
  let reportFolders = false;

  const backdrop = doc.createElement("button");
  backdrop.type = "button";
  backdrop.className = "fl-project-tree__backdrop";
  backdrop.hidden = true;
  backdrop.setAttribute("aria-label", "Закрыть дерево");
  doc.body.append(backdrop);

  const nameDialog = doc.createElement("dialog");
  nameDialog.id = "tree-name-dialog";
  nameDialog.className = "fl-dialog fl-dialog--name";
  nameDialog.setAttribute("aria-labelledby", "tree-name-title");
  nameDialog.innerHTML = `
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="tree-name-title">Название</h2>
      </div>
      <div class="fl-panel__body fl-stack">
        <div class="fl-field">
          <label id="tree-name-label" for="tree-name-input">Название</label>
          <input class="fl-input" id="tree-name-input" name="name" type="text" maxlength="120" autocomplete="off" spellcheck="false">
          <p class="fl-field__hint" id="tree-name-hint" hidden>${SECTION_NAME_HINT}</p>
          <p class="fl-field__error fl-red" id="tree-name-error" hidden></p>
        </div>
        <fieldset class="fl-stack" id="tree-create-type" hidden>
          <legend>Тип раздела</legend>
          <label class="fl-check"><input type="radio" name="create-type" value="section" checked>Локальный</label>
          <label class="fl-check"><input type="radio" name="create-type" value="global-section">Глобальный</label>
          <p class="fl-field__hint" id="tree-create-hint">Все провода раздела доступны во всём проекте. Провода с такими же именами объединяются.</p>
        </fieldset>
      </div>
      <div class="fl-panel__foot fl-dialog__actions">
        <button class="fl-button fl-button--primary" id="tree-name-submit" type="submit" value="ok">Сохранить</button>
        <button class="fl-button" type="submit" value="cancel" formnovalidate>Отмена</button>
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
  const deleteDialog = doc.createElement("dialog");
  deleteDialog.id = "tree-delete-dialog";
  deleteDialog.className = "fl-dialog fl-dialog--name";
  deleteDialog.setAttribute("aria-labelledby", "tree-delete-title");
  deleteDialog.innerHTML = `
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="tree-delete-title">Удалить</h2>
      </div>
      <div class="fl-panel__body fl-stack">
        <p id="tree-delete-prompt">Введите имя, чтобы подтвердить удаление.</p>
        <label class="fl-field">Имя
          <input class="fl-input" id="tree-delete-input" name="name" type="text" maxlength="120" autocomplete="off" spellcheck="false">
        </label>
        <p class="fl-field__hint" id="tree-delete-error" hidden></p>
      </div>
      <div class="fl-panel__foot fl-dialog__actions">
        <button class="fl-button" id="tree-delete-submit" type="submit" value="ok">Удалить</button>
        <button class="fl-button" type="submit" value="cancel" formnovalidate>Отмена</button>
      </div>
    </form>`;
  doc.body.append(nameDialog, moveDialog, typeDialog, deleteDialog);
  const rowMenu = doc.createElement("div");
  rowMenu.id = "tree-row-menu";
  rowMenu.className = "fl-tree-menu";
  rowMenu.hidden = true;
  rowMenu.setAttribute("role", "menu");
  doc.body.append(rowMenu);
  let menuTrigger = null;
  let menuNodeId = null;
  let focusRowId = null;
  const nameTitle = nameDialog.querySelector("#tree-name-title");
  const nameLabel = nameDialog.querySelector("#tree-name-label");
  const nameInput = nameDialog.querySelector("#tree-name-input");
  const nameHint = nameDialog.querySelector("#tree-name-hint");
  const nameError = nameDialog.querySelector("#tree-name-error");
  const nameForm = nameDialog.querySelector("form");
  const nameSubmit = nameDialog.querySelector("#tree-name-submit");
  const createType = nameDialog.querySelector("#tree-create-type");
  let nameCheck = { section: false, exceptId: null };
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
  const deleteTitle = deleteDialog.querySelector("#tree-delete-title");
  const deleteInput = deleteDialog.querySelector("#tree-delete-input");
  const deleteError = deleteDialog.querySelector("#tree-delete-error");
  const deleteForm = deleteDialog.querySelector("form");
  let deleteExpected = "";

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

  function folderIds(nodes) {
    const ids = [];
    walk(nodes, (node) => {
      if (node.type === "folder" && expanded.has(node.id)) ids.push(node.id);
    });
    return ids;
  }

  function restoreFolders(ids) {
    expanded.clear();
    known.clear();
    if (!Array.isArray(ids)) return;
    const open = new Set(ids);
    walk(tree(), (node) => {
      if (node.type !== "folder") return;
      known.add(node.id);
      if (open.has(node.id)) expanded.add(node.id);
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

  function svg(paths, className) {
    const node = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    node.setAttribute("viewBox", "0 0 24 24");
    node.setAttribute("aria-hidden", "true");
    if (className) node.setAttribute("class", className);
    for (const path of paths) {
      const shape = doc.createElementNS("http://www.w3.org/2000/svg", "path");
      shape.setAttribute("d", path);
      node.append(shape);
    }
    return node;
  }

  function typeIcon(kind) {
    if (kind === "folder") return svg(["M3.5 7.5h5.2l1.8 2H20.5v9H3.5Z"], "fl-tree-folder");
    if (kind === "global-section") return globe();
    return svg(["M6 3.5h7.5L18.5 8.5V20.5H6Z", "M13.5 3.5V8.5h5"], "fl-tree-sheet");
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

  function viewportBox() {
    const view = doc.defaultView;
    const visual = view.visualViewport;
    return {
      left: visual?.offsetLeft ?? 0,
      top: visual?.offsetTop ?? 0,
      width: visual?.width ?? view.innerWidth,
      height: visual?.height ?? view.innerHeight,
    };
  }

  function placeRowMenu(anchor) {
    const margin = 8;
    const gap = 4;
    const view = viewportBox();
    const rect = anchor.getBoundingClientRect();
    const size = rowMenu.getBoundingClientRect();
    const spaceRight = view.left + view.width - rect.right - margin;
    const spaceLeft = rect.left - view.left - margin;
    const spaceBelow = view.top + view.height - rect.top - margin;
    const preferredLeft = spaceRight >= size.width || spaceRight >= spaceLeft
      ? rect.right + gap
      : rect.left - gap - size.width;
    const preferredTop = spaceBelow >= size.height ? rect.top : rect.bottom - size.height;
    const minLeft = view.left + margin;
    const maxLeft = view.left + view.width - margin - size.width;
    const minTop = view.top + margin;
    const maxTop = view.top + view.height - margin - size.height;
    const left = Math.min(Math.max(preferredLeft, minLeft), Math.max(minLeft, maxLeft));
    const top = Math.min(Math.max(preferredTop, minTop), Math.max(minTop, maxTop));
    rowMenu.style.left = `${Math.round(left)}px`;
    rowMenu.style.top = `${Math.round(top)}px`;
  }

  function closeRowMenu(restore) {
    if (rowMenu.hidden) return;
    const trigger = menuTrigger;
    const inside = rowMenu.contains(doc.activeElement);
    rowMenu.hidden = true;
    rowMenu.replaceChildren();
    menuTrigger = null;
    menuNodeId = null;
    if (trigger?.isConnected) trigger.setAttribute("aria-expanded", "false");
    if ((restore || inside) && trigger?.isConnected) trigger.focus();
  }

  function trackRowMenu() {
    if (rowMenu.hidden) return;
    if (!menuTrigger?.isConnected) {
      closeRowMenu(false);
      return;
    }
    const rect = menuTrigger.getBoundingClientRect();
    const host = body.getBoundingClientRect();
    const visible = rect.bottom > host.top + 1 && rect.top < host.bottom - 1;
    if (!visible) {
      closeRowMenu(false);
      return;
    }
    placeRowMenu(menuTrigger);
  }

  function openRowMenu(trigger, node) {
    if (menuTrigger === trigger && rowMenu.hidden === false) {
      closeRowMenu(true);
      return;
    }
    closeRowMenu(false);
    menuTrigger = trigger;
    menuNodeId = node.id;
    trigger.setAttribute("aria-expanded", "true");
    trigger.setAttribute("aria-controls", rowMenu.id);
    rowMenu.setAttribute("aria-label", `Действия, ${node.name}`);
    const actions = [
      ["folder", "Новая папка"],
      ["section", "Новый раздел"],
    ];
    if (node.type === "section" || node.type === "global-section") {
      actions.push(["copy", "Копировать раздел"]);
    }
    actions.push(["rename", "Переименовать"], ["move", "Переместить…"]);
    if (node.type !== "folder") actions.push(["retype", "Изменить тип…"]);
    const items = actions.map(([action, label]) => button("", label, {
      "data-tree-action": action,
      role: "menuitem",
    }));
    const block = removalBlock(node);
    const remove = button("", "Удалить", {
      "data-tree-action": "delete",
      role: "menuitem",
    });
    if (block) {
      remove.setAttribute("aria-disabled", "true");
      remove.title = block;
      remove.setAttribute("aria-label", `Удалить. ${block}`);
    }
    rowMenu.replaceChildren(...items, remove);
    rowMenu.hidden = false;
    placeRowMenu(trigger);
    rowMenu.querySelector("button")?.focus();
  }

  function rowActions(node) {
    return button("", "⋯", {
      "data-tree-menu": node.id,
      "aria-label": `Действия, ${node.name}`,
      "aria-haspopup": "menu",
      "aria-expanded": "false",
    });
  }

  function scheduleRowFocus(id) {
    if (!id) return;
    const view = doc.defaultView;
    const applyFocus = () => {
      if (!body.isConnected || doc.querySelector("dialog[open]")) return;
      const live = body.querySelector(`[data-tree-node="${CSS.escape(id)}"] [data-tree-menu]`);
      if (live) live.focus();
    };
    queueMicrotask(applyFocus);
    view.requestAnimationFrame(() => view.requestAnimationFrame(applyFocus));
  }

  function renderNodes(nodes, full, pathIds) {
    const list = doc.createElement("ul");
    list.className = "fl-tree-list";
    for (const node of nodes) {
      const item = doc.createElement("li");
      item.dataset.treeNode = node.id;
      item.dataset.nodeType = node.type;
      const row = doc.createElement("div");
      row.className = "fl-tree-row";
      if (pathIds.has(node.id)) row.dataset.treePath = "true";
      if (node.type === "folder") {
        const open = expanded.has(node.id);
        const toggle = button("", "", {
          "data-tree-toggle": node.id,
          "aria-expanded": open ? "true" : "false",
        });
        toggle.setAttribute("aria-description", "Папка");
        const mark = svg(["m9 6 6 6-6 6"], "fl-tree-chevron");
        const folderName = doc.createElement("span");
        folderName.textContent = node.name;
        toggle.append(mark, typeIcon("folder"), folderName);
        row.append(toggle, rowActions(node));
        item.append(row);
        if (Array.isArray(node.children) && node.children.length > 0) {
          const nested = renderNodes(node.children, full, pathIds);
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
        const current = node.id === options.active();
        if (current) openSection.setAttribute("aria-current", "true");
        openSection.append(typeIcon(node.type));
        const label = doc.createElement("span");
        label.className = "fl-tree-node__name";
        label.textContent = node.name;
        if (current) label.dataset.sectionName = "";
        openSection.append(label);
        if (node.type === "global-section") {
          const status = doc.createElement("span");
          status.className = "fl-sr";
          status.textContent = "Глобальный раздел";
          if (current) status.dataset.sectionKind = "";
          openSection.append(status);
        } else {
          openSection.setAttribute("aria-description", path ? `Локальный раздел. ${path}` : "Локальный раздел");
          if (current) {
            const kind = doc.createElement("span");
            kind.dataset.sectionKind = "";
            kind.hidden = true;
            openSection.append(kind);
          }
        }
        row.append(openSection, rowActions(node));
        item.append(row);
      }
      list.append(item);
    }
    return list;
  }

  function paint() {
    closeRowMenu(false);
    const nodes = tree();
    rememberFolders(nodes);
    body.replaceChildren();
    if (nodes.length === 0) {
      const empty = doc.createElement("p");
      empty.className = "fl-muted";
      empty.textContent = "В проекте нет разделов";
      body.append(empty);
    } else {
      const activeId = options.active();
      const pathIds = new Set(ancestorIds(nodes, activeId) ?? []);
      if (activeId) pathIds.add(activeId);
      body.append(renderNodes(nodes, nodes, pathIds));
    }
    if (!reportFolders) return;
    reportFolders = false;
    options.onFolders?.(folderIds(nodes));
  }

  function apply(next) {
    if (!next) return false;
    options.apply(next);
    return true;
  }

  function showNameError(message) {
    const invalid = Boolean(message);
    nameError.hidden = !invalid;
    nameError.textContent = message ?? "";
    if (invalid) nameInput.setAttribute("aria-invalid", "true");
    else nameInput.removeAttribute("aria-invalid");
    const described = [];
    if (!nameHint.hidden) described.push(nameHint.id);
    if (invalid) described.push(nameError.id);
    if (described.length > 0) nameInput.setAttribute("aria-describedby", described.join(" "));
    else nameInput.removeAttribute("aria-describedby");
  }

  function askName(title, initial, hint, kind, exceptId) {
    nameTitle.textContent = title;
    nameInput.value = initial ?? "";
    const creating = kind === "section";
    const copying = kind === "copy-section";
    const section = creating || copying || kind === "rename-section";
    nameCheck = { section, exceptId: exceptId ?? null };
    nameLabel.textContent = section ? "Имя раздела" : "Название";
    nameHint.hidden = !section;
    createType.hidden = !creating;
    nameSubmit.textContent = creating ? "Создать" : copying ? "Копировать" : "Сохранить";
    if (creating) {
      for (const radio of createType.querySelectorAll("input")) radio.checked = radio.value === "section";
    }
    showNameError(hint);
    nameDialog.returnValue = "";
    showPageDialog(nameDialog);
    nameInput.focus();
    if (!hint) nameInput.select();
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
    event.preventDefault();
    // Повторная отправка method=dialog в этом окне закрывает диалог без события close.
    const value = nameInput.value;
    if (nameCheck.section) {
      const problem = sectionNameProblem(value, tree(), { exceptId: nameCheck.exceptId });
      if (problem) {
        showNameError(problem.message);
        nameInput.focus();
        return;
      }
    } else if (!validName(value)) {
      showNameError("Имя — строка от 1 до 120 символов без управляющих знаков");
      nameInput.focus();
      return;
    }
    nameDialog.close("ok");
  });

  deleteForm.addEventListener("submit", (event) => {
    const submitter = event.submitter;
    if (submitter?.value !== "ok") return;
    event.preventDefault();
    if (deleteInput.value !== deleteExpected) {
      deleteError.hidden = false;
      deleteError.textContent = "Имя не совпадает";
      deleteInput.focus();
      return;
    }
    deleteDialog.close("ok");
  });

  function chosenType() {
    return createType.querySelector("input:checked")?.value === "global-section" ? "global-section" : "section";
  }

  async function commit(title, initial, change, kind, exceptId) {
    const rowId = focusRowId;
    focusRowId = null;
    let value = initial;
    let hint = "";
    while (true) {
      const answer = await askName(title, value, hint, kind, exceptId);
      if (answer === null) {
        scheduleRowFocus(rowId);
        return;
      }
      value = answer;
      try {
        const next = change(value);
        if (!next) {
          hint = "Не удалось сохранить имя";
          continue;
        }
        apply(next);
        scheduleRowFocus(rowId);
        return;
      } catch (error) {
        if (!(error instanceof ConfigError) && !(error instanceof Error)) throw error;
        hint = messageOf(error);
      }
    }
  }

  function createFolder(parentId, index) {
    if (parentId) expanded.add(parentId);
    return commit("Новая папка", "Новая папка", (name) => {
      const next = addDraftFolder(options.snapshot(), { name, parentId, index });
      if (next) reportFolders = true;
      return next;
    });
  }

  function suggestSectionName(nodes) {
    const taken = new Set();
    walk(nodes, (node) => {
      if (node.type === "section" || node.type === "global-section") taken.add(node.name);
    });
    if (!taken.has("Section")) return "Section";
    let index = 2;
    while (taken.has(`Section${index}`)) index += 1;
    return `Section${index}`;
  }

  function createSection(parentId, index) {
    if (parentId) expanded.add(parentId);
    return commit("Новый раздел", suggestSectionName(tree()), (name) => {
      const next = addDraftSection(options.snapshot(), {
        name,
        type: chosenType(),
        parentId,
        index,
      });
      if (next) reportFolders = true;
      return next;
    }, "section");
  }

  function copySection(id) {
    const current = locate(tree(), id);
    if (!current || (current.node.type !== "section" && current.node.type !== "global-section")) return;
    if (current.parentId) expanded.add(current.parentId);
    return commit(
      "Копировать раздел",
      current.node.name,
      (name) => {
        const next = duplicateDraftSection(options.snapshot(), id, name);
        if (next) reportFolders = true;
        return next;
      },
      "copy-section",
    );
  }

  function rename(id) {
    const current = locate(tree(), id);
    if (!current) return;
    const section = current.node.type === "section" || current.node.type === "global-section";
    return commit(
      "Переименовать",
      current.node.name,
      (name) => renameDraftNode(options.snapshot(), id, name),
      section ? "rename-section" : undefined,
      section ? id : null,
    );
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
    const rowId = focusRowId;
    focusRowId = null;
    let hint = "";
    while (true) {
      const current = locate(tree(), id);
      if (!current) {
        scheduleRowFocus(rowId);
        return;
      }
      const parentId = await askMove(id, current.node.name, hint);
      if (parentId === null) {
        scheduleRowFocus(rowId);
        return;
      }
      try {
        const next = moveDraftNode(options.snapshot(), id, parentId === "" ? null : parentId);
        if (!next) {
          hint = "Не удалось переместить";
          continue;
        }
        apply(next);
        scheduleRowFocus(rowId);
        return;
      } catch (error) {
        if (!(error instanceof ConfigError) && !(error instanceof Error)) throw error;
        hint = messageOf(error);
      }
    }
  }

  function removalBlock(node) {
    if (!node) return "Узел не найден";
    if (node.type === "folder") {
      return Array.isArray(node.children) && node.children.length > 0 ? "Сначала освободите папку" : "";
    }
    let count = 0;
    walk(tree(), (item) => {
      if (item.type === "section" || item.type === "global-section") count += 1;
    });
    return count <= 1 ? "Нельзя удалить последний раздел" : "";
  }

  function askDelete(name) {
    deleteExpected = name;
    deleteTitle.textContent = `Удалить «${name}»`;
    deleteInput.value = "";
    deleteError.hidden = true;
    deleteError.textContent = "";
    deleteDialog.returnValue = "";
    showPageDialog(deleteDialog);
    deleteInput.focus();
    return new Promise((resolve) => {
      const finish = () => {
        deleteDialog.removeEventListener("close", finish);
        resolve(deleteDialog.returnValue === "ok");
      };
      deleteDialog.addEventListener("close", finish);
    });
  }

  async function removeSelected(id) {
    const rowId = focusRowId;
    focusRowId = null;
    const placed = locate(tree(), id);
    if (!placed || removalBlock(placed.node)) {
      scheduleRowFocus(rowId);
      return;
    }
    const activeId = options.active();
    const parentId = placed.parentId;
    const confirmed = await askDelete(placed.node.name);
    if (!confirmed) {
      scheduleRowFocus(rowId || id);
      return;
    }
    try {
      const next = removeDraftNode(options.snapshot(), id);
      if (!next) {
        scheduleRowFocus(rowId || id);
        return;
      }
      const focusId = placed.node.type === "folder" || activeId !== id
        ? (parentId || next.active)
        : next.active;
      for (const folderId of ancestorIds(next.tree, focusId) ?? []) expanded.add(folderId);
      apply(next);
      scheduleRowFocus(focusId);
    } catch (error) {
      if (!(error instanceof ConfigError) && !(error instanceof Error)) throw error;
      scheduleRowFocus(rowId || id);
    }
  }

  function perform(id, action) {
    const placed = locate(tree(), id);
    if (!placed) return;
    focusRowId = id;
    const inside = placed.node.type === "folder";
    const parentId = inside ? placed.node.id : placed.parentId;
    const index = inside ? placed.node.children.length : placed.index + 1;
    if (action === "folder") createFolder(parentId, index);
    else if (action === "section") createSection(parentId, index);
    else if (action === "copy") copySection(id);
    else if (action === "rename") rename(id);
    else if (action === "move") move(id);
    else if (action === "retype") changeType(id);
    else if (action === "delete") removeSelected(id);
  }

  function collapseAll() {
    expanded.clear();
    walk(tree(), (node) => {
      if (node.type === "folder") known.add(node.id);
    });
    reportFolders = true;
    paint();
  }

  body.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-tree-menu]");
    if (trigger && body.contains(trigger)) {
      const id = trigger.closest("[data-tree-node]")?.dataset.treeNode;
      const placed = id ? locate(tree(), id) : null;
      if (placed) openRowMenu(trigger, placed.node);
      return;
    }
    const toggle = event.target.closest("[data-tree-toggle]");
    if (toggle && body.contains(toggle)) {
      const id = toggle.dataset.treeToggle;
      if (expanded.has(id)) expanded.delete(id);
      else expanded.add(id);
      reportFolders = true;
      paint();
      body.querySelector(`[data-tree-toggle="${CSS.escape(id)}"]`)?.focus();
      return;
    }
    const section = event.target.closest("[data-tree-section]");
    if (section && body.contains(section)) {
      options.open(section.dataset.treeSection);
    }
  });
  rowMenu.addEventListener("click", (event) => {
    const action = event.target.closest("[data-tree-action]");
    if (!action || !rowMenu.contains(action)) return;
    const id = menuNodeId;
    const blocked = action.getAttribute("aria-disabled") === "true";
    closeRowMenu(blocked);
    if (blocked || !id) return;
    perform(id, action.dataset.treeAction);
  });
  rowMenu.addEventListener("keydown", (event) => {
    const items = [...rowMenu.querySelectorAll("button")];
    if (items.length === 0) return;
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const index = items.indexOf(doc.activeElement);
    const next = event.key === "Home" ? 0
      : event.key === "End" ? items.length - 1
      : event.key === "ArrowDown" ? (index + 1) % items.length
      : (index - 1 + items.length) % items.length;
    items[next]?.focus();
  });

  root.querySelector("[data-tree-root='folder']")?.addEventListener("click", () => {
    focusRowId = null;
    createFolder(null);
  });
  root.querySelector("[data-tree-root='section']")?.addEventListener("click", () => {
    focusRowId = null;
    createSection(null);
  });
  root.querySelector("[data-tree-collapse]")?.addEventListener("click", () => collapseAll());
  root.querySelector("[data-tree-close]")?.addEventListener("click", () => closePanel());
  openButton.addEventListener("click", () => {
    if (narrow() && root.dataset.open === "true") closePanel();
    else openPanel(openButton);
  });
  backdrop.addEventListener("click", () => closePanel());
  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || doc.querySelector("dialog[open]")) return;
    if (rowMenu.hidden === false) {
      event.preventDefault();
      closeRowMenu(true);
      return;
    }
    if (root.dataset.open !== "true" || !narrow()) return;
    event.preventDefault();
    closePanel();
  });
  doc.addEventListener("pointerdown", (event) => {
    if (rowMenu.hidden) return;
    if (rowMenu.contains(event.target)) return;
    if (event.target.closest?.("[data-tree-menu]")) return;
    closeRowMenu(false);
  });
  body.addEventListener("scroll", trackRowMenu, { passive: true });
  doc.defaultView.addEventListener("resize", trackRowMenu);
  doc.defaultView.visualViewport?.addEventListener("resize", trackRowMenu);
  doc.defaultView.visualViewport?.addEventListener("scroll", trackRowMenu);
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
    const rowId = focusRowId;
    pendingApply = null;
    focusRowId = null;
    typeTarget = null;
    if (pending?.id && pending.type) {
      try {
        const next = retypeDraftSection(options.snapshot(), pending.id, pending.type);
        if (next) apply(next);
      } catch (error) {
        if (!(error instanceof ConfigError) && !(error instanceof Error)) throw error;
      }
    }
    scheduleRowFocus(rowId);
  });

  return { refresh: paint, openPanel, closePanel, changeType, restoreFolders };
}
