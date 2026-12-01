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

const FORMAT_MODE_LABELS = Object.freeze([
  ["default", "Обычный"],
  ["line", "В одну строку"],
  ["fields", "По полю на строку"],
  ["custom", "Свои переносы"],
]);

function memoryLocal() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
  };
}

function browserLocal() {
  try {
    return window.localStorage;
  } catch {
    return memoryLocal();
  }
}

export function applyDisplayPreferences(preferences, root = document.documentElement) {
  const next = normalizePreferences(preferences);
  root.style.setProperty("--fl-code-size", `${next.fontSize}px`);
  root.dataset.codeWrap = next.wrap ? "on" : "off";
  root.querySelectorAll(".fl-editor textarea").forEach((area) => {
    area.wrap = next.wrap ? "soft" : "off";
  });
  root.dispatchEvent(new CustomEvent(DISPLAY_PREFERENCES_EVENT, { detail: next, bubbles: true }));
}

function field(className, text) {
  const node = document.createElement("p");
  node.className = className;
  node.textContent = text;
  return node;
}

export function createDisplaySettingsForm(session) {
  const form = document.createElement("form");
  form.method = "dialog";
  form.className = "fl-settings";
  form.dataset.settingsForm = "true";

  const head = document.createElement("div");
  head.className = "fl-panel__head";
  const title = document.createElement("h2");
  title.id = "display-settings-title";
  title.textContent = "Настройки";
  const close = document.createElement("button");
  close.className = "fl-button fl-button--icon fl-button--quiet";
  close.type = "submit";
  close.value = "cancel";
  close.setAttribute("aria-label", "Закрыть");
  close.textContent = "×";
  head.append(title, close);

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

  const hint = field("fl-field__hint", "Перенос меняет только показ длинной строки. Текст, номера строк и форматирование остаются прежними.");
  hint.id = "display-settings-hint";
  wrap.setAttribute("aria-describedby", hint.id);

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
  reset.textContent = "По умолчанию";
  foot.append(reset);

  extra.append(formatSection.section);
  body.append(sizes, preview, wrapLabel, hint, notice, extra);
  form.append(head, body, foot);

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
    session.resetDisplay();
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
  hint.textContent = "Один выбор для всех объектов этого типа, в том числе без имени в тексте. Схема меняется только командой «Форматировать код».";

  const typeLabel = document.createElement("label");
  typeLabel.className = "fl-stack fl-stack--sm";
  const typeCaption = document.createElement("span");
  typeCaption.textContent = "Тип";
  const typeSelect = document.createElement("select");
  typeSelect.className = "fl-select";
  typeSelect.name = "format-type";
  typeSelect.setAttribute("aria-describedby", hint.id);
  for (const type of types) {
    const option = document.createElement("option");
    option.value = type.name;
    option.textContent = type.name;
    typeSelect.append(option);
  }
  typeLabel.append(typeCaption, typeSelect);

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
  const breaksLegend = document.createElement("legend");
  breaksLegend.textContent = "Новая строка перед полем";
  breaks.append(breaksLegend);

  const formatPreview = document.createElement("pre");
  formatPreview.className = "fl-editor__sample";
  formatPreview.dataset.formatPreview = "true";
  formatPreview.tabIndex = 0;
  formatPreview.setAttribute("aria-label", "Предпросмотр переносов типа");

  const formatReset = document.createElement("button");
  formatReset.type = "button";
  formatReset.className = "fl-button";
  formatReset.dataset.formatReset = "true";
  formatReset.textContent = "Обычные переносы";

  section.append(legend, hint, typeLabel, modes, breaks, formatPreview, formatReset);
  if (types.length === 0) section.hidden = true;

  let typeName = types[0]?.name ?? "";
  let preferences = session.load().preferences;
  let syncing = false;

  const writeMode = (mode) => {
    const formats = { ...preferences.formats };
    if (!typeName || mode === "default") delete formats[typeName];
    else if (mode === "custom") {
      const picked = [...breaks.querySelectorAll("input:checked")].map((input) => input.value);
      formats[typeName] = { mode: "custom", breaks: picked };
    } else {
      formats[typeName] = { mode };
    }
    session.update({ formats });
  };

  const ensureBreaks = (name) => {
    if (breaks.dataset.type === name) return;
    breaks.dataset.type = name;
    const legendNode = breaksLegend;
    breaks.replaceChildren(legendNode);
    const type = types.find((item) => item.name === name);
    for (const field of type?.fields ?? []) {
      const label = document.createElement("label");
      label.className = "fl-settings__break";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "format-break";
      input.value = field;
      input.addEventListener("change", () => {
        if (syncing) return;
        const custom = modeInputs.find((item) => item.value === "custom");
        if (custom && !custom.checked) custom.checked = true;
        writeMode("custom");
      });
      const caption = document.createElement("span");
      caption.textContent = field;
      label.append(input, caption);
      breaks.append(label);
    }
  };

  typeSelect.addEventListener("change", () => {
    typeName = typeSelect.value;
    ensureBreaks(typeName);
    paint(preferences);
  });
  modeInputs.forEach((input) => {
    input.addEventListener("change", () => {
      if (syncing || !input.checked) return;
      writeMode(input.value);
    });
  });
  formatReset.addEventListener("click", () => {
    session.resetFormats();
  });

  function paint(next) {
    preferences = next ?? preferences;
    syncing = true;
    if (typeSelect.value) typeName = typeSelect.value;
    ensureBreaks(typeName);
    const profile = preferences.formats?.[typeName];
    const mode = profile?.mode ?? "default";
    modeInputs.forEach((input) => {
      input.checked = input.value === mode;
    });
    const picked = new Set(profile?.mode === "custom" ? profile.breaks : []);
    breaks.querySelectorAll("input").forEach((input) => {
      input.checked = picked.has(input.value);
      input.disabled = mode !== "custom";
    });
    breaks.disabled = mode !== "custom";
    formatPreview.textContent = typeName ? formatTypePreview(typeName, preferences.formats) : "";
    syncing = false;
  }

  ensureBreaks(typeName);
  return { section, paint };
}

export function mountDisplaySettings(options = {}) {
  const menu = options.menu ?? document.querySelector("[data-topbar-menu]");
  if (!menu || menu.dataset.settingsBound === "true") return null;
  menu.dataset.settingsBound = "true";
  const items = menu.querySelector(".fl-menu__items");
  if (!items) return null;

  const session = options.session ?? createPreferencesSession({
    local: options.local ?? browserLocal(),
    pathname: options.pathname ?? window.location.pathname,
  });
  const { form, title } = createDisplaySettingsForm(session);
  const dialog = document.createElement("dialog");
  dialog.className = "fl-dialog";
  dialog.dataset.displaySettings = "true";
  dialog.setAttribute("aria-labelledby", title.id);
  dialog.append(form);
  document.body.append(dialog);

  const button = document.createElement("button");
  button.type = "button";
  button.dataset.openSettings = "true";
  button.textContent = "Настройки";
  const anchor = items.querySelector("[data-draft-export]") ?? items.querySelector("[data-clear-project]");
  if (anchor) anchor.before(button);
  else items.append(button);

  button.addEventListener("click", () => {
    menu.open = false;
    if (!dialog.open) dialog.showModal();
    const chosen = form.querySelector("input[name='code-font']:checked");
    (chosen ?? form.querySelector("input[name='code-font']"))?.focus();
  });
  dialog.addEventListener("close", () => {
    const summary = menu.querySelector("summary");
    if (!summary) return;
    summary.focus();
    queueMicrotask(() => {
      if (document.activeElement !== summary) summary.focus();
    });
  });
  return { dialog, button, session };
}

const topbarMenu = document.querySelector("[data-topbar-menu]");
if (topbarMenu && !topbarMenu.dataset.settingsBound) mountDisplaySettings();
