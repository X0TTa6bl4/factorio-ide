/** Пауза автоматического прогона при уходе со страницы. На одно окно — один набор слушателей. */

const owners = new WeakMap();

function anchorFrom(target) {
  const element = target?.nodeType === 1 ? target : target?.parentElement;
  if (!element || typeof element.closest !== "function") return null;
  return element.closest("a[href]");
}

function isDocumentationLink(anchor, view) {
  if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return false;
  const href = typeof anchor.href === "string" && anchor.href !== ""
    ? anchor.href
    : anchor.getAttribute("href");
  if (!href) return false;
  let url;
  try {
    url = new URL(href, view.location.href);
  } catch {
    return false;
  }
  if (url.origin !== new URL(view.location.href).origin) return false;
  return url.pathname.includes("/pages/docs/") || url.pathname.endsWith("/pages/docs");
}

export function bindPlaybackLeave(playback, view = globalThis) {
  const existing = owners.get(view);
  if (existing) return existing;

  function pauseLeave() {
    if (playback.mode !== "running") return;
    playback.pause();
  }

  function showState() {
    playback.refresh();
  }

  function onBlur(event) {
    if (event.target !== view) return;
    pauseLeave();
  }

  function onFocus(event) {
    if (event.target !== view) return;
    showState();
  }

  function onVisibility() {
    const hidden = view.document.hidden === true || view.document.visibilityState === "hidden";
    if (hidden) pauseLeave();
    else showState();
  }

  function onClick(event) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = anchorFrom(event.target);
    if (!anchor || !isDocumentationLink(anchor, view)) return;
    pauseLeave();
  }

  view.addEventListener("blur", onBlur);
  view.addEventListener("focus", onFocus);
  view.addEventListener("pagehide", pauseLeave);
  view.addEventListener("pageshow", showState);
  view.document.addEventListener("visibilitychange", onVisibility);
  view.document.addEventListener("click", onClick);

  const owner = Object.freeze({ playback });
  owners.set(view, owner);
  return owner;
}
