/** Макеты руководства: те же виджеты библиотеки, без схемы, Worker и черновика. */

import { mountCompact } from "../../ui/scripts/compact.js";
import { mountWidgets } from "../../ui/scripts/widgets.js";

const SVG = "http://www.w3.org/2000/svg";

const PLAY = "m8 5 11 7-11 7Z";
const FORMAT = "M4 6h16M4 12h10M4 18h13";
const UNDO = ["M8.5 7.5 4 12l4.5 4.5", "M4 12h9c3.5 0 6 2.2 6 5.2S16.5 22 13 22H10"];
const REDO = ["m15.5 7.5 4.5 4.5-4.5 4.5", "M20 12h-9c-3.5 0-6 2.2-6 5.2S7.5 22 11 22h3"];

function icon(paths) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 24 24");
  for (const d of paths) {
    const node = document.createElementNS(SVG, "path");
    node.setAttribute("d", d);
    svg.append(node);
  }
  return svg;
}

function usesMacShortcut() {
  const platform = navigator.userAgentData?.platform ?? navigator.platform ?? "";
  return /mac/i.test(platform) || /Mac OS X/i.test(navigator.userAgent);
}

function shortcutLabels() {
  if (usesMacShortcut()) {
    return {
      format: "Форматировать код · ⌥⌘L",
      undo: "Отменить правку · ⌘Z",
      redo: "Повторить правку · ⇧⌘Z",
    };
  }
  return {
    format: "Форматировать код · Ctrl+Alt+L",
    undo: "Отменить правку · Ctrl+Z",
    redo: "Повторить правку · Ctrl+Y",
  };
}

function toolbarExample() {
  const bar = document.createElement("section");
  bar.className = "fl-compact-toolbar";
  bar.dataset.compactToolbar = "";
  bar.setAttribute("aria-label", "Пример пульта");
  const actions = document.createElement("div");
  actions.className = "fl-toolbar__actions";
  actions.append(
    demoButton("docs-demo-back", "Шаг назад", "m19 5-10 7 10 7ZM5 5v14", { back: true, disabled: true }),
    demoButton("docs-demo-play", "Запустить", PLAY, { play: true, primary: true }),
    demoButton("docs-demo-step", "Шаг", "m5 5 10 7-10 7ZM19 5v14", { step: true }),
  );
  const tail = document.createElement("div");
  tail.className = "fl-compact-toolbar__tail";
  const speedName = document.createElement("span");
  speedName.id = "docs-demo-speed-name";
  speedName.className = "fl-sr";
  speedName.textContent = "Скорость";
  const speed = document.createElement("div");
  speed.id = "docs-demo-speed";
  speed.className = "fl-selectbox fl-selectbox--compact";
  speed.dataset.select = "";
  speed.dataset.label = "Скорость";
  speed.dataset.labelId = "docs-demo-speed-name";
  speed.dataset.menuTitle = "Скорость";
  speed.dataset.menuWidth = "144";
  speed.dataset.value = "1";
  speed.dataset.options = "1:1 тик/с|2:2 тик/с|4:4 тик/с|10:10 тик/с";
  speed.dataset.valueOnly = "";
  const reset = demoButton("docs-demo-reset", "Сброс", "M4 10a8 8 0 1 1 0 5M4 4v6h6", { reset: true });
  const tickName = document.createElement("span");
  tickName.id = "docs-demo-tick-name";
  tickName.className = "fl-sr";
  tickName.textContent = "Текущий тик";
  const tick = document.createElement("output");
  tick.className = "fl-compact-tick";
  tick.dataset.demoTick = "";
  tick.setAttribute("aria-labelledby", "docs-demo-tick-name");
  tick.textContent = "0";
  const status = document.createElement("span");
  status.className = "fl-sr";
  status.dataset.demoRunStatus = "";
  status.setAttribute("role", "status");
  status.textContent = "Приостановлено";
  tail.append(speedName, speed, reset, tickName, tick);
  bar.append(actions, tail, status);
  return bar;
}

function demoButton(id, label, path, flags) {
  const button = document.createElement("button");
  button.type = "button";
  button.id = id;
  button.className = flags.primary ? "fl-button fl-button--icon fl-button--primary" : "fl-button fl-button--icon";
  button.setAttribute("aria-label", label);
  button.title = label;
  if (flags.play) button.setAttribute("aria-pressed", "false");
  if (flags.disabled) button.disabled = true;
  if (flags.back) button.dataset.demoBack = "";
  if (flags.play) button.dataset.demoPlay = "";
  if (flags.step) button.dataset.demoStep = "";
  if (flags.reset) button.dataset.demoReset = "";
  button.append(icon([path]));
  return button;
}

function editExample() {
  const labels = shortcutLabels();
  const stack = document.createElement("div");
  stack.className = "fl-docs__example-stack";
  stack.append(
    editRow("Код", "Редактирование кода", [
      tipButton("docs-demo-format", "Форматировать код", labels.format, FORMAT, false),
      tipButton("docs-demo-undo", "Отменить правку", labels.undo, UNDO, true),
      tipButton("docs-demo-redo", "Повторить правку", labels.redo, REDO, true),
    ]),
    editRow("События", "Форматирование сценария", [
      tipButton("docs-demo-format-events", "Форматировать код", labels.format, FORMAT, true),
    ]),
  );
  return stack;
}

function editRow(title, groupLabel, controls) {
  const row = document.createElement("div");
  row.className = "fl-docs__example-row";
  const name = document.createElement("span");
  name.className = "fl-docs__example-label";
  name.textContent = title;
  const group = document.createElement("div");
  group.className = "fl-work-edit";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", groupLabel);
  group.append(...controls);
  row.append(name, group);
  return row;
}

function tipButton(id, label, tip, paths, disabled) {
  const host = document.createElement("span");
  host.className = "fl-tip";
  host.dataset.tooltip = "";
  const button = document.createElement("button");
  button.type = "button";
  button.id = id;
  button.className = "fl-button fl-button--icon";
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-describedby", `${id}-tip`);
  if (disabled) button.disabled = true;
  button.append(icon(Array.isArray(paths) ? paths : [paths]));
  const tooltip = document.createElement("span");
  tooltip.className = "fl-tooltip";
  tooltip.id = `${id}-tip`;
  tooltip.setAttribute("role", "tooltip");
  tooltip.textContent = tip;
  host.append(button, tooltip);
  return host;
}

function diagnosticExample() {
  const stack = document.createElement("div");
  stack.className = "fl-stack";
  const ok = document.createElement("div");
  ok.className = "fl-diagnostic";
  ok.dataset.count = "0";
  const okText = document.createElement("p");
  okText.className = "fl-diagnostic__ok";
  okText.setAttribute("role", "status");
  okText.textContent = "Код проверен";
  ok.append(okText);

  const error = document.createElement("div");
  error.className = "fl-diagnostic";
  error.dataset.diagnostic = "";
  error.dataset.count = "1";
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.id = "docs-demo-diag";
  trigger.className = "fl-diagnostic__trigger";
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", "docs-demo-diagnostics");
  trigger.setAttribute("aria-label", "1 ошибка. Код · первая схема · signals · строка 2, столбец 12. Неизвестный путь.");
  const badge = document.createElement("span");
  badge.className = "fl-diagnostic__badge";
  badge.setAttribute("aria-hidden", "true");
  const triangle = icon(["m12 3 10 18H2Z"]);
  triangle.classList.add("fl-diagnostic__triangle");
  const count = document.createElement("span");
  count.className = "fl-diagnostic__count";
  count.textContent = "1";
  badge.append(triangle, count);
  const text = document.createElement("span");
  text.className = "fl-diagnostic__text";
  trigger.append(badge, text);
  const panel = document.createElement("div");
  panel.id = "docs-demo-diagnostics";
  panel.className = "fl-diagnostic__panel";
  panel.hidden = true;
  const inner = document.createElement("div");
  inner.className = "fl-diagnostic__panel-inner";
  const line = document.createElement("p");
  line.textContent = "Код · первая схема · signals · строка 2, столбец 12. Неизвестный путь.";
  const jump = document.createElement("button");
  jump.type = "button";
  jump.className = "fl-button fl-button--small";
  jump.dataset.docExampleJump = "";
  jump.textContent = "К месту";
  const note = document.createElement("p");
  note.className = "fl-docs__example-note";
  note.dataset.docExampleNote = "";
  note.setAttribute("role", "status");
  inner.append(line, jump, note);
  panel.append(inner);
  error.append(trigger, panel);
  stack.append(ok, error);
  return stack;
}

const BUILDERS = {
  toolbar: toolbarExample,
  edit: editExample,
  diagnostic: diagnosticExample,
};

export function renderDocExample(block) {
  const build = BUILDERS[block.example];
  if (!build) throw new Error(`Неизвестный пример руководства: ${block.example}`);
  const figure = document.createElement("figure");
  figure.className = "fl-docs__example";
  figure.dataset.docExample = block.example;
  const caption = document.createElement("figcaption");
  caption.textContent = block.caption;
  figure.append(caption, build());
  return figure;
}

function closeHiddenExamples(root) {
  root.querySelectorAll("[data-doc-article][hidden] [data-select][data-open='true']").forEach((widget) => {
    const button = widget.querySelector(".fl-selectbox__control");
    const popover = widget.querySelector(".fl-selectbox__popover");
    widget.dataset.open = "false";
    button?.setAttribute("aria-expanded", "false");
    button?.removeAttribute("aria-activedescendant");
    if (popover?.matches(":popover-open")) popover.hidePopover();
  });
  root.querySelectorAll("[data-doc-article][hidden] [data-tooltip] .fl-tooltip[data-open='true']").forEach((tip) => {
    delete tip.dataset.open;
    tip.style.left = "";
    tip.style.top = "";
  });
}

export function mountDocExamples(root) {
  if (root.dataset.docExamples === "true") return;
  root.dataset.docExamples = "true";
  root.querySelectorAll("[data-doc-example]").forEach((example) => mountWidgets(example));
  mountCompact(root);
  root.querySelectorAll("[data-doc-example-jump]").forEach((button) => {
    button.addEventListener("click", () => {
      const note = button.closest("[data-doc-example]")?.querySelector("[data-doc-example-note]");
      if (note) note.textContent = "Пример не открывает редактор.";
    });
  });
  const articles = root.querySelector("[data-doc-articles]");
  if (!articles) return;
  const observer = new MutationObserver(() => closeHiddenExamples(articles));
  observer.observe(articles, { attributes: true, subtree: true, attributeFilter: ["hidden"] });
}
