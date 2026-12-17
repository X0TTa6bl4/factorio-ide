/** Глобальный раздел с независимым событием для каждого состава. */

import { encodeDraftFile } from "./draft-store.js";

const IRON = ["Intermediate", "iron_plate"];
const COPPER = ["Intermediate", "copper_plate"];

const EXAMPLE_STOPS = [
  { id: 1, name: "Ожидание 1", kind: "parking", signal: "signal_A", waitTicks: 1 },
  { id: 2, name: "Ожидание 2", kind: "parking", signal: "signal_B", waitTicks: 1 },
  { id: 3, name: "Депо", kind: "depot", signal: "signal_D", waitTicks: 2 },
  { id: 4, name: "Погрузка iron-plate", kind: "load", signal: "signal_E", waitTicks: 3, cargo: IRON },
  { id: 5, name: "Разгрузка iron-plate", kind: "unload", signal: "signal_F", waitTicks: 2, cargo: IRON },
  { id: 6, name: "Погрузка copper-plate", kind: "load", signal: "signal_G", waitTicks: 3, cargo: COPPER },
  { id: 7, name: "Разгрузка copper-plate", kind: "unload", signal: "signal_H", waitTicks: 2, cargo: COPPER },
];

const EXAMPLE_TRAINS = [
  { name: "TrainOne", start: 1, fuel: 35, signal: "signal_1" },
  { name: "TrainTwo", start: 2, fuel: 18, signal: "signal_2" },
];

const NETWORKS = [
  { name: "green_train_request", color: "green" },
  { name: "red_train_busy", color: "red" },
  { name: "green_train_claim", color: "green" },
  { name: "green_train_status", color: "green" },
];

function trainSource({ name, ...config }) {
  const settings = { travelTicks: 4, capacity: 100, fuelPerTrip: 3, refuelTo: 40, ...config };
  return `${name} {
  config = ${JSON.stringify(settings)};
  public train = null;

  wires() {
    return {
      requests: Network.green_train_request,
      busy: Network.red_train_busy,
      claims: Network.green_train_claim,
      status: Network.green_train_status,
    };
  }

  init() {
    this.train = EventCombinator.Train.init(this.config, self.TrainStops.stops, this.wires());
  }

  main() {
    this.train = EventCombinator.Train.step(this.config, self.TrainStops.stops, this.train, this.wires());
  }
}
`;
}

function sectionScenario(source) {
  return { source, everyTick: true, inputChanged: false, stateText: "{}", timeoutMs: "1000" };
}

export function trainExampleDraft({
  stops = EXAMPLE_STOPS,
  trains = EXAMPLE_TRAINS,
  requests = "Signal.Intermediate.iron_plate",
  blockers = "",
} = {}) {
  const stationRows = stops.map((stop) => "    " + JSON.stringify(stop)).join(",\n");
  const scenario = sectionScenario(`TrainStops {
  public stops = [
${stationRows}
  ];
}

${trains.map(trainSource).join("\n")}`);
  const railwayScheme = NETWORKS.map((network, index) => {
    const port = network.color === "green" ? "green_output" : "red_output";
    return `constant railway_net_${index} = new Constant({
  enabled: true,
  ${port}: ${network.name},
  signals: []
})`;
  }).join("\n\n");
  const request = requests ? `Constant({
  enabled: true,
  green_output: green_train_request,
  signals: [{ signal: ${requests}, constant: 1 }]
})` : "";
  return encodeDraftFile({
    active: "s1",
    scheme: railwayScheme,
    scenario,
    tree: [
      { id: "s1", name: "Railway", type: "global-section", scheme: railwayScheme, scenario, networks: NETWORKS },
      { id: "s2", name: "Orders", type: "section", scheme: [request, blockers].filter(Boolean).join("\n\n"), scenario: sectionScenario("") },
    ],
  });
}
