/** Фикстуры протокола BASE-02: одна сеть 10×10 и 1000 различных ключей сетей. */

export const TEN_SIGNALS = Object.freeze([
  "signal_A", "signal_B", "signal_C", "signal_D", "signal_E",
  "signal_F", "signal_G", "signal_H", "signal_0", "signal_1",
]);

/** Отдельный провод без конкурирующего пересчёта на том же тике; шаг меняет один канал. */
export const SCALE_STEP_TARGET_NETWORK = "green_1000";
export const SCALE_STEP_TARGET_CHANNEL = "signal_A";
/** Имя канала в DOM панели (dataset.channel), не ключ Signal.Signals. */
export const SCALE_STEP_TARGET_CHANNEL_DOM = "signal-A";
export const SCALE_EVENT_DECL = "event Baseline_scale = new EventCombinator({ state: {} })";

export const SCALE_STEP_SCENARIO = `export class Baseline_scale extends EventCombinator {
  main() {
    if (this.tick === 0) Network.${SCALE_STEP_TARGET_NETWORK}.set(Signal.Signals.${SCALE_STEP_TARGET_CHANNEL}, 9999);
  }
}`;

function scenarioBook(source, blockName = "Baseline_scale", network = SCALE_STEP_TARGET_NETWORK) {
  return {
    migrated: true,
    selected: "ev1",
    pending: null,
    legacy: null,
    blocks: [{
      id: "ev1",
      name: blockName,
      source,
      stateEdit: null,
      bindings: [{
        id: "b1",
        direction: "out",
        port: network,
        networkId: "seen-scale",
        network,
        color: "green",
      }],
    }],
    seenNetworks: [{ id: "seen-scale", name: network, color: "green" }],
    nextBinding: 2,
    choice: null,
  };
}

export const SCALE_STEP_FIRST_SIGNAL = "signal_A";

/** Одна сеть green_1: 10 блоков → 10 подключений и 10 разных сигналов (0020/0008, CAT ten-by-ten). */
export function schemeOneNetworkTenByTen() {
  return TEN_SIGNALS.map((sig, index) => `constant bench_${index + 1} = new Constant({
  enabled: true,
  green_output: green_1,
  signals: [{ signal: Signal.Signals.${sig}, constant: ${index + 1} }]
})`).join("\n") + "\n";
}

/** count констант на count разных проводах green_1 … green_count. */
export function schemeDistinctNetworkKeys(count) {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("Число сетей должно быть целым от 1");
  }
  return Array.from({ length: count }, (_, index) => {
    const n = index + 1;
    return `constant net_${n} = new Constant({
  enabled: true,
  green_output: green_${n},
  signals: [{ signal: Signal.Signals.signal_A, constant: ${n} }]
})`;
  }).join("\n") + "\n";
}

/** count сетей: green_1…green_{count−1} с константами, green_count объявлен выключенной константой + событие шага. */
export function schemeDistinctNetworkKeysWithEvent(count) {
  if (!Number.isInteger(count) || count < 2) {
    throw new Error("Для scale-step нужно не меньше двух сетей");
  }
  const head = schemeDistinctNetworkKeys(count - 1);
  const tail = `constant net_${count} = new Constant({
  enabled: true,
  green_output: green_${count},
  signals: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})
`;
  return `${head}${tail}${SCALE_EVENT_DECL}\n`;
}

/** Мини-схема для смены red_output (topology-debounce). */
export function schemePortChangeBase() {
  return Array.from({ length: 30 }, (_, index) => `Constant(
\tenabled: true,
\tred_output: red_1,
\tsignals: [{ signal: Signal.Signals.signal_clock, constant: ${index + 1} }]
)`).join("\n\n") + "\n";
}

export function scenarioBlock(source) {
  return {
    source,
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

export function configureDraft(scheme, scenarioSource = "") {
  const scenario = scenarioBlock(scenarioSource);
  const section = {
    id: "s1",
    type: "section",
    name: "Baseline",
    scheme,
    scenario,
  };
  if (scenarioSource) {
    section.book = scenarioBook(scenarioSource);
    section.scenario = scenarioBlock("");
  }
  return JSON.stringify({
    format: "f-logic-draft",
    version: 1,
    revision: 1,
    scheme,
    scenario,
    active: "s1",
    tree: [section],
  });
}

/** Две сети + событие, меняющее signal-A на обеих на тике 0 (контроль two-channels). */
export const INVALID_TWO_CHANNEL_SCENARIO = `export class Baseline_scale extends EventCombinator {
  main() {
    if (this.tick === 0) {
      Network.green_1.set(Signal.Signals.${SCALE_STEP_FIRST_SIGNAL}, 1111);
      Network.green_2.set(Signal.Signals.${SCALE_STEP_FIRST_SIGNAL}, 2222);
    }
  }
}`;

export function schemeTwoNetworksDualEvent() {
  return `${schemeDistinctNetworkKeys(2)}${SCALE_EVENT_DECL}\n`;
}

export function expectedNetworkKeyCount(schemeLabel) {
  if (schemeLabel === "ten-by-ten-one-network") return 1;
  if (schemeLabel === "scale-1000-network-keys") return 1000;
  return null;
}