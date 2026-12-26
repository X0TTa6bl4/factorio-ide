// WRK-007. Только объявленные при connect полосы заменяемых чтений.
// Порядок одинаков на обоих концах, поэтому в Header не нужен номер ячейки.
export function validLanes(lanes) {
  return Array.isArray(lanes) && new Set(lanes).size === lanes.length &&
    Array.from(lanes).every((lane) => typeof lane === "string" && lane.length > 0);
}

export function validCancellation(value, mode) {
  if (!value || Object.keys(value).length !== 2 || !validLanes(value.lanes) || !value.lanes.length) {
    return false;
  }
  const { cells, lanes } = value;
  if (mode === "cooperative") return cells === null;
  return cells instanceof Int32Array && cells.buffer instanceof SharedArrayBuffer &&
    cells.length === lanes.length && cells.buffer.byteLength === cells.byteLength;
}

export function createLanes({ lanes = [], cells } = {}) {
  return new Map(lanes.map((lane, index) => [lane, {
    generation: -1,
    active: null,
    waiting: null,
    cancelled: () => cells && Atomics.load(cells, index) !== 0,
    set: cells ? (value) => Atomics.store(cells, index, value) : null,
  }]));
}

function nextTask() {
  // Продолжение scheduler.yield() может опережать уже поставленные задачи.
  if (globalThis.scheduler?.postTask) return scheduler.postTask(() => {});
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function workControl(lane, signal) {
  return {
    cancelled: () => signal.aborted || !!lane.cancelled(),
    yieldTask: lane.set ? () => {} : nextTask,
  };
}

// Сигнал не завершает активный запрос. Его место освобождается только
// после проверки Reply. У вытесненного ожидания на другом конце нет работы.
export function interrupt(item, post, drop) {
  if (item.cancelled || item.applying) return;
  item.cancelled = true;
  const { lane, header } = item;
  if (lane?.waiting === item) {
    lane.waiting = null;
    drop(item);
  } else if (lane?.set) {
    lane.set(1);
  } else {
    post({ ...header, kind: "cancel" });
  }
}

export function advance(item) {
  const { lane } = item;
  if (!lane) return;
  if (item.cancelled) lane.set?.(0);
  lane.active = lane.waiting;
  lane.waiting = null;
  lane.active?.deliver();
}
