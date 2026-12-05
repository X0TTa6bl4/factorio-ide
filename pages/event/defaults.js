/** Исходные тексты и настройки событийного сценария. Проект и стенд держат разные тексты. */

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

export const SECTION_SCENARIO_SOURCE = `Block {
  before() {
  }

  after() {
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
