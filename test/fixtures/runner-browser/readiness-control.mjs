/** Критерий готовности раннера через мост (RUN-F5/F6), не через planner.current. */

/**
 * @param {{
 *   stepDisabled?: boolean | null,
 *   metricsPending?: boolean | null,
 *   bridgeInstalled?: boolean,
 *   bridgeReady?: boolean | null,
 *   acceptedRevision?: string | null,
 *   currentInputMatchesAccepted?: boolean,
 *   foreignRevisionAccepted?: boolean,
 * }} snap
 */
export function runnerBridgeReadinessAccepted(snap) {
  if (snap.metricsPending !== false) return false;
  if (!snap.bridgeInstalled) return false;
  if (snap.bridgeReady !== true) return false;
  if (!snap.acceptedRevision) return false;
  if (snap.currentInputMatchesAccepted === false) return false;
  if (snap.foreignRevisionAccepted === true) return false;
  return true;
}

/** Сверка принятой ревизии с текстом текущего входа (JSON sectionSourceKey). */
export function acceptedRevisionMatchesDocument(acceptedRevision, sourceText) {
  if (!acceptedRevision || !sourceText) return false;
  if (acceptedRevision.includes(sourceText)) return true;
  const escaped = JSON.stringify(sourceText).slice(1, -1);
  return Boolean(escaped) && acceptedRevision.includes(escaped);
}

/**
 * @param {{
 *   stepDisabled?: boolean | null,
 *   networkBlocks?: number,
 *   plannerCurrent?: unknown,
 * }} snap
 */
export function legacyPlannerStepPanelReady(snap) {
  return snap.stepDisabled === false
    && (snap.networkBlocks ?? 0) > 0
    && snap.plannerCurrent != null;
}

/**
 * Ложный успех: кнопка доступна и панель непустая, но мост не подтверждает готовность.
 * @param {Parameters<typeof runnerBridgeReadinessAccepted>[0] & Parameters<typeof legacyPlannerStepPanelReady>[0]} snap
 */
export function legacyPanelWouldMisleadWithoutBridge(snap) {
  return legacyPlannerStepPanelReady(snap) && !runnerBridgeReadinessAccepted(snap);
}