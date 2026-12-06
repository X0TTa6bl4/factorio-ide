/** Видимая область экрана: общий расчёт для оболочки редактора и меню у каретки. */

const SHELL_PROPS = ["--fl-vv-top", "--fl-vv-left", "--fl-vv-width", "--fl-vv-height"];

function finite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

export function readVisibleFrame(view = globalThis) {
  const width = finite(view.innerWidth);
  const height = finite(view.innerHeight);
  const vv = view.visualViewport;
  if (!vv || !Number.isFinite(vv.width) || !Number.isFinite(vv.height)) {
    return { offsetLeft: 0, offsetTop: 0, width, height, scale: 1, source: "window" };
  }
  return {
    offsetLeft: finite(vv.offsetLeft),
    offsetTop: finite(vv.offsetTop),
    width: vv.width,
    height: vv.height,
    scale: Number.isFinite(vv.scale) ? vv.scale : 1,
    source: "visual",
  };
}

export function shellOffsets(frame, view = globalThis) {
  if (!frame || frame.source !== "visual" || frame.scale !== 1) return null;
  const width = Math.round(frame.width);
  const height = Math.round(frame.height);
  const top = Math.round(frame.offsetTop);
  const left = Math.round(frame.offsetLeft);
  const innerW = Math.round(finite(view.innerWidth));
  const innerH = Math.round(finite(view.innerHeight));
  if (top === 0 && left === 0 && Math.abs(width - innerW) <= 1 && Math.abs(height - innerH) <= 1) return null;
  const usedWidth = left === 0 ? Math.min(width, innerW || width) : width;
  return {
    top: `${top}px`,
    left: `${left}px`,
    width: `${Math.max(0, usedWidth)}px`,
    height: `${Math.max(0, height)}px`,
  };
}

export function anchorLayoutOffset(view = globalThis) {
  const frame = readVisibleFrame(view);
  if (!frame.offsetTop && !frame.offsetLeft) return { x: 0, y: 0 };
  const doc = view.document;
  if (!doc?.body) return { x: frame.offsetLeft, y: frame.offsetTop };
  const probe = doc.createElement("div");
  probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none";
  doc.body.append(probe);
  const box = probe.getBoundingClientRect();
  probe.remove();
  const visual = Math.abs(box.top + frame.offsetTop) <= 1 && Math.abs(box.left + frame.offsetLeft) <= 1;
  return visual ? { x: frame.offsetLeft, y: frame.offsetTop } : { x: 0, y: 0 };
}

export function fixedLayerBox(anchor, measuredHeight, frame, options = {}) {
  const margin = options.margin ?? 8;
  const gap = options.gap ?? 4;
  const minWidth = options.minWidth ?? 80;
  const preferred = options.preferredWidth ?? 320;
  const maxList = options.maxHeight ?? 240;
  const minRoom = options.minHeight ?? 80;
  const viewLeft = frame.offsetLeft || 0;
  const viewTop = frame.offsetTop || 0;
  const viewRight = viewLeft + frame.width;
  const viewBottom = viewTop + frame.height;
  const available = Math.max(0, frame.width - margin * 2);
  const width = Math.min(preferred, Math.max(minWidth, available));
  const room = Math.max(minRoom, frame.height - margin * 2);
  let maxHeight = Math.min(maxList, room);
  let left = Math.min(
    Math.max(viewLeft + margin, anchor.left),
    Math.max(viewLeft + margin, viewRight - margin - width),
  );
  const height = Math.min(measuredHeight > 0 ? measuredHeight : maxHeight, maxHeight);
  const spaceBelow = viewBottom - anchor.bottom - margin;
  const spaceAbove = anchor.top - viewTop - margin;
  let top = anchor.bottom + gap;
  if (height > spaceBelow && spaceAbove >= spaceBelow) top = anchor.top - height - gap;
  if (top + height > viewBottom - margin) top = viewBottom - margin - height;
  if (top < viewTop + margin) {
    top = viewTop + margin;
    maxHeight = room;
  }
  return { left, top, width, maxHeight };
}

export function placeFixedLayer(element, anchor, frame = readVisibleFrame(), options = {}) {
  const view = element.ownerDocument?.defaultView;
  const origin = options.origin ?? (view ? anchorLayoutOffset(view) : { x: 0, y: 0 });
  const layoutAnchor = {
    left: anchor.left + origin.x,
    top: anchor.top + origin.y,
    right: anchor.right + origin.x,
    bottom: anchor.bottom + origin.y,
    width: anchor.width,
    height: anchor.height,
  };
  const draft = fixedLayerBox(layoutAnchor, 0, frame, options);
  element.style.position = "fixed";
  element.style.width = `${draft.width}px`;
  element.style.maxHeight = `${draft.maxHeight}px`;
  element.style.overflow = "auto";
  element.style.left = `${draft.left}px`;
  element.style.top = `${draft.top}px`;
  options.show?.();
  const height = element.getBoundingClientRect().height;
  const placed = fixedLayerBox(layoutAnchor, height, frame, options);
  element.style.left = `${placed.left}px`;
  element.style.top = `${placed.top}px`;
  element.style.width = `${placed.width}px`;
  element.style.maxHeight = `${placed.maxHeight}px`;
  return placed;
}

export function applyVisibleShell(root, view = globalThis) {
  const next = shellOffsets(readVisibleFrame(view), view);
  if (!next) {
    let changed = false;
    for (const prop of SHELL_PROPS) {
      if (root.style.getPropertyValue(prop)) {
        root.style.removeProperty(prop);
        changed = true;
      }
    }
    return changed;
  }
  const values = {
    "--fl-vv-top": next.top,
    "--fl-vv-left": next.left,
    "--fl-vv-width": next.width,
    "--fl-vv-height": next.height,
  };
  let changed = false;
  for (const [prop, value] of Object.entries(values)) {
    if (root.style.getPropertyValue(prop) !== value) {
      root.style.setProperty(prop, value);
      changed = true;
    }
  }
  return changed;
}

export function measureCaretRect(textarea, edge = "start") {
  const doc = textarea.ownerDocument;
  const view = doc.defaultView;
  const style = view.getComputedStyle(textarea);
  const box = textarea.getBoundingClientRect();
  const mirror = doc.createElement("div");
  mirror.style.position = "fixed";
  mirror.style.left = `${box.left}px`;
  mirror.style.top = `${box.top}px`;
  mirror.style.visibility = "hidden";
  mirror.style.pointerEvents = "none";
  mirror.style.overflow = "hidden";
  mirror.style.whiteSpace = style.whiteSpace;
  mirror.style.overflowWrap = style.overflowWrap;
  mirror.style.wordBreak = style.wordBreak;
  mirror.style.boxSizing = "border-box";
  mirror.style.width = `${textarea.clientWidth}px`;
  mirror.style.height = `${textarea.offsetHeight}px`;
  mirror.style.border = style.border;
  mirror.style.padding = style.padding;
  mirror.style.font = style.font;
  mirror.style.lineHeight = style.lineHeight;
  mirror.style.letterSpacing = style.letterSpacing;
  mirror.style.fontVariantLigatures = style.fontVariantLigatures;
  mirror.style.fontFeatureSettings = style.fontFeatureSettings;
  mirror.style.tabSize = style.tabSize || "2";
  const caretAt = edge === "focus" && textarea.selectionDirection === "backward"
    ? textarea.selectionStart
    : edge === "focus"
      ? textarea.selectionEnd
      : textarea.selectionStart;
  const before = doc.createTextNode(textarea.value.slice(0, caretAt));
  const mark = doc.createElement("span");
  mark.textContent = "\u200b";
  mirror.append(before, mark);
  doc.body.append(mirror);
  mirror.scrollTop = textarea.scrollTop;
  mirror.scrollLeft = textarea.scrollLeft;
  const rect = mark.getBoundingClientRect();
  mirror.remove();
  return rect;
}

export function revealCaret(textarea, header = null) {
  const doc = textarea?.ownerDocument;
  if (!textarea || !doc || doc.activeElement !== textarea) return false;
  const caret = measureCaretRect(textarea, "focus");
  const box = textarea.getBoundingClientRect();
  const margin = 8;
  let top = textarea.scrollTop;
  let left = textarea.scrollLeft;
  if (caret.bottom > box.bottom - margin) top += caret.bottom - (box.bottom - margin);
  else if (caret.top < box.top + margin) top -= (box.top + margin) - caret.top;
  if (header && header.isConnected && header.getClientRects().length) {
    const head = header.getBoundingClientRect();
    const predicted = caret.top - (top - textarea.scrollTop);
    if (head.bottom > predicted) top += head.bottom + margin - predicted;
  }
  if (caret.right > box.right - margin) left += caret.right - (box.right - margin);
  else if (caret.left < box.left + margin) left -= (box.left + margin) - caret.left;
  top = Math.max(0, top);
  left = Math.max(0, left);
  if (Math.abs(top - textarea.scrollTop) < 1 && Math.abs(left - textarea.scrollLeft) < 1) return false;
  textarea.scrollTop = top;
  textarea.scrollLeft = left;
  return true;
}

export function mountVisibleViewport(view = globalThis, { root, fields = () => [], header = () => null } = {}) {
  const doc = view.document;
  const target = root ?? doc.documentElement;
  let ticket = 0;
  const listFields = () => (typeof fields === "function" ? fields() : fields).filter(Boolean);
  const listHeader = () => (typeof header === "function" ? header() : header);

  function sync() {
    ticket = 0;
    applyVisibleShell(target, view);
    const bar = listHeader();
    for (const field of listFields()) revealCaret(field, bar);
  }

  function schedule() {
    if (ticket) return;
    ticket = view.requestAnimationFrame(sync);
  }

  const vv = view.visualViewport;
  vv?.addEventListener("resize", schedule);
  vv?.addEventListener("scroll", schedule);
  view.addEventListener("orientationchange", schedule);
  schedule();

  return function stopVisibleViewport() {
    if (ticket) view.cancelAnimationFrame(ticket);
    ticket = 0;
    vv?.removeEventListener("resize", schedule);
    vv?.removeEventListener("scroll", schedule);
    view.removeEventListener("orientationchange", schedule);
    for (const prop of SHELL_PROPS) target.style.removeProperty(prop);
  };
}
