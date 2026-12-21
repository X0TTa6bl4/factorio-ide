/** Меню подсказок у каретки. Страница решает, какие пункты допустимы и какой текст вставить. */

import { DISPLAY_PREFERENCES_EVENT } from "../src/preferences.js";
import { measureCaretRect, placeFixedLayer, readVisibleFrame } from "../ui/scripts/visible-viewport.js";

let serial = 0;

export function mountCaretComplete(textarea, provider, { suggest = "caret" } = {}) {
  const menu = document.createElement("div");
  menu.className = "fl-suggest";
  menu.dataset.suggest = suggest;
  menu.setAttribute("popover", "manual");
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-label", "Подсказки");
  menu.id = `caret-menu-${++serial}`;
  document.body.append(menu);
  textarea.setAttribute("aria-autocomplete", "list");
  textarea.setAttribute("aria-controls", menu.id);
  textarea.setAttribute("aria-expanded", "false");

  let open = false;
  let current = null;
  let active = 0;
  let suppress = false;
  let composing = false;
  let lineBreakFromKey = false;
  let lineBreakConsumed = false;
  const limit = 80;

  function read() {
    return provider.suggest(textarea.selectionStart, textarea.selectionEnd);
  }

  function showList(next) {
    if (!next || next.context?.kind === "none" || !next.items?.length) {
      close();
      return;
    }
    current = next;
    active = Math.min(active, Math.min(limit, next.items.length) - 1);
    if (active < 0) active = 0;
    render();
    open = true;
    textarea.setAttribute("aria-expanded", "true");
    place();
  }

  function openForced() {
    active = 0;
    showList(read());
  }

  function refreshFromEdit() {
    const next = read();
    if (!autoOpen(next)) {
      close();
      return;
    }
    if (!open) active = 0;
    showList(next);
  }

  function autoOpen(next) {
    if (!next || next.context?.kind === "none" || !next.items?.length) return false;
    if (next.context.suggest === true) return true;
    if (next.context.suggest === false) return false;
    const query = next.context.query ?? "";
    if (query) return true;
    const at = next.context.range?.start ?? textarea.selectionStart;
    return /[.:][ \t]*$/u.test(textarea.value.slice(0, at));
  }

  function close(reason = "dismiss") {
    open = false;
    current = null;
    menu.dataset.closeReason = reason;
    textarea.setAttribute("aria-expanded", "false");
    textarea.removeAttribute("aria-activedescendant");
    if (menu.matches(":popover-open")) menu.hidePopover();
  }

  function runFinish(reason) {
    if (suppress || composing || typeof provider.finish !== "function") {
      return { applied: false, handled: false };
    }
    suppress = true;
    try {
      return provider.finish(reason, textarea) ?? { applied: false, handled: false };
    } finally {
      suppress = false;
    }
  }

  function render() {
    menu.replaceChildren();
    current.items.slice(0, limit).forEach((item, index) => {
      const option = document.createElement("div");
      option.className = "fl-suggest__option";
      option.setAttribute("role", "option");
      option.dataset.index = String(index);
      option.dataset.value = item.insert ?? item.value ?? item.name;
      option.setAttribute("aria-selected", String(index === active));
      if (index === active) option.setAttribute("data-active", "true");
      const shown = item.display ?? item.caption ?? item.name ?? "";
      const wire = item.kind === "network" || item.kind === "new" || item.scope === "global" || item.scope === "local";
      if (wire && (item.color === "red" || item.color === "green")) {
        const dot = document.createElement("span");
        dot.className = "fl-wire-dot";
        dot.dataset.color = item.color;
        dot.setAttribute("aria-hidden", "true");
        option.append(dot);
      }
      const name = document.createElement("span");
      name.textContent = shown;
      if (String(shown).includes("\n")) name.className = "fl-suggest__snippet";
      else if (wire) name.className = item.scope === "global" ? "fl-wire-name fl-wire-name--global" : "fl-wire-name";
      option.append(name);
      if (item.scope === "global" && item.label !== "Глобальная сеть") {
        const status = document.createElement("span");
        status.className = "fl-sr";
        status.textContent = "Глобальная сеть";
        option.append(status);
      }
      if (item.label) {
        option.append(document.createTextNode(" "));
        const label = document.createElement("span");
        label.className = "fl-muted";
        label.textContent = item.label;
        option.append(label);
      }
      menu.append(option);
    });
    if (current.preview) {
      const preview = document.createElement("pre");
      preview.className = "fl-suggest__preview";
      preview.textContent = current.preview;
      menu.append(preview);
    }
    const chosen = menu.querySelector("[data-active='true']");
    if (chosen) {
      if (!chosen.id) chosen.id = `${menu.id}-opt-${active}`;
      textarea.setAttribute("aria-activedescendant", chosen.id);
      chosen.scrollIntoView({ block: "nearest" });
    }
    if (globalThis.__flConsumerObserve === true && current) {
      globalThis.__flObserveConsumerApply?.("hints", {
        suggestionRevision: current.revision,
        contextKind: current.context?.kind ?? "none",
        optionsFingerprint: current.items.slice(0, 12).map(
          (item) => item.insert ?? item.value ?? item.name ?? "",
        ).join("|"),
        domOptionsFingerprint: [...menu.querySelectorAll(".fl-suggest__option")]
          .map((node) => node.dataset.value ?? "")
          .join("|"),
      }, globalThis.__flLastHintsPublication ?? {
        sourceRevision: current.revision ?? "",
      });
    }
  }

  function move(delta) {
    const count = Math.min(limit, current.items.length);
    active = Math.min(count - 1, Math.max(0, active + delta));
    render();
    place();
  }

  function moveTo(index) {
    const count = Math.min(limit, current.items.length);
    active = index < 0 ? count - 1 : 0;
    render();
    place();
  }

  function accept(index = active) {
    if (!open || !current) return;
    const item = current.items[index];
    if (!item) return;
    const suggestion = current;
    suppress = true;
    let outcome = { applied: false };
    try {
      outcome = provider.commit(item, suggestion, textarea) ?? { applied: false };
    } finally {
      suppress = false;
    }
    if (outcome.applied === false) {
      close();
      return;
    }
    if (outcome.reopen) {
      active = 0;
      showList(read());
      return;
    }
    close();
  }

  function place() {
    if (!open) return;
    const rect = caretRect(textarea);
    const box = textarea.getBoundingClientRect();
    const visible = rect.bottom > box.top + 1
      && rect.top < box.bottom - 1
      && rect.left < box.right - 1
      && rect.right > box.left + 1;
    if (!visible) {
      if (menu.matches(":popover-open")) {
        menu.dataset.closeReason = "scroll";
        menu.hidePopover();
      }
      return;
    }
    const frame = readVisibleFrame();
    const status = textarea.closest(".fl-panel, .fl-editor-stage, main")?.querySelector(".fl-editor__status");
    if (status) {
      const statusBox = status.getBoundingClientRect();
      const limit = statusBox.top - frame.offsetTop;
      if (statusBox.height > 8 && limit > 48) frame.height = Math.min(frame.height, limit);
    }
    placeFixedLayer(menu, rect, frame, {
      preferredWidth: 320,
      minWidth: 160,
      show() {
        if (!menu.matches(":popover-open")) menu.showPopover();
      },
    });
  }

  textarea.addEventListener("compositionstart", () => {
    composing = true;
    close();
  });
  textarea.addEventListener("compositionend", () => {
    composing = false;
    if (!suppress) refreshFromEdit();
  });
  textarea.addEventListener("input", (event) => {
    if (suppress || composing || event.isComposing) return;
    const typed = event.inputType === "insertText" ? (event.data ?? "") : "";
    const insertion = event.inputType === "insertText" && /[A-Za-z0-9_.:]/u.test(typed);
    const structural = event.inputType === "insertText" && (event.data == null || event.data === " " || event.data === ",");
    const line = event.inputType === "insertLineBreak" || event.inputType === "insertParagraph";
    const deletion = event.inputType === "deleteContentBackward"
      || event.inputType === "deleteContentForward"
      || event.inputType === "deleteByCut";
    if (insertion || deletion || structural || line) {
      refreshFromEdit();
      return;
    }
    if (!open) return;
    const next = read();
    if (next.context?.kind === "none" || !next.items?.length) close();
    else showList(next);
  });

  textarea.addEventListener("beforeinput", (event) => {
    if (composing || event.isComposing) return;
    if (event.inputType === "insertText" && event.data === ",") {
      const offered = typeof provider.finish === "function"
        ? provider.finish("comma", textarea)
        : null;
      if (offered?.handled) {
        event.preventDefault();
        if (offered.list?.items?.length) showList(offered.list);
        return;
      }
    }
    if (event.inputType !== "insertLineBreak" && event.inputType !== "insertParagraph") return;
    if (lineBreakConsumed) {
      lineBreakConsumed = false;
      lineBreakFromKey = false;
      event.preventDefault();
      return;
    }
    if (lineBreakFromKey) {
      lineBreakFromKey = false;
      return;
    }
    if (!open) return;
    event.preventDefault();
    accept();
  });

  textarea.addEventListener("keydown", (event) => {
    if (composing || event.isComposing) return;
    if (event.key === "," && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const offered = typeof provider.finish === "function"
        ? provider.finish("comma", textarea)
        : null;
      if (offered?.handled) {
        event.preventDefault();
        if (offered.list?.items?.length) showList(offered.list);
        return;
      }
    }
    if (event.key === "Enter") {
      lineBreakFromKey = true;
      if (open) {
        lineBreakConsumed = true;
        event.preventDefault();
        accept();
        return;
      }
    }
    const shortcut = (event.ctrlKey || event.metaKey) && event.key === " " && !event.altKey;
    if (shortcut) {
      event.preventDefault();
      openForced();
      return;
    }
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      if (open && provider.acceptOnTab) {
        accept();
        return;
      }
      const outcome = runFinish("tab");
      if (open) close("tab");
      if (outcome.handled) return;
      if (typeof provider.insertTab === "function") {
        provider.insertTab(textarea);
        return;
      }
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      textarea.setRangeText("\t", start, end, "end");
      return;
    }
    if (event.key === "Escape") {
      const wasOpen = open;
      runFinish("escape");
      if (wasOpen) {
        event.preventDefault();
        event.stopPropagation();
      }
      close("escape");
      return;
    }
    if (!open) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      moveTo(-1);
    }
  });
  textarea.addEventListener("keyup", (event) => {
    if (event.key !== "Enter") return;
    lineBreakFromKey = false;
    lineBreakConsumed = false;
  });

  menu.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  menu.addEventListener("mousemove", (event) => {
    const option = event.target.closest?.("[role='option']");
    if (!option || !open) return;
    const index = Number(option.dataset.index);
    if (index === active) return;
    active = index;
    render();
  });
  menu.addEventListener("click", (event) => {
    const option = event.target.closest?.("[role='option']");
    if (!option) return;
    const index = Number(option.dataset.index);
    if (!open || !current) {
      const next = read();
      if (!next.items?.length) return;
      active = Math.min(next.items.length - 1, Math.max(0, index));
      showList(next);
    }
    accept(index);
  });

  document.addEventListener("selectionchange", () => {
    if (suppress || !open || document.activeElement !== textarea) return;
    const next = read();
    const same = next.context?.kind === current?.context?.kind
      && next.context?.query === current?.context?.query
      && next.context?.range?.start === current?.context?.range?.start
      && next.context?.range?.end === current?.context?.range?.end
      && next.anchor?.caret === current?.anchor?.caret;
    if (!same) close();
    else place();
  });
  textarea.addEventListener("scroll", () => place(), { passive: true });
  window.addEventListener("resize", () => place());
  document.addEventListener(DISPLAY_PREFERENCES_EVENT, () => place());
  window.addEventListener("scroll", () => place(), true);
  const viewport = window.visualViewport;
  const onViewport = () => place();
  viewport?.addEventListener("resize", onViewport);
  viewport?.addEventListener("scroll", onViewport);
  window.addEventListener("pagehide", () => {
    viewport?.removeEventListener("resize", onViewport);
    viewport?.removeEventListener("scroll", onViewport);
  }, { once: true });
  document.addEventListener("pointerdown", (event) => {
    if (suppress || composing) return;
    if (menu.contains(event.target)) return;
    const inTextarea = event.target === textarea;
    const editing = document.activeElement === textarea;
    if (!inTextarea && !editing && !open) return;
    runFinish("click");
    if (open) close("click");
  }, true);

  return { close, menu };
}

function caretRect(textarea) {
  return measureCaretRect(textarea);
}
