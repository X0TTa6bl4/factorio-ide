/**
 * Управляемая модель браузерного хоста для NAV-04 (без Playwright).
 */

export function createSimulatedBrowserHost() {
  /** @type {Array<() => void>} */
  const animationFrames = [];

  let sessionId = null;
  let activeSectionId = null;
  let view = "code";
  let selectionStart = 0;
  let selectionEnd = 0;
  let scrollTop = 0;
  let fieldId = "document";
  let fieldText = "";

  const journal = {
    showSectionCalls: 0,
    showViewCalls: 0,
    selectionApplies: 0,
    scrollApplies: 0,
  };

  function snapshot() {
    return {
      sessionId,
      activeSectionId,
      view,
      fieldId,
      selectionStart,
      selectionEnd,
      scrollTop,
      fieldText,
      journal: { ...journal },
    };
  }

  return {
    journal,
    snapshot,
    getSessionId: () => sessionId,
    getActiveSectionId: () => activeSectionId,
    scheduleAnimationFrame(callback) {
      animationFrames.push(callback);
    },
    flushAnimationFrames() {
      while (animationFrames.length > 0) {
        const step = animationFrames.shift();
        step?.();
      }
    },
    loadProject({
      sessionId: nextSessionId,
      activeSectionId: sectionId,
      view: nextView = "code",
      fieldId: nextFieldId = "document",
      selectionStart: start = 0,
      selectionEnd: end = 0,
      scrollTop: nextScroll = 0,
      fieldText: nextFieldText = "",
    }) {
      sessionId = nextSessionId;
      activeSectionId = sectionId;
      view = nextView;
      fieldId = nextFieldId;
      selectionStart = start;
      selectionEnd = end;
      scrollTop = nextScroll;
      fieldText = nextFieldText;
    },
    showProjectSection(sectionId) {
      journal.showSectionCalls += 1;
      activeSectionId = sectionId;
    },
    views: {
      show(nextView) {
        journal.showViewCalls += 1;
        view = nextView;
      },
    },
    applyOpenRange(range, nextView = "code") {
      if (!range || !Number.isInteger(range.start) || !Number.isInteger(range.end)) return;
      journal.selectionApplies += 1;
      view = nextView ?? view;
      fieldId = nextView === "events" ? "event-source" : "document";
      selectionStart = range.start;
      selectionEnd = range.end;
      const line = fieldText ? fieldText.slice(0, range.start).split("\n").length : 1;
      journal.scrollApplies += 1;
      scrollTop = Math.max(0, (line - 3) * 22);
    },
  };
}