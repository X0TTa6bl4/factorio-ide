/** Общая логика независимых событий поездов. Все изменения сети публикуются вместе с тиком. */

import { RuntimeError } from "./errors.js";
import { isInt32 } from "./int32.js";
import { Signal } from "./signal-profile.js";
import { channelKey } from "./signal-token.js";

const LOW_FUEL = 20;

function check(condition, message) {
  if (!condition) throw new RuntimeError("invalid-train-event", message);
}

function integer(value, minimum = 0) {
  return isInt32(value) && value >= minimum;
}

function virtual(name) {
  const signal = Signal.Signals[name];
  check(signal?.kind === "signal", `Неизвестный виртуальный сигнал ${name}`);
  return signal;
}

function cargoSignal(path) {
  check(Array.isArray(path) && path.length === 2, "Укажите сигнал груза как [группа, сигнал]");
  const signal = Signal[path[0]]?.[path[1]];
  check(signal?.kind === "signal", `Неизвестный сигнал груза ${path.join(".")}`);
  return signal;
}

function readStops(layout) {
  const stops = new Map();
  const channels = new Set();
  for (const stop of layout) {
    check(integer(stop.id, 1) && !stops.has(stop.id), "ID остановок должны быть положительными и уникальными");
    check(typeof stop.name === "string" && stop.name !== "", "У остановки должно быть имя");
    check(["load", "unload", "depot", "parking"].includes(stop.kind), `Неизвестный тип остановки ${stop.name}`);
    check(integer(stop.waitTicks, 1), `waitTicks остановки ${stop.name} должен быть положительным`);
    const status = virtual(stop.signal);
    check(!channels.has(status), `Повтор сигнала остановки ${stop.signal}`);
    channels.add(status);
    let cargo = null;
    if (stop.kind === "load" || stop.kind === "unload") {
      cargo = cargoSignal(stop.cargo);
    }
    stops.set(stop.id, { ...stop, status, cargo });
  }
  return stops;
}

function initialWait(stop, cargo, amount) {
  if (stop.kind === "depot") return stop.waitTicks;
  if (stop.kind === "parking") return 0;
  const matchingCargo = channelKey(stop.cargo) === cargo;
  if ((stop.kind === "load" && (amount === 0 || matchingCargo)) || (stop.kind === "unload" && matchingCargo)) {
    return stop.waitTicks;
  }
  return 0;
}

function arrive(train, stop) {
  train.station = stop.id;
  train.destination = null;
  train.waitRemaining = stop.waitTicks;
}

function service(train, stop, config) {
  // Доля оставшейся работы за тик. Последний тик доводит груз до заданной границы.
  if (stop.kind === "load") {
    train.commodity = channelKey(stop.cargo);
    train.cargo += Math.ceil((config.capacity - train.cargo) / train.waitRemaining);
  } else if (stop.kind === "unload") {
    train.cargo -= Math.ceil(train.cargo / train.waitRemaining);
    if (train.cargo === 0) train.commodity = null;
  } else if (stop.kind === "depot") {
    train.fuel += Math.ceil(Math.max(0, config.refuelTo - train.fuel) / train.waitRemaining);
  }
  train.waitRemaining -= 1;
}

function available(stop, train, wires, earlierClaims) {
  return stop.id !== train.station
    && wires.busy.get(stop.status) <= 0
    && wires.status.get(stop.status) === 0
    && !earlierClaims.has(stop.id);
}

function chooseTarget(stops, train, wires, earlierClaims, schedule) {
  const options = [...stops.values()].filter((stop) => stop.id !== train.station);
  const free = (stop) => available(stop, train, wires, earlierClaims);
  const depot = () => options.find((stop) => stop.kind === "depot" && free(stop));

  if (train.fuel < LOW_FUEL) {
    return { stop: depot(), reason: "low-fuel" };
  }

  const candidates = train.cargo > 0
    ? options.filter((stop) => stop.kind === "unload" && channelKey(stop.cargo) === train.commodity)
    : options.filter((stop) => stop.kind === "load" && wires.requests.get(stop.cargo) > 0);
  const target = candidates.find(free);
  if (target) return { stop: target, reason: target.kind };
  if (candidates.length > 0) return { stop: depot(), reason: "destination-full" };
  if (train.cargo > 0) return { stop: null, reason: "no-destination" };

  for (let offset = 0; offset < schedule.length; offset += 1) {
    const index = (train.scheduleIndex + offset) % schedule.length;
    const scheduled = options.filter((stop) => stop.name === schedule[index]);
    if (scheduled.length === 0) continue;
    const next = scheduled.find(free);
    if (next) return { stop: next, reason: "schedule", scheduleIndex: index };
    return { stop: depot(), reason: "destination-full" };
  }
  return { stop: null, reason: "no-request" };
}

function publish(train, stops, wires, claim, previous = null) {
  if (previous !== null && previous !== train.station && previous !== train.destination) {
    wires.status.set(stops.get(previous).status, 0);
  }
  train.stationName = stops.get(train.station)?.name ?? null;
  train.destinationName = stops.get(train.destination)?.name ?? null;
  if (train.station !== null) wires.status.set(stops.get(train.station).status, 1);
  if (train.destination !== null) wires.status.set(stops.get(train.destination).status, 2);
  wires.claims.set(claim, train.claim ?? 0);
}

function depart(train, target, config, scheduleIndex) {
  train.station = null;
  train.destination = target.id;
  train.claim = null;
  train.fuel = Math.max(0, train.fuel - config.fuelPerTrip);
  train.travelRemaining = config.travelTicks;
  if (scheduleIndex !== undefined) train.scheduleIndex = (scheduleIndex + 1) % config.schedule.length;
}

export const TrainEvent = Object.freeze({
  init(config, layout, wires) {
    const stops = readStops(layout);
    const start = stops.get(config.start);
    check(start, `Не найдена начальная остановка ${config.start}`);
    check(integer(config.travelTicks, 1) && integer(config.capacity, 1), "travelTicks и capacity должны быть положительными");
    check(integer(config.fuel) && integer(config.fuelPerTrip) && integer(config.refuelTo, LOW_FUEL), "Неверные параметры топлива");
    const schedule = config.schedule ?? [];
    const stopNames = new Set(layout.map((stop) => stop.name));
    check(Array.isArray(schedule) && schedule.every((name) => stopNames.has(name)), "schedule должен содержать имена известных остановок");
    const amount = config.cargo ?? 0;
    check(integer(amount) && amount <= config.capacity, "Начальный груз вне вместимости поезда");
    const commodity = amount > 0 ? channelKey(cargoSignal(config.commodity)) : null;
    const train = {
      station: start.id,
      destination: null,
      claim: null,
      reason: "start",
      scheduleIndex: schedule.length > 1 && schedule[0] === start.name ? 1 : 0,
      travelRemaining: 0,
      waitRemaining: initialWait(start, commodity, amount),
      cargo: amount,
      commodity,
      fuel: config.fuel,
    };
    publish(train, stops, wires, virtual(config.signal));
    return train;
  },

  step(config, layout, previous, wires) {
    const stops = readStops(layout);
    const claim = virtual(config.signal);
    const train = { ...previous };
    const previousStop = train.station ?? train.destination;
    const expected = train.station === null ? 2 : 1;
    check(wires.status.get(stops.get(previousStop).status) === expected, "Конфликт поездов на остановке");
    check(wires.claims.get(claim) === (train.claim ?? 0), "Сигнал заявки поезда должен быть уникальным");
    if (train.destination !== null) {
      train.travelRemaining -= 1;
      if (train.travelRemaining === 0) arrive(train, stops.get(train.destination));
    } else {
      if (train.waitRemaining > 0) service(train, stops.get(train.station), config);
      if (train.waitRemaining === 0) {
        const earlierClaims = new Set(wires.claims.read()
          .filter(({ signal }) => channelKey(signal) < channelKey(claim))
          .map(({ constant }) => constant));
        const { stop, reason, scheduleIndex } = chooseTarget(stops, train, wires, earlierClaims, config.schedule ?? []);
        train.reason = reason;
        // Каждый поезд объявляет заявку на общей границе и проверяет её на следующей.
        if (stop && stop.id === train.claim) depart(train, stop, config, scheduleIndex);
        else train.claim = stop?.id ?? null;
      }
    }
    publish(train, stops, wires, claim, previousStop);
    return train;
  },
});
