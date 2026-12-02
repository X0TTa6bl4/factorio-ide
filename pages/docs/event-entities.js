/** Самостоятельные сценарии для событийного стенда. */
export const STATION_SOURCE = `export class StationScenario extends EventCombinator {
  init() {
    this.state.trainPresent = false;
  }

  main() {
    if (this.nextTick === 3) this.state.trainPresent = true;
    if (this.nextTick === 7) this.state.trainPresent = false;
    this.setOutput({
      red: true, green: false,
      signals: this.state.trainPresent
        ? [{ signal: Signal.Signals.signal_T, constant: 1 }]
        : []
    });
  }
}
`;

export const TRAIN_SOURCE = `export class TrainScenario extends EventCombinator {
  init() {
    this.state.position = "station";
    this.state.until = 3;
    this.setOutput({ red: true, green: false,
      signals: [{ signal: Signal.Signals.signal_T, constant: 1 }] });
  }

  main() {
    if (this.nextTick === this.state.until) {
      const atStation = this.state.position === "station";
      this.state.position = atStation ? "transit" : "station";
      this.state.until = this.nextTick + (atStation ? 4 : 3);
      this.setOutput({ red: true, green: false,
        signals: atStation ? []
          : [{ signal: Signal.Signals.signal_T, constant: 1 }] });
    }
  }
}
`;

export const STORAGE_SOURCE = `export class Storage extends EventCombinator {
  init() {
    this.state.amount = 100;
    this.publish();
  }

  main() {
    if (this.nextTick === 3) this.state.amount += 40;
    if (this.nextTick === 6) this.state.amount -= 60;
    this.publish();
  }

  publish() {
    this.setOutput({ red: true, green: false,
      signals: [{ signal: Signal.Intermediate.iron_plate,
        constant: this.state.amount }] });
  }
}
`;
