/** Исходные текст и настройки событийного сценария. Общие для редактора и стенда. */

export const EVENT_SOURCE = `export class Arrival extends EventCombinator {
  init() {
    this.state.arrived = false;
  }

  main() {
    if (this.nextTick === 1) {
      this.state.arrived = true;
      this.setOutput({
        red: true,
        green: false,
        signals: [{ signal: Signal.Signals.signal_A, constant: 1 }]
      });
    }
  }
}
`;

export function pristineScenario() {
  return {
    source: EVENT_SOURCE,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}
