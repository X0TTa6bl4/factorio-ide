// Контроль до подключения Workers. Сигнал приходит через порт либо общую
// ячейку, и тот же проход прекращает чтение после первого блока.
import { counters, inputs, sum } from "./summation.mjs";
import { hold, wait } from "./observe.mjs";

const { arrays, nativeMax } = inputs();
self.onmessage = ({ ports: [port], data: { cell } }) => {
  const resume = hold();
  let stopped = false;
  port.onmessage = async ({ data }) => {
    if (data === "cancel") {
      stopped = true;
      return;
    }
    if (data === "resume") return resume.resolve();
    const meter = counters();
    const result = await sum(arrays[data.first - 1], data, {
      cancelled: () => cell ? Atomics.load(cell, 0) === 1 : stopped,
      yieldTask: () => scheduler.yield(),
    }, meter, async (position, count) => {
      if (data.pause && position === "first") {
        port.postMessage({ position, count });
        await wait(resume.promise, "сигнал на пробе");
      }
    });
    port.postMessage({ meter, result, isolated: crossOriginIsolated, shared: !!cell, nativeMax });
  };
};
