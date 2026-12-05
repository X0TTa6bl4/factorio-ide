/** Место чтения руководства на переход в редактор и обратно. Перезагрузка страницы запись стирает. */

import { deploymentId } from "../../src/draft-store.js";
import { openBrowserStorage } from "../browser-storage.js";

const MAX_SCROLL = 2_000_000;

export function docsPlaceKey(pathname) {
  return `f-logic.docs-place.v1:${deploymentId(pathname)}`;
}

export function navigationKind(performance) {
  try {
    const entry = performance?.getEntriesByType?.("navigation")?.[0];
    return typeof entry?.type === "string" ? entry.type : "";
  } catch {
    return "";
  }
}

export function parseDocsPlace(raw) {
  if (typeof raw !== "string" || raw === "") return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || parsed.version !== 1) return null;
  if (typeof parsed.target !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(parsed.target)) return null;
  if (!Number.isFinite(parsed.scroll) || parsed.scroll < 0 || parsed.scroll > MAX_SCROLL) return null;
  const nav = Number.isFinite(parsed.nav) && parsed.nav >= 0 && parsed.nav <= MAX_SCROLL ? Math.round(parsed.nav) : 0;
  return { target: parsed.target, scroll: Math.round(parsed.scroll), nav };
}

export function serializeDocsPlace(place) {
  const parsed = parseDocsPlace(JSON.stringify({
    version: 1,
    target: place?.target,
    scroll: place?.scroll,
    nav: place?.nav ?? 0,
  }));
  if (!parsed) return null;
  return JSON.stringify({ version: 1, target: parsed.target, scroll: parsed.scroll, nav: parsed.nav });
}

export function docsPlaceDecision({ navigation, hash, place, knownTarget }) {
  if (navigation === "reload") return { type: "clear" };
  if (hash) return { type: "address" };
  if (place && knownTarget(place.target)) return { type: "restore", place };
  return { type: "fresh" };
}

function storageOf(view) {
  return openBrowserStorage(view, "sessionStorage").storage;
}

function readPlace(storage, pathname) {
  if (!storage) return null;
  try {
    return parseDocsPlace(storage.getItem(docsPlaceKey(pathname)));
  } catch {
    return null;
  }
}

function writePlace(storage, pathname, place) {
  const raw = serializeDocsPlace(place);
  if (!storage || !raw) return;
  try {
    storage.setItem(docsPlaceKey(pathname), raw);
  } catch {
    /* квота или запрет записи */
  }
}

function removePlace(storage, pathname) {
  if (!storage) return;
  try {
    storage.removeItem(docsPlaceKey(pathname));
  } catch {
    /* хранилище недоступно */
  }
}

export function holdDocsScroll(view = globalThis) {
  if (!view.document?.querySelector?.("[data-docs]")) return;
  if (view.history && "scrollRestoration" in view.history) view.history.scrollRestoration = "manual";
}

export function forgetDocsPlaceOnReload(view = globalThis) {
  if (navigationKind(view.performance) !== "reload") return;
  const pathname = view.location?.pathname;
  if (!pathname) return;
  removePlace(storageOf(view), pathname);
}

export function installDocsPlace(root, { knownTarget }) {
  const view = root.ownerDocument.defaultView;
  holdDocsScroll(view);
  forgetDocsPlaceOnReload(view);
  const storage = storageOf(view);
  const pathname = view.location.pathname;
  const navigation = navigationKind(view.performance);
  const place = navigation === "reload" ? null : readPlace(storage, pathname);
  const decision = docsPlaceDecision({
    navigation,
    hash: view.location.hash,
    place,
    knownTarget,
  });
  let hold = false;
  if (decision.type === "restore") {
    const hash = `#${encodeURIComponent(decision.place.target)}`;
    if (view.location.hash !== hash) view.history.replaceState(null, "", hash);
    hold = true;
  }

  const snapshot = () => {
    let target = "";
    const raw = view.location.hash.startsWith("#") ? view.location.hash.slice(1) : "";
    if (raw) {
      try {
        target = decodeURIComponent(raw);
      } catch {
        target = "";
      }
    }
    if (!target) {
      target = root.querySelector("[data-doc-article]:not([hidden])")?.dataset.docArticle || root.dataset.docHome || "";
    }
    const nav = root.querySelector(".fl-docs__nav");
    return {
      target,
      scroll: view.scrollY || 0,
      nav: nav ? nav.scrollTop : 0,
    };
  };

  const write = () => {
    if (hold) return;
    writePlace(storage, pathname, snapshot());
  };

  let frame = 0;
  const schedule = () => {
    if (hold || frame) return;
    frame = view.requestAnimationFrame(() => {
      frame = 0;
      write();
    });
  };

  root.addEventListener("fl-docs-article", schedule);
  view.addEventListener("scroll", schedule, { passive: true });
  root.querySelector(".fl-docs__nav")?.addEventListener("scroll", schedule, { passive: true });
  view.addEventListener("pagehide", () => {
    if (hold) return;
    write();
  });

  return {
    finish() {
      if (decision.type !== "restore") return;
      const saved = decision.place;
      const apply = () => {
        view.scrollTo(0, saved.scroll);
        const nav = root.querySelector(".fl-docs__nav");
        if (nav) nav.scrollTop = saved.nav;
      };
      view.requestAnimationFrame(() => {
        apply();
        view.requestAnimationFrame(() => {
          apply();
          hold = false;
          write();
        });
      });
    },
  };
}
