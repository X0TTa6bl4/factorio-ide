import assert from 'node:assert/strict';
import { equal, exact } from './inventory.mjs';

// 0035/0007 AR-01–05, порядок ролей в tree исходных примеров.
// Вектора — Constant, Arithmetic, Decider, Selector, Event.
const small = {
  's1.LoadingStation': [1, 4, 4, 0, 1],
  's2.UnloadingStation': [1, 6, 3, 0, 1],
  's3.Depot': [1, 0, 16, 1, 0],
  's4.RailNetwork': [2, 0, 0, 0, 0],
};
const large = {
  's1.LoadingStation': [1, 7, 4, 0, 1],
  's5.LoadingStationIronOre': [1, 7, 4, 0, 1],
  's2.UnloadingStation': [1, 9, 4, 0, 1],
  's3.Depot': [0, 1, 44, 0, 11],
  's4.RailNetwork': [2, 0, 0, 0, 0],
  's6.Dispatcher': [1, 0, 46, 0, 0],
};

function composition(record, name, table) {
  equal(record.mode, name, name + '/mode');
  equal(Object.keys(record.roles), Object.keys(table), name + '/order');
  exact(record.roles, table, name + '/roles');
}

function r41(sample, messages) {
  const name = messages ? 'R41-messages' : 'R41-original';
  composition(sample, name, small);
  const address = name + '/t8/LoadingStation.StationSim→UnloadingStation.StationSim';
  const route = ['LoadingStation.StationSim', 'UnloadingStation.StationSim', 8, 9, 0, 1];
  equal(sample.mail, messages ? [route] : [], address);
  equal(sample.boundaries.length, 18, name + '/length');
  for (let tick = 0; tick <= 17; tick++) {
    const c = Number(tick >= 9 && tick < 16);
    const t = Number(tick >= 16);
    const expected = [c, t, c, t, Number(messages && tick >= 10)];
    equal(sample.boundaries[tick], expected, name + '/t' + tick + '/CT+counter');
  }
}

const train = 'Depot.TrainZero';
const rail = 'Depot.RailReservations';
const loading = 'LoadingStationIronOre.StationSim';
const unloading = 'UnloadingStation.StationSim';

// 300 ожидания. На t301 видны T, на t302 готовность, на t303 адрес A.
// Y при t303 → ответ A на t304 → защёлка на t305.
// В match_merge на t309 clock=9. A+ore видны на шине t310.
// Ещё по одному переходу на выбор, захват и линию команды к DepotZero.
function itinerary() {
  const rows = [];
  function send(tick, from, to, type, amount = null) {
    rows.push([tick, tick + 1, from, to, type, amount]);
  }
  function leg(start, station) {
    send(start, train, rail, 'reserve');
    send(start + 1, rail, train, 'reservation');
    send(start + 2, train, rail, 'departed');
    const arrive = start + 2 + 4;
    send(arrive, train, rail, 'arrive');
    send(arrive + 1, rail, train, 'arrived');
    // arrived читается на arrive+2. Первое service — на следующем чтении.
    let request = arrive + 3;
    for (let left = 8000; left > 0; left -= 2000) {
      send(request, train, station, 'transfer', left);
      send(request + 1, station, train, 'transferred', 2000);
      request += 2;
    }
    return request; // чтение последнего подтверждения, разрешён следующий reserve
  }
  const command = 300 + 10 + 3;
  send(command, 'Depot.DepotZero', train, 'station-command');
  const loaded = leg(command + 1, loading);
  const unloaded = leg(loaded, unloading);
  return { rows, H: Math.max(360, unloaded + 1) };
}

function r146(sample) {
  composition(sample, 'R146', large);
  equal(sample.helpers, ['TrainInterrupts', 'TrainCore', 'DepotStationLogic'], 'R146/no-device');
  equal(sample.parked, ['Zero', 'One', 'Two', 'Three', 'Four'].map(id =>
    ['Train' + id, 'Depot' + id, 1, 40, 0]), 'R146/t0/parked');
  const { rows, H } = itinerary();
  equal(sample.H, H, 'R146/H');
  for (const [index, expected] of rows.entries()) {
    const [tick, , from, to, type] = expected;
    const path = 'R146/t' + tick + '/' + from + '→' + to + '/' + type;
    const actual = sample.mail[index];
    assert.ok(actual, path);
    for (const [field, label] of ['sent', 'delivery', 'sender', 'recipient', 'type', 'amount'].entries()) {
      equal(actual[field], expected[field], path + '/' + label);
    }
    equal(actual.length, expected.length, path + '/fields');
  }
  equal(sample.mail.length, rows.length, 'R146/mail count');

  // Только первая поездка. На каждом из восьми переносов склад изменяется
  // на один тик раньше приёма transferred. Знак поправки зависит от направления.
  let stock = 32000;
  let destination = 12000;
  let cargo = 0;
  let index = 0;
  for (const [sent, , from, , type] of rows) {
    if (type !== 'transferred') continue;
    const delta = from === loading ? 2000 : -2000;
    if (delta > 0) stock -= delta;
    else destination -= delta;
    for (const pending of [delta, 0]) {
      const tick = sent + (pending === 0 ? 2 : 1);
      const path = 'R146/t' + tick + '/' + train;
      if (pending === 0) cargo += delta;
      const row = sample.balances[index++];
      exact(row, { tick, stock, destination, cargo, pending, plates: 32000 }, path);
      equal(row.stock + row.destination + row.cargo + row.pending, 44000, path + '/balance');
    }
  }
  equal(sample.balances.length, index, 'R146/balance count');
  equal(sample.final, [H, 24000, 20000, 0, 0, 32000], 'R146/final');
}

export function stations(observed) {
  r41(observed.original, false);
  r41(observed.messages, true);
  r146(observed.dispatcher);
}
