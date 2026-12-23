/** Управляемые часы для CUT-01 без реального ожидания. */

export function createFakeClock(startMs = 0) {
  let nowMs = startMs;
  /** @type {Array<{ at: number, fn: () => void, id: number }>} */
  const timers = [];
  let nextId = 1;

  function reschedule() {
    timers.sort((a, b) => a.at - b.at || a.id - b.id);
  }

  return {
    now() {
      return nowMs;
    },
    set(now) {
      nowMs = now;
    },
    advance(ms) {
      const target = nowMs + ms;
      while (timers.length > 0 && timers[0].at <= target) {
        const head = timers.shift();
        nowMs = head.at;
        head.fn();
      }
      nowMs = target;
    },
    setTimeout(fn, delayMs) {
      const id = nextId++;
      const at = nowMs + delayMs;
      timers.push({ at, fn, id });
      reschedule();
      return id;
    },
    clearTimeout(id) {
      const index = timers.findIndex((item) => item.id === id);
      if (index >= 0) timers.splice(index, 1);
    },
    pendingTimerCount() {
      return timers.length;
    },
    nextDueAt() {
      return timers.length ? timers[0].at : null;
    },
  };
}