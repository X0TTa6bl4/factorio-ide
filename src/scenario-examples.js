/** Воспроизводимый пример двух станций и три шаблона расписания. */

export const TRAIN_GATE = 18;
export const TRAIN_VISIBLE_TICK = 20;
export const PULSE_TICK = 15;
export const DELAY_TICKS = 5;

export const STATION_WIRES = Object.freeze({
  readyA: "green_ready_a",
  readyB: "green_ready_b",
  pickA: "red_pick_a",
  pickB: "red_pick_b",
  seenA: "green_seen_a",
  seenB: "green_seen_b",
  clock: "green_clock",
  inputC: "green_1",
  pulseA: "green_2",
  edgeB: "red_4",
  inputT: "green_5",
  delayC: "red_7",
});

const WIRES = STATION_WIRES;

function pulseFragment(network) {
  return `if (this.nextTick === ${PULSE_TICK}) {
  this.pulse({
    network: ${JSON.stringify(network)},
    signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
  }, 1);
}`;
}

function edgeFragment() {
  return `const appeared = this.readSignal(Signal.Signals.signal_C, ${JSON.stringify(WIRES.inputC)});
if ((this.state.seenC ?? 0) === 0 && appeared !== 0) {
  this.pulse({
    network: ${JSON.stringify(WIRES.edgeB)},
    signals: [{ signal: Signal.Signals.signal_B, constant: 1 }]
  }, 1);
}
this.state.seenC = appeared;`;
}

function delayFragment() {
  return `const train = this.readSignal(Signal.Signals.signal_T, ${JSON.stringify(WIRES.inputT)});
if ((this.state.seenT ?? 0) === 0 && train !== 0) {
  this.state.edgeT = this.tick;
  this.wakeAt(this.tick + ${DELAY_TICKS - 1});
}
this.state.seenT = train;
if (this.state.edgeT != null && this.nextTick === this.state.edgeT + ${DELAY_TICKS}) {
  this.pulse({
    network: ${JSON.stringify(WIRES.delayC)},
    signals: [{ signal: Signal.Signals.signal_C, constant: 1 }]
  }, 1);
}`;
}

function selectFragment() {
  return `if (!this.state.station) {
  const readyA = this.readSignal(Signal.Signals.signal_A, ${JSON.stringify(WIRES.readyA)});
  const readyB = this.readSignal(Signal.Signals.signal_A, ${JSON.stringify(WIRES.readyB)});
  if (readyA !== 0) this.state.station = "a";
  else if (readyB !== 0) this.state.station = "b";
  const wire = this.state.station === "a" ? ${JSON.stringify(WIRES.pickA)} : this.state.station === "b" ? ${JSON.stringify(WIRES.pickB)} : "";
  if (wire) {
    this.setOutput({
      network: wire,
      signals: [{ signal: Signal.Signals.signal_C, constant: 1 }]
    });
  }
}`;
}

function indent(text, spaces) {
  const pad = " ".repeat(spaces);
  return text.split("\n").map((line) => (line === "" ? line : pad + line)).join("\n");
}

export const SCENARIO_TEMPLATES = Object.freeze([
  Object.freeze({
    id: "pulse",
    title: "Импульс на тике 15",
    hint: "Проверка nextTick === 15 публикует импульс на границе 15. На 14 сигнала нет, на 15 signal-A = 1, на 16 импульс снят.",
    needsOutput: true,
    text: pulseFragment,
  }),
  Object.freeze({
    id: "edge",
    title: "B после появления C",
    hint: "Чтение signal-C в green_1 публикует импульс signal-B = 1 в red_4 на следующей границе. Пока C остаётся ненулевым, второго импульса нет. Нужны вход green_1 и выход red_4.",
    needsOutput: false,
    text: () => edgeFragment(),
  }),
  Object.freeze({
    id: "delay",
    title: "C через пять тиков после T",
    hint: "Появление signal-T в green_5 запоминается на границе чтения. Импульс signal-C = 1 в red_7 выходит через пять тиков и снимается на следующей. Пока T ненулевой, повтор не назначается. Нужны вход green_5 и выход red_7.",
    needsOutput: false,
    text: () => delayFragment(),
  }),
]);

export function scenarioTemplate(id) {
  return SCENARIO_TEMPLATES.find((item) => item.id === id) ?? SCENARIO_TEMPLATES[0];
}

export function twoStationSource() {
  return `export class Dispatcher extends EventCombinator {
  init() {
    this.state.seenC = 0;
    this.state.seenT = 0;
    this.state.edgeT = null;
    this.state.station = "";
  }

  main() {
${indent(pulseFragment(WIRES.pulseA), 4)}
${indent(edgeFragment(), 4)}
${indent(delayFragment(), 4)}
${indent(selectFragment(), 4)}
  }
}
`;
}

function signalsOf(ready, station) {
  if (ready !== station) return "[]";
  return "[{ signal: Signal.Signals.signal_A, constant: 1 }]";
}

export function twoStationScheme(ready = "a", { includeLegacyEvent = true } = {}) {
  if (ready !== "a" && ready !== "b") {
    throw new Error("Готовность станции задаётся как a или b");
  }
  return `Constant({
  enabled: true,
  green_output: ${WIRES.readyA},
  signals: ${signalsOf(ready, "a")}
})

Constant({
  enabled: true,
  green_output: ${WIRES.readyB},
  signals: ${signalsOf(ready, "b")}
})

Constant({
  enabled: true,
  green_output: ${WIRES.inputC},
  signals: [{ signal: Signal.Signals.signal_C, constant: 1 }]
})

Constant({
  enabled: true,
  green_output: ${WIRES.pulseA},
  signals: []
})

Constant({
  enabled: true,
  red_output: ${WIRES.edgeB},
  signals: []
})

Constant({
  enabled: true,
  red_output: ${WIRES.delayC},
  signals: []
})

Arithmetic({
  green_input: ${WIRES.clock},
  green_output: ${WIRES.clock},
  left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: 1 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})

Decider({
  green_input: ${WIRES.clock},
  green_output: ${WIRES.inputT},
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
    right_operand: { constant: ${TRAIN_GATE} },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_T, constant: 1 }]
})

Decider({
  red_input: ${WIRES.pickA},
  green_output: ${WIRES.seenA},
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_C },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})

Decider({
  red_input: ${WIRES.pickB},
  green_output: ${WIRES.seenB},
  conditions: [{
    left_operand: { red: true, green: false, signal: Signal.Signals.signal_C },
    right_operand: { constant: 0 },
    operation: Decider.Operation.GT
  }],
  when_true: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})
${includeLegacyEvent ? `
event dispatcher = new EventCombinator({
  run: { every_tick: true, input_changed: false },
  state: {}
})
` : ""}`;
}

export const TWO_STATION_SCHEME = twoStationScheme("a");
export const TWO_STATION_SOURCE = twoStationSource();
