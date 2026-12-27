import { wait, check } from "../workers/observe.mjs";

// Реальный отзыв у посредника одинаков во всех трёх опытах.
// Управляем только завершением Promise, который видит createEventPort.
export function watchRevoke(connection, mode, beforeStop) {
  const release = Promise.withResolvers();
  const observed = Promise.withResolvers();
  const record = { invoked: 0, ack: "pending" };
  async function revoke() {
    record.invoked++;
    try {
      try { await beforeStop(); }
      finally { record.final = await connection.inspect("revoke"); }
      check(record.final.verifiedStop, "нет подтверждения остановки Worker");
    } catch (error) {
      record.error = error;
    } finally {
      record.ack = mode;
      observed.resolve();
    }
    if (mode === "held") {
      await release.promise;
      record.ack = "released";
    }
    if (mode === "error") throw new Error("контролируемый отказ подтверждения");
    return record.final;
  }
  return {
    revoke,
    async observation() {
      await wait(observed.promise, "наблюдение реального отзыва");
      if (record.error) throw record.error;
      return record;
    },
    release: () => release.resolve(),
  };
}
