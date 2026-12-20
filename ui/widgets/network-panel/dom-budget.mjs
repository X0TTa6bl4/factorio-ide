/** Счётчики DOM-бюджета виджета (UI-06). */

export function createDomBudgetMetrics() {
  return {
    fullRenderPasses: 0,
    allNetworksWalks: 0,
    networksSynced: 0,
    networkBlocksReplaced: 0,
    signalRowsUpdated: 0,
    signalRowsReplaced: 0,
    filterTermsCompared: 0,
    filterInputEvents: 0,
  };
}

export function resetDomBudgetMetrics(target) {
  const fresh = createDomBudgetMetrics();
  for (const key of Object.keys(fresh)) {
    target[key] = fresh[key];
  }
}

export function readDomBudgetMetrics(source) {
  return { ...source };
}