/** Прокси клиента прогона в Node для exercise(runEventCase). */

export class SessionUnavailableError extends Error {
  constructor(code) {
    super("SESSION_UNAVAILABLE:" + code);
    this.code = code;
  }
}

export function bindTurnsClient(page) {
  const call = async (op, args = {}) => {
    const result = await page.evaluate(async ({ op, args }) => {
      return globalThis.__turnsPageHost.call(op, args);
    }, { op, args });
    if (result && result.unavailable) throw new SessionUnavailableError(result.unavailable);
    return result;
  };

  return {
    async open() {
      const result = await call("open");
      this._meta = result.meta;
      return result;
    },
    async requireOpen() {
      await call("requireOpen");
    },
    inspect(action, fields = {}, attempt) { return call("ef-inspect", { action, fields, attempt }); },
    armRevocation(attempt, mode) { return call("ef-arm-revocation", { attempt, mode }); },
    releaseRevocation(attempt) { return call("ef-release-revocation", { attempt }); },
    releaseFrame(attempt) { return call("ef-release-frame", { attempt }); },
    control(action, params = {}) { return call("ef-control", { action, params }); },
    attempt() { return call("ef-attempt"); },
    step(count = 1) { return call("step", { count }); },
    read(networkId, channel) { return call("read", { networkId, channel }); },
    getDeviceState(id) { return call("getDeviceState", { id }); },
    getContributions(networkId, channel) { return call("getContributions", { networkId, channel }); },
    getChanges(base) { return call("getChanges", { base }); },
    observe(base) { return call("observe", { base }); },
    traffic() { return call("traffic"); },
    runE02() { return call("e02"); },
    runRandomPortControl() { return call("random-port-control"); },
    runCase(name, variantName) {
      return call("runCase", { name, variant: variantName ?? "default" });
    },
    get meta() { return this._meta; },
  };
}
