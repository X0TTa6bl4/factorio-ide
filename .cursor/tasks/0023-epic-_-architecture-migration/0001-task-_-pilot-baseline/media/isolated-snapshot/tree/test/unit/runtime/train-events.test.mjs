import assert from "node:assert/strict";
import test from "node:test";

import { decodeDraftFile } from "../../../src/draft-store.js";
import { Signal, compileProjectSections } from "../../../src/index.js";
import { trainExampleDraft } from "../../../src/train-example.js";

const BUSY = `Constant({
  enabled: true,
  red_output: red_train_busy,
  signals: [{ signal: Signal.Signals.signal_F, constant: 1 }]
})`;

async function project(options, orderEvents = "") {
  const { snapshot } = decodeDraftFile(trainExampleDraft(options));
  snapshot.tree.find(({ name }) => name === "Orders").scenario.source = orderEvents;
  const compiled = compileProjectSections(snapshot);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const run = await compiled.circuit.createSimulation();
  const status = compiled.circuit.networks.find(({ name }) => name === "green_train_status");
  const state = (name = "TrainOne") => {
    const device = compiled.circuit.devices.find((item) => item.constructor.name === name);
    return run.device(device).state.train;
  };
  return {
    run,
    state,
    until: async (tick) => {
      while (run.tick < tick) await run.step();
    },
    status: (signal) => run.read(status, Signal.Signals[signal]),
  };
}

test("поезда в одном проекте независимо грузятся, разгружаются и заправляются", async () => {
  const { run, state, until, status } = await project();
  assert.equal(status("signal_A"), 1);
  assert.equal(state().destination, null);

  await until(2);
  assert.equal(state().destinationName, "Погрузка iron-plate");
  assert.equal(state().travelRemaining, 4);
  assert.equal(state("TrainTwo").destinationName, "Депо");
  assert.equal(state("TrainTwo").reason, "low-fuel");
  assert.equal(status("signal_E"), 2);
  assert.equal(status("signal_A"), 0);

  await until(5);
  assert.equal(state().travelRemaining, 1);
  await run.step();
  assert.equal(state().stationName, "Погрузка iron-plate");
  assert.equal(state().waitRemaining, 3);
  assert.equal(status("signal_E"), 1);
  await until(8);
  assert.equal(state().cargo, 67);
  assert.equal(state("TrainTwo").fuel, 40);
  await until(9);
  assert.equal(state().cargo, 100);
  await until(10);
  assert.equal(state().destinationName, "Разгрузка iron-plate");
  await until(14);
  assert.equal(state().cargo, 100);
  assert.equal(state().waitRemaining, 2);
  await until(15);
  assert.equal(state().cargo, 50);
  await until(16);
  assert.equal(state().cargo, 0);
  assert.equal(state().commodity, null);
});

test("два одновременных запроса к станции дают один резерв независимо от порядка классов", async () => {
  const trains = [
    { name: "TrainTwo", start: 2, fuel: 20, signal: "signal_2" },
    { name: "TrainOne", start: 1, fuel: 20, signal: "signal_1" },
  ];
  const { run, state, until, status } = await project({ trains });
  await until(1);
  assert.equal(state().claim, 4);
  assert.equal(state("TrainTwo").claim, 4);
  const retryFrom = run.capture();

  await until(3);
  assert.equal(state().destination, 4);
  assert.equal(state("TrainTwo").destination, 3);
  assert.equal(state("TrainTwo").reason, "destination-full");
  assert.equal(status("signal_E"), 2);
  const expected = [state(), state("TrainTwo")];

  await run.restore(retryFrom);
  await until(3);
  assert.deepEqual([state(), state("TrainTwo")], expected);
});

test("занятая разгрузка отправляет поезд с грузом в депо, медная заявка выбирает медную погрузку", async () => {
  const withCargo = await project({
    trains: [{
      name: "TrainOne", start: 1, signal: "signal_1", fuel: 35, cargo: 50,
      commodity: ["Intermediate", "iron_plate"],
    }],
    blockers: BUSY,
  });
  await withCargo.until(2);
  assert.equal(withCargo.state().destinationName, "Депо");
  assert.equal(withCargo.state().reason, "destination-full");
  assert.equal(withCargo.state().cargo, 50);

  const copper = await project({ requests: "Signal.Intermediate.copper_plate" });
  await copper.until(2);
  assert.equal(copper.state().destinationName, "Погрузка copper-plate");
});

test("без заявок поезд исполняет циклическое расписание", async () => {
  const { state, until } = await project({
    requests: "",
    trains: [{
      name: "TrainOne", start: 1, signal: "signal_1", fuel: 35,
      schedule: ["Ожидание 1", "Ожидание 1", "Ожидание 2"], travelTicks: 1,
    }],
  });
  await until(2);
  assert.equal(state().reason, "schedule");
  assert.equal(state().destinationName, "Ожидание 2");
  await until(3);
  assert.equal(state().stationName, "Ожидание 2");
  await until(6);
  assert.equal(state().stationName, "Ожидание 1");
});


test("закрытие уже зарезервированной станции не отменяет поездку", async () => {
  const closeDuringTravel = `CloseStop {
    main() {
      if (this.nextTick === 3) Network.red_train_busy.set(Signal.Signals.signal_E, 1);
    }
  }`;
  const { until, state, status } = await project({}, closeDuringTravel);
  await until(2);
  assert.equal(state().destinationName, "Погрузка iron-plate");
  await until(4);
  assert.equal(status("signal_E"), 2);
  await until(6);
  assert.equal(state().stationName, "Погрузка iron-plate");
  assert.equal(status("signal_E"), 1);
});
