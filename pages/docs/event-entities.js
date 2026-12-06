/** Готовые именованные блоки для вкладки «События». */

export const ARRIVAL_SOURCE = `Arrival {
  public arrived = false;

  after() {
    if (this.tick === 1) {
      this.state.arrived = true;
      Network.red_1.set(Signal.Signals.signal_A, 1);
    }
  }
}
`;

export const STATION_SOURCE = `Station {
  public trainPresent = false;

  after() {
    if (this.tick === 2) {
      this.state.trainPresent = true;
      Network.red_1.set(Signal.Signals.signal_T, 1);
    }
    if (this.tick === 6) {
      this.state.trainPresent = false;
      Network.red_1.clear();
    }
  }
}
`;

export const TRAIN_SOURCE = `Train {
  public position = "station";
  until = 3;

  after() {
    if (this.tick === this.state.until) {
      const atStation = this.state.position === "station";
      this.state.position = atStation ? "transit" : "station";
      this.state.until = this.tick + (atStation ? 4 : 3);
    }
    Network.red_1.set(Signal.Signals.signal_T, this.state.position === "station" ? 1 : 0);
  }
}
`;

export const STORAGE_SOURCE = `Storage {
  public amount = 100;

  after() {
    if (this.tick === 3) this.state.amount += 40;
    if (this.tick === 6) this.state.amount -= 60;
    Network.red_1.set(Signal.Intermediate.iron_plate, this.state.amount);
  }
}
`;

export const LAMP_SOURCE = `Lamp {
  public lit = false;

  after() {
    this.state.lit = Network.red_1.get(Signal.Signals.signal_A) > 0;
  }
}
`;

export const LAMP_SCHEME = `Constant({
  enabled: true,
  red_output: red_1,
  signals: [{ signal: Signal.Signals.signal_A, constant: 4 }]
})
`;

export const PHASE_SCHEME = `Arithmetic({
  green_input: green_1,
  green_output: green_1,
  left_operand: { red: false, green: true, signal: Signal.Signals.signal_A },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.MUL,
  return: Signal.Signals.signal_B
})
`;

export const PHASE_SOURCE = `Feed {
	before() {
		if (this.tick === 10) Network.green_1.set(Signal.Signals.signal_A, 1);
	}

	after() {
		this.state.b = Network.green_1.get(Signal.Signals.signal_B);
		if (this.tick === 10) Network.green_1.set(Signal.Signals.signal_C, 7);
	}
}
`;

export const DISPATCHER_SOURCE = `Dispatcher {
  station = null;
  seenC = 0;
  seenT = 0;
  edgeT = null;

  before() {
    if (!this.state.station) {
      const signal = Signal.Signals.signal_A;
      if (Network.green_ready_a.get(signal) !== 0) {
        this.state.station = "a";
        Network.red_pick_a.set(Signal.Signals.signal_C, 1);
      } else if (Network.green_ready_b.get(signal) !== 0) {
        this.state.station = "b";
        Network.red_pick_b.set(Signal.Signals.signal_C, 1);
      }
    }
    const input = Network.green_1.get(Signal.Signals.signal_C);
    if (this.state.seenC === 0 && input !== 0) {
      Network.red_4.pulse(Signal.Signals.signal_B, 1);
    }
    this.state.seenC = input;
    if (this.tick === 14) Network.green_2.pulse(Signal.Signals.signal_A, 1);
    if (this.state.edgeT !== null && this.tick + 1 === this.state.edgeT + 5) {
      Network.red_7.pulse(Signal.Signals.signal_C, 1);
    }
  }

  after() {
    const train = Network.green_5.get(Signal.Signals.signal_T);
    if (this.state.seenT === 0 && train !== 0) this.state.edgeT = this.tick;
    this.state.seenT = train;
  }
}
`;
