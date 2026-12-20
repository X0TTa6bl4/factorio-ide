/** Подмена транспорта Worker для модульных проверок CUT-01. */

export function createRecordingTransport() {
  /** @type {Array<{ kind: string, payload: object }>} */
  const journal = [];
  /** @type {Map<number, { resolve: (v: object) => void, reject: (e: Error) => void }>} */
  const heavyWaiters = new Map();
  let heavySeq = 0;

  return {
    journal,
    async checkSection(payload) {
      journal.push({ kind: "local", payload: structuredClone(payload) });
      return { ok: true, status: "checked" };
    },
  inspectProject(payload) {
      const id = ++heavySeq;
      journal.push({ kind: "heavy", id, payload: structuredClone(payload) });
      return new Promise((resolve, reject) => {
        heavyWaiters.set(id, { resolve, reject });
      });
    },
    resolveHeavy(id, outcome) {
      const waiter = heavyWaiters.get(id);
      if (!waiter) return false;
      heavyWaiters.delete(id);
      waiter.resolve(outcome);
      return true;
    },
    rejectHeavy(id, error) {
      const waiter = heavyWaiters.get(id);
      if (!waiter) return false;
      heavyWaiters.delete(id);
      waiter.reject(error);
      return true;
    },
    pendingHeavyCount() {
      return heavyWaiters.size;
    },
    count(kind) {
      return journal.filter((entry) => entry.kind === kind).length;
    },
    lastHeavyPayload() {
      const heavy = [...journal].reverse().find((entry) => entry.kind === "heavy");
      return heavy?.payload ?? null;
    },
  };
}