import { check } from "../workers/observe.mjs";

/** Асинхронный аналог observe.until (observe.mjs вызывает predicate синхронно). */
export async function untilAsync(predicate, label) {
  const end = performance.now() + 10_000;
  for (;;) {
    const ok = await predicate();
    if (ok) return;
    check(performance.now() < end, "Не наблюдалось событие — " + label);
    await new Promise((done) => setTimeout(done, 5));
  }
}