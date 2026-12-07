import { EventCombinator, Network, Signal } from "../../../src/index.js";

const A = Signal.Signals.signal_A;

export class First extends EventCombinator {
  init() {
    this.state.n = 1;
    Network.red_1.set(A, 2);
  }

  main() {
    this.state.n = 9;
    Network.red_1.set(A, 9);
  }
}

export class Second extends EventCombinator {
  main() {
    while (true) {}
  }
}

export const devices = [First, Second];
