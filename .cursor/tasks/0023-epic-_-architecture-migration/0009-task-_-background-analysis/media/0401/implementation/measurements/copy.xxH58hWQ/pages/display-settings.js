/** Раздел «Настройки»: размер кода и визуальный перенос. Тот же экран для всех страниц. */

import { formatTypePreview } from "../src/config-format.js";
import { formattingTypes } from "../src/config-schema.js";
import {
  DISPLAY_DEFAULTS,
  DISPLAY_FONT_SIZES,
  DISPLAY_PREFERENCES_EVENT,
  createPreferencesSession,
  normalizePreferences,
} from "../src/preferences.js";
import { mountWidgets } from "../ui/scripts/widgets.js";
import { browserDraftAccess } from "./browser-storage.js";
import { installSettingsScreen, openSettingsScreen } from "./settings-screen.js";

const FORMAT_MODE_LABELS = Object.freeze([
  ["default", "Автоматически"],
  ["line", "В одну строку"],
  ["fields", "По полю на строку"],
  ["custom", "Свои переносы"],
]);

const FORMAT_HINT = "Исходник меняет команда «Форматировать код».";

export function applyDisplayPreferences(preferences, root = document.documentElement) {
  const next = normalizePreferences(preferences);
  root.style.setProperty("--fl-code-size", `${next.fontSize}px`);
  root.dataset.codeWrap = next.wrap ? "on" : "off";
  root.querySelectorAll(".fl-editor textarea").forEach((area) => {
    const wrap = next.wrap ? "soft" : "off";
    if (area.wrap === wrap) return;
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const direction = area.selectionDirection;
    const top = area.scrollTop;
    area.wrap = wrap;
    if (Number.isInteger(start) && Number.isInteger(end)) {
      area.setSelectionRange(start, end, direction);
    }
    if (area.scrollTop !== top) area.scrollTop = top;
  });
  root.dispatchEvent(new CustomEvent(DISPLAY_PREFERENCES_EVENT, { detail: next, bubbles: true }));
}

function field(className, text) {
  const node = document.createElement("p");
  node.className = className;
  node.textContent = text;
  return node;
}

export function createDisplaySettingsForm(session, options = {}) {
  const layout = options.layout === "dialog" ? "dialog" : "screen";
  const form = document.createElement("form");
  form.className = "fl-settings";
  form.dataset.settingsForm = "true";
  if (layout === "dialog") form.method = "dialog";

  let title = null;
  let close = null;
  let head = null;
  if (layout === "dialog") {
    head = document.createElement("div");
    head.className = "fl-panel__head";
    title = document.createElement("h2");
    title.id = "display-settings-title";
    title.textContent = "Настройки";
    close = document.createElement("button");
    close.className = "fl-button fl-button--icon fl-button--quiet";
    close.type = "submit";
    close.value = "cancel";
    close.setAttribute("aria-label", "Закрыть");
    close.textContent = "×";
    head.append(title, close);
  } else {
    title = document.createElement("h2");
    title.id = "display-settings-title";
    title.className = "fl-sr";
    title.textContent = "Редактор";
  }

  const body = document.createElement("div");
  body.className = "fl-panel__body fl-stack";

  const sizes = document.createElement("fieldset");
  sizes.className = "fl-settings__sizes";
  const legend = document.createElement("legend");
  legend.textContent = "Размер кода";
  const choices = document.createElement("div");
  choices.className = "fl-settings__choices";
  const radios = DISPLAY_FONT_SIZES.map((size) => {
    const label = document.createElement("label");
    label.className = "fl-settings__size";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "code-font";
    input.value = String(size);
    const caption = document.createElement("span");
    caption.textContent = String(size);
    label.append(input, caption);
    choices.append(label);
    return input;
  });
  sizes.append(legend, choices);

  const preview = document.createElement("pre");
  preview.className = "fl-editor__sample";
  preview.dataset.settingsPreview = "true";
  preview.tabIndex = 0;
  preview.setAttribute("aria-label", "Предпросмотр кода");
  preview.textContent = "arithmetic adder = new Arithmetic({ left_operand: { constant: 20 }, operation: \"+\", right_operand: { constant: 1 } })";

  const wrapLabel = document.createElement("label");
  wrapLabel.className = "fl-settings__wrap";
  const wrap = document.createElement("input");
  wrap.type = "checkbox";
  wrap.name = "code-wrap";
  const wrapText = document.createElement("span");
  wrapText.textContent = "Переносить длинные строки";
  wrapLabel.append(wrap, wrapText);

  const wrapGroup = document.createElement("div");
  wrapGroup.className = "fl-settings__group";
  wrapGroup.append(wrapLabel, preview);

  const notice = field("fl-error", "");
  notice.dataset.settingsNotice = "true";
  notice.setAttribute("role", "status");
  notice.hidden = true;

  const extra = document.createElement("div");
  extra.dataset.settingsExtra = "true";
  const formatSection = createFormatSection(session);

  const foot = document.createElement("div");
  foot.className = "fl-panel__foot";
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "fl-button";
  reset.dataset.settingsReset = "true";
  reset.textContent = "Сбросить настройки";
  let done = null;
  if (layout === "dialog") {
    done = document.createElement("button");
    done.type = "submit";
    done.value = "ok";
    done.className = "fl-button fl-button--primary";
    done.dataset.settingsDone = "true";
    done.textContent = "Готово";
    foot.append(reset, done);
  } else {
    foot.append(reset);
  }

  extra.append(formatSection.section);
  body.append(sizes, wrapGroup, notice, extra);
  if (head) form.append(head, body, foot);
  else form.append(title, body, foot);

  let syncing = false;
  const render = (state) => {
    const preferences = state?.preferences ?? session.load().preferences;
    syncing = true;
    radios.forEach((input) => {
      input.checked = Number(input.value) === preferences.fontSize;
    });
    wrap.checked = preferences.wrap === true;
    notice.hidden = !state?.notice;
    notice.textContent = state?.notice || "";
    formatSection.paint(preferences, syncing);
    syncing = false;
    applyDisplayPreferences(preferences);
  };

  radios.forEach((input) => {
    input.addEventListener("change", () => {
      if (syncing || !input.checked) return;
      session.update({ fontSize: Number(input.value) });
    });
  });
  wrap.addEventListener("change", () => {
    if (syncing) return;
    session.update({ wrap: wrap.checked });
  });
  reset.addEventListener("click", () => {
    session.reset();
  });
  session.subscribe(render);
  render(session.load());
  if (!radios.some((input) => input.checked)) {
    const fallback = radios.find((input) => Number(input.value) === DISPLAY_DEFAULTS.fontSize);
    if (fallback) fallback.checked = true;
  }

  return { form, title, render };
}

function createFormatSection(session) {
  const types = formattingTypes();
  const section = document.createElement("fieldset");
  section.className = "fl-settings__format";
  const legend = document.createElement("legend");
  legend.textContent = "Переносы по типу";
  const hint = document.createElement("p");
  hint.className = "fl-field__hint";
  hint.id = "format-settings-hint";
  hint.textContent = FORMAT_HINT;

  const typeName = types[0]?.name ?? "";
  const typeField = document.createElement("div");
  typeField.className = "fl-settings__field";
  const typeCaption = document.createElement("span");
  typeCaption.textContent = "Тип";
  const typeSelect = document.createElement("div");
  typeSelect.className = "fl-selectbox";
  typeSelect.dataset.select = "";
  typeSelect.dataset.formatType = "true";
  typeSelect.dataset.label = "Тип";
  typeSelect.dataset.value = typeName;
  typeSelect.dataset.options = types.map((type) => `${type.name}:${type.name}`).join("|");
  typeField.append(typeCaption, typeSelect);

  const modes = document.createElement("div");
  modes.className = "fl-settings__modes";
  modes.setAttribute("role", "radiogroup");
  modes.setAttribute("aria-label", "Режим переносов");
  const modeInputs = FORMAT_MODE_LABELS.map(([value, caption]) => {
    const label = document.createElement("label");
    label.className = "fl-settings__mode";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "format-mode";
    input.value = value;
    const text = document.createElement("span");
    text.textContent = caption;
    label.append(input, text);
    modes.append(label);
    return input;
  });

  const breaks = document.createElement("fieldset");
  breaks.className = "fl-settings__breaks";
  breaks.hidden = true;
  const breaksLegend = document.createElement("legend");
  breaksLegend.textContent = "Новая строка перед полем";
  breaks.append(breaksLegend);

  const formatPreview = document.createElement("pre");
  formatPreview.className = "fl-editor__sample";
  formatPreview.dataset.formatPreview = "true";
  formatPreview.tabIndex = 0;
  formatPreview.setAttribute("aria-label", "Предпросмотр переносов типа");

  section.append(legend, hint, typeField, modes, breaks, formatPreview);
  if (types.length === 0) section.hidden = true;
  mountWidgets(section);
  typeSelect.querySelector(".fl-selectbox__control")?.setAttribute("aria-describedby", hint.id);

  let selectedType = typeName;
  let preferences = session.load().preferences;
  let syncing = false;

  const writeMode = (mode) => {
    const formats = { ...preferences.formats };
    if (!selectedType || mode === "default") delete formats[selectedType];
    else if (mode === "custom") {
      const picked = [...breaks.querySelectorAll("input:checked")].map((input) => input.value);
      formats[selectedType] = { mode: "custom", breaks: picked };
    } else {
      formats[selectedType] = { mode };
    }
    session.update({ formats });
  };

  const ensureBreaks = (name) => {
    if (breaks.dataset.type === name) return;
    breaks.dataset.type = name;
    const legendNode = breaksLegend;
    breaks.replaceChildren(legendNode);
    const type = types.find((item) => item.name === name);
    for (const nameField of type?.fields ?? []) {
      const label = document.createElement("label");
      label.className = "fl-settings__break";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "format-break";
      input.value = nameField;
      input.addEventListener("change", () => {
        if (syncing) return;
        const custom = modeInputs.find((item) => item.value === "custom");
        if (custom && !custom.checked) custom.checked = true;
        writeMode("custom");
      });
      const caption = document.createElement("span");
      caption.textContent = nameField;
      label.append(input, caption);
      breaks.append(label);
    }
  };

  typeSelect.addEventListener("change", () => {
    if (syncing) return;
    selectedType = typeSelect.value;
    ensureBreaks(selectedType);
    paint(preferences);
  });
  modeInputs.forEach((input) => {
    input.addEventListener("change", () => {
      if (syncing || !input.checked) return;
      writeMode(input.value);
    });
  });

  function paint(next) {
    preferences = next ?? preferences;
    syncing = true;
    if (typeSelect.value) selectedType = typeSelect.value;
    ensureBreaks(selectedType);
    const profile = preferences.formats?.[selectedType];
    const mode = profile?.mode ?? "default";
    modeInputs.forEach((input) => {
      input.checked = input.value === mode;
    });
    const picked = new Set(profile?.mode === "custom" ? profile.breaks : []);
    breaks.hidden = mode !== "custom";
    breaks.querySelectorAll("input").forEach((input) => {
      input.checked = picked.has(input.value);
    });
    formatPreview.textContent = selectedType ? formatTypePreview(selectedType, preferences.formats) : "";
    syncing = false;
  }

  ensureBreaks(selectedType);
  return { section, paint };
}

let mountedSession = null;
let editorFormMounted = false;

function ensureEditorForm(session) {
  if (editorFormMounted) return document.querySelector("[data-settings-form]");
  installSettingsScreen(globalThis, { deferSync: true });
  const mount = document.querySelector("[data-settings-mount='editor']");
  if (!mount) return null;
  const { form } = createDisplaySettingsForm(session, { layout: "screen" });
  mount.append(form);
  editorFormMounted = true;
  document.settingsScreen?.syncFromLocation?.();
  return form;
}

export function mountDisplaySettings(options = {}) {
  const menu = options.menu ?? document.querySelector("[data-topbar-menu]");
  if (!menu || menu.dataset.settingsBound === "true") return null;
  menu.dataset.settingsBound = "true";
  const items = menu.querySelector(".fl-menu__items");
  if (!items) return null;

  const access = browserDraftAccess(window);
  const session = options.session ?? createPreferencesSession({
    local: options.local ?? access.local,
    localError: options.local ? null : access.localError,
    pathname: options.pathname ?? window.location.pathname,
  });
  mountedSession = session;
  ensureEditorForm(session);

  const button = document.createElement("button");
  button.type = "button";
  button.dataset.openSettings = "true";
  button.textContent = "Настройки";
  const anchor = items.querySelector("[data-open-projects]") ?? items.querySelector("[data-clear-project]");
  if (anchor) anchor.before(button);
  else items.append(button);

  button.addEventListener("click", () => {
    menu.open = false;
    if (!menu.open) menu.dispatchEvent(new Event("toggle"));
    openSettingsScreen({ opener: button, section: "editor" });
    const form = ensureEditorForm(session);
    const chosen = form?.querySelector("input[name='code-font']:checked");
    (chosen ?? form?.querySelector("input[name='code-font']"))?.focus();
  });
  return { button, session };
}

export function mountDisplaySettingsDialog(session) {
  const { form, title } = createDisplaySettingsForm(session, { layout: "dialog" });
  const dialog = document.createElement("dialog");
  dialog.className = "fl-dialog";
  dialog.dataset.displaySettings = "true";
  dialog.setAttribute("aria-labelledby", title.id);
  dialog.append(form);
  return dialog;
}

const topbarMenu = document.querySelector("[data-topbar-menu]");
if (topbarMenu && !topbarMenu.dataset.settingsBound) mountDisplaySettings();
