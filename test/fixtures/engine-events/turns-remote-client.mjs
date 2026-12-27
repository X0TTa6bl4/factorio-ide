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
    step(count = 1) { return call("step", { count }); },
    read(networkId, channel) { return call("read", { networkId, channel }); },
    getDeviceState(id) { return call("getDeviceState", { id }); },
    getContributions(networkId, channel) { return call("getContributions", { networkId, channel }); },
    getChanges(base) { return call("getChanges", { base }); },
    observe() { return call("observe"); },
    traffic() { return call("traffic"); },
    runE02() { return call("e02"); },
    runRandomPortControl() { return call("random-port-control"); },
    runCase(name, variantName) {
      return call("runCase", { name, variant: variantName ?? "default" });
    },
    get meta() { return this._meta; },
  };
}
