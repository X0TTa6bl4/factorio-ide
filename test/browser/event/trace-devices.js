import { EventCombinator, Network, Signal } from "../../../src/index.js";

const A = Signal.Signals.signal_A;

export class HoldPulse extends EventCombinator {
  init() {
    Network.red_1.set(A, 2);
  }

  main() {
    if (this.tick === 0) Network.red_1.pulse(A, 3, 2);
  }
}

export const devices = [HoldPulse];
