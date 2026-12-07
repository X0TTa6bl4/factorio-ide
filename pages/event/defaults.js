/** Исходные тексты и настройки событийного сценария. Проект и стенд держат разные тексты. */

export const EVENT_SOURCE = `export class Arrival extends EventCombinator {
  init() {
    this.state.arrived = false;
  }

  main() {
    if (this.nextTick === 1) {
      this.state.arrived = true;
      Network.red_1.set(Signal.Signals.signal_A, 1);
    }
  }
}
`;

export const SECTION_SCENARIO_SOURCE = `Block {
  main() {
  }
}
`;

function scenarioSettings(source) {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

/** Стартовый сценарий проекта: новый черновик и «Очистить проект». */
export function pristineScenario() {
  return scenarioSettings(SECTION_SCENARIO_SOURCE);
}

/** Начальный текст прямой страницы pages/event/. */
export function standScenario() {
  return scenarioSettings(EVENT_SOURCE);
}
