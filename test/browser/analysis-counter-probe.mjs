/** Счётчики section-compile/config-check штатного экземпляра страницы (без cache-bust query). */

export const SECTION_COMPILE_URL = "/factorio-ide/src/section-compile.js";
export const CONFIG_CHECK_URL = "/factorio-ide/src/config-check.js";

export async function resetAnalysisCounters(page) {
  return page.evaluate(async ({ sectionUrl }) => {
    const mod = await import(sectionUrl);
    mod.resetInspectSectionsMemo();
    mod.resetSectionBundleCache?.();
    mod.resetBuildPlanCount?.();
    mod.resetSectionSourceKeyCount?.();
    return {
      inspectWork: mod.inspectSectionsWorkCount(),
      inspectCalls: mod.inspectSectionsCount(),
      buildPlan: mod.buildPlanCount(),
      sourceKeys: mod.sectionSourceKeyCount(),
    };
  }, { sectionUrl: SECTION_COMPILE_URL });
}

export async function readAnalysisCounters(page) {
  return page.evaluate(async ({ sectionUrl, checkUrl }) => {
    const mod = await import(sectionUrl);
    const checkMod = await import(checkUrl);
    return {
      inspectWork: mod.inspectSectionsWorkCount(),
      inspectCalls: mod.inspectSectionsCount(),
      buildPlan: mod.buildPlanCount(),
      sourceKeys: mod.sectionSourceKeyCount(),
      checks: checkMod.configurationCheckCount(),
      renderView: document.__flSchemeInputMetrics?.renderViewCalls ?? 0,
    };
  }, { sectionUrl: SECTION_COMPILE_URL, checkUrl: CONFIG_CHECK_URL });
}