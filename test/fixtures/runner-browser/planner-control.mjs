/** Контроль чтений legacy planner на границе помощника RUN-F5. */

export const PLANNER_GUARD_GLOBAL = "__flRunnerPlannerReadGuard";

/** Только браузерные глобалы — сериализуется в Playwright addInitScript. */
export function legacyPlannerGuardInitScript() {
  const state = { enabled: false, reads: [] };
  globalThis.__flRunnerPlannerReadGuard = state;

  function arm() {
    const existing = document.__topologyPlanner;
    if (!existing || existing.__flPlannerGuardWrapped) return;
    const wrapped = new Proxy(existing, {
      get(target, prop, receiver) {
        if (prop === "__flPlannerGuardWrapped" || typeof prop === "symbol") {
          return Reflect.get(target, prop, receiver);
        }
        if (state.enabled) {
          state.reads.push(String(prop));
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    Object.defineProperty(wrapped, "__flPlannerGuardWrapped", { value: true });
    document.__topologyPlanner = wrapped;
  }

  const start = () => {
    if (!document.documentElement || document.documentElement.__flPlannerGuardStarted) return;
    document.documentElement.__flPlannerGuardStarted = true;
    const observer = new MutationObserver(() => arm());
    observer.observe(document.documentElement, { childList: true, subtree: true });
    arm();
  };
  if (document.documentElement) start();
  else document.addEventListener("readystatechange", start);
  globalThis.__flRunnerPlannerGuardArm = arm;
}

export async function setLegacyPlannerReadGuard(page, enabled) {
  await page.evaluate((flag) => {
    const state = globalThis.__flRunnerPlannerReadGuard;
    if (!state) throw new Error("planner read guard не установлен");
    state.enabled = Boolean(flag);
    if (flag) state.reads.length = 0;
    globalThis.__flRunnerPlannerGuardArm?.();
  }, enabled);
}

export async function readLegacyPlannerGuard(page) {
  return page.evaluate(() => {
    const state = globalThis.__flRunnerPlannerReadGuard;
    return {
      installed: Boolean(state),
      enabled: state?.enabled === true,
      reads: state?.reads ? [...state.reads] : [],
    };
  });
}

export async function assertNoLegacyPlannerReads(page) {
  const guard = await readLegacyPlannerGuard(page);
  if (guard.reads.length > 0) {
    throw new Error(`запрещено чтение legacy planner при ожидании: ${JSON.stringify(guard)}`);
  }
}