/**
 * Браузерный порт открытия плана навигации (0005/0300).
 */

export const NAVIGATION_BROWSER_STUB_MARKER =
  "navigation browser-open-port не реализован (этап IMPLEMENTATION 0005/0300)";

/**
 * @param {{
 *   getSessionId?: () => string|null,
 *   getActiveSectionId: () => string|null,
 *   getActiveView?: () => string|null,
 *   scheduleAnimationFrame: (fn: () => void) => void,
 *   showProjectSection: (id: string) => void,
 *   views: { show: (view: string) => void },
 *   applyOpenRange: (range: object, view?: string) => void,
 * }} host
 */
export function createBrowserNavigationOpenPort(host) {
  let lastCommittedView = null;

  function commitNavigation(plan, { allowSectionSwitch = true, allowViewSwitch = true } = {}) {
    if (!plan?.range) return;
    const view = plan.view ?? "code";

    if (allowSectionSwitch && plan.sectionId && plan.sectionId !== host.getActiveSectionId()) {
      host.showProjectSection(plan.sectionId);
    }

    const activeView = host.getActiveView?.() ?? lastCommittedView;
    if (allowViewSwitch && view !== activeView) {
      host.views.show(view);
      lastCommittedView = view;
    } else if (!host.getActiveView && allowViewSwitch && view !== lastCommittedView) {
      host.views.show(view);
      lastCommittedView = view;
    }

    host.applyOpenRange(plan.range, view);
  }

  return {
    openPort(plan) {
      const sessionAtSchedule = host.getSessionId?.() ?? null;
      const needsDefer = Boolean(plan?.sectionId) && plan.sectionId !== host.getActiveSectionId();
      const run = () => {
        if ((host.getSessionId?.() ?? null) !== sessionAtSchedule) return;
        commitNavigation(plan);
      };
      if (needsDefer) host.scheduleAnimationFrame(run);
      else run();
    },
    restoreEditorFocus(plan) {
      if (!plan?.range) return;
      const view = plan.view ?? "code";
      const sectionReady = !plan.sectionId || plan.sectionId === host.getActiveSectionId();
      const activeView = host.getActiveView?.() ?? lastCommittedView;
      const viewReady = view === activeView;
      if (sectionReady && viewReady) {
        host.applyOpenRange(plan.range, view);
        return;
      }
      commitNavigation(plan);
    },
  };
}

/**
 * Адаптер configure: showProjectSection, views.show, revealPlace.
 * @param {{
 *   getSessionId: () => string|null,
 *   getActiveSectionId: () => string|null,
 *   getActiveView: () => string|null,
 *   showProjectSection: (id: string, options?: { jump?: boolean }) => boolean,
 *   views: { show: (view: string) => void },
 *   revealPlace: (item: { view?: string, range: object, block?: string, binding?: string }) => void,
 *   scheduleAnimationFrame?: (fn: () => void) => number,
 * }} options
 */
export function createConfigurePageNavigationHost(options) {
  const scheduleAnimationFrame = options.scheduleAnimationFrame
    ?? ((callback) => window.requestAnimationFrame(callback));

  return {
    getSessionId: options.getSessionId,
    getActiveSectionId: options.getActiveSectionId,
    getActiveView: options.getActiveView,
    scheduleAnimationFrame,
    showProjectSection(sectionId) {
      options.showProjectSection(sectionId, { jump: true });
    },
    views: options.views,
    applyOpenRange(range, view = "code") {
      options.revealPlace({ view, range });
    },
  };
}

/**
 * @param {ReturnType<typeof createConfigurePageNavigationHost>} host
 */
export function createConfigureNavigationOpenPort(host) {
  return createBrowserNavigationOpenPort(host);
}