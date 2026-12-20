/** Ускоряет фоновый разбор в headless-тестах без смены семантики UI. */

export function fastAnalysisInitScript() {
  window.__topologyDebounceMs = 0;
  window.__configAnalysisNoWorker = true;
}

export async function withFastAnalysis(browser, options) {
  const context = await browser.newContext(options);
  await context.addInitScript(fastAnalysisInitScript);
  return context;
}