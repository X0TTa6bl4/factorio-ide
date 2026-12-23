/** Контроллер фонового анализа: локальная проверка и отложенный heavy (0009 CUT-01). */

export const ANALYSIS_CONTROLLER_STUB_MARKER =
  "analysis-controller не реализован (этап IMPLEMENTATION 0009/0100)";

/**
 * @param {{ clock?: object, transport?: object, heavyDebounceMs?: number, sessionId?: string }} deps
 */
export function createAnalysisController(deps) {
  if (!deps?.clock || !deps?.transport) {
    throw new Error(ANALYSIS_CONTROLLER_STUB_MARKER);
  }

  const clock = deps.clock;
  const transport = deps.transport;
  const heavyDebounceMs = deps.heavyDebounceMs ?? 1000;
  const sessionId = deps.sessionId ?? "session-alpha";

  let disposed = false;
  let activeSectionId = null;
  let publishedGraphKey = null;
  let publishedSectionId = null;
  let confirmedRevision = null;

  let lastHeavyRevision = null;
  let heavyDueAt = null;
  let heavyTimerId = null;
  let latestHeavyRequestId = 0;
  let debounceSuppressed = false;

  function clearHeavyTimer() {
    if (heavyTimerId != null) {
      clock.clearTimeout(heavyTimerId);
      heavyTimerId = null;
    }
  }

  async function flushDueTimers({ at }) {
    if (disposed) return;
    clock.set?.(at);
    if (debounceSuppressed) return;
    if (heavyDueAt == null || at < heavyDueAt || !lastHeavyRevision) return;
    clearHeavyTimer();
    heavyDueAt = null;
    dispatchHeavy(lastHeavyRevision);
  }

  function scheduleHeavy(at, revision) {
    clearHeavyTimer();
    debounceSuppressed = false;
    lastHeavyRevision = structuredClone(revision);
    heavyDueAt = at + heavyDebounceMs;
    heavyTimerId = clock.setTimeout(() => {
      heavyTimerId = null;
      void flushDueTimers({ at: heavyDueAt });
    }, heavyDebounceMs);
  }

  async function dispatchHeavy(revision) {
    if (disposed || !revision) return;
    const requestId = ++latestHeavyRequestId;
    publishedGraphKey = revision.graphKey ?? publishedGraphKey;
    const payload = {
      sessionId,
      requestId,
      revision: structuredClone(revision),
    };
    void Promise.resolve(transport.inspectProject(payload))
      .then((outcome) => applyHeavyOutcome(outcome, requestId))
      .catch(() => {});
  }

  function applyHeavyOutcome(outcome, requestId) {
    if (requestId !== latestHeavyRequestId) return;
    if (!outcome?.ok) return;
    const graphKey = outcome.revision?.graphKey ?? lastHeavyRevision?.graphKey;
    const sectionId = outcome.revision?.sectionId ?? lastHeavyRevision?.sectionId;
    publishedGraphKey = graphKey ?? publishedGraphKey;
    if (activeSectionId == null || sectionId === activeSectionId) {
      publishedSectionId = sectionId ?? publishedSectionId;
    } else if (sectionId != null) {
      publishedSectionId = sectionId;
    }
  }

  return {
    async confirmGraph({ at = clock.now(), revision, label: _label }) {
      if (disposed) return;
      clock.set?.(at);
      confirmedRevision = structuredClone(revision);
      publishedGraphKey = revision.graphKey ?? publishedGraphKey;
      publishedSectionId = revision.sectionId ?? publishedSectionId;
    },

    async notifyInput(input) {
      if (disposed) return;
      const at = input.at ?? clock.now();
      clock.set?.(at);

      if (input.graphChanged) {
        scheduleHeavy(at, input.revision);
      } else if (lastHeavyRevision && !debounceSuppressed) {
        scheduleHeavy(at, lastHeavyRevision);
      }

      await transport.checkSection({
        sessionId,
        revision: structuredClone(input.revision),
        text: input.text,
        label: input.label,
        sectionId: input.sectionId,
        graphChanged: input.graphChanged,
      });
    },

    revertToConfirmedGraph({ at = clock.now() }) {
      if (disposed) return;
      clock.set?.(at);
      clearHeavyTimer();
      heavyDueAt = null;
      lastHeavyRevision = null;
      debounceSuppressed = true;
      if (confirmedRevision) {
        publishedGraphKey = confirmedRevision.graphKey ?? publishedGraphKey;
        publishedSectionId = confirmedRevision.sectionId ?? publishedSectionId;
      }
    },

    async runExplicitInspect({ at = clock.now() }) {
      if (disposed || !lastHeavyRevision) return;
      clock.set?.(at);
      clearHeavyTimer();
      heavyDueAt = null;
      debounceSuppressed = true;
      dispatchHeavy(lastHeavyRevision);
    },

    setActiveSection(sectionId) {
      activeSectionId = sectionId;
    },

    flushDueTimers,

    clearHeavySchedule() {
      clearHeavyTimer();
      heavyDueAt = null;
    },

    readTelemetry() {
      return {
        heavyDueAt,
        heavyTimerPending: heavyTimerId != null,
        publishedGraphKey,
        publishedSectionId,
        activeSectionId,
        disposed,
        latestHeavyRequestId,
      };
    },

    dispose() {
      if (disposed) return;
      clearHeavyTimer();
      heavyDueAt = null;
      lastHeavyRevision = null;
      debounceSuppressed = true;
      disposed = true;
    },
  };
}