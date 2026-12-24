/** Контроль чтений без legacy planner V1. */

export const PLANNER_GUARD_GLOBAL = "__flRunnerPlannerReadGuard";

export function legacyPlannerGuardInitScript() {
  globalThis.__flRunnerPlannerReadGuard = { enabled: false, reads: [] };
}
