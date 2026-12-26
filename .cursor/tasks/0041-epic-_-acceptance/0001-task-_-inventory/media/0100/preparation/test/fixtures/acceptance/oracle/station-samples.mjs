// Ручная расшифровка первой поездки. Никакой зависимости от расчёта itinerary.
function small(messages) {
  return {
    mode: messages ? 'R41-messages' : 'R41-original',
    roles: {
      's1.LoadingStation': [1, 4, 4, 0, 1],
      's2.UnloadingStation': [1, 6, 3, 0, 1],
      's3.Depot': [1, 0, 16, 1, 0],
      's4.RailNetwork': [2, 0, 0, 0, 0],
    },
    mail: messages ? [['LoadingStation.StationSim', 'UnloadingStation.StationSim', 8, 9, 0, 1]] : [],
    boundaries: [
      ...Array.from({ length: 9 }, () => [0, 0, 0, 0, 0]),
      [1, 0, 1, 0, 0],
      ...Array.from({ length: 6 }, () => [1, 0, 1, 0, messages ? 1 : 0]),
      [0, 1, 0, 1, messages ? 1 : 0],
      [0, 1, 0, 1, messages ? 1 : 0],
    ],
  };
}

export function stationSamples() {
  const train = 'Depot.TrainZero';
  const rail = 'Depot.RailReservations';
  const source = 'LoadingStationIronOre.StationSim';
  const target = 'UnloadingStation.StationSim';
  return {
    original: small(false),
    messages: small(true),
    dispatcher: {
      mode: 'R146',
      H: 360,
      roles: {
        's1.LoadingStation': [1, 7, 4, 0, 1],
        's5.LoadingStationIronOre': [1, 7, 4, 0, 1],
        's2.UnloadingStation': [1, 9, 4, 0, 1],
        's3.Depot': [0, 1, 44, 0, 11],
        's4.RailNetwork': [2, 0, 0, 0, 0],
        's6.Dispatcher': [1, 0, 46, 0, 0],
      },
      helpers: ['TrainInterrupts', 'TrainCore', 'DepotStationLogic'],
      parked: [
        ['TrainZero', 'DepotZero', 1, 40, 0],
        ['TrainOne', 'DepotOne', 1, 40, 0],
        ['TrainTwo', 'DepotTwo', 1, 40, 0],
        ['TrainThree', 'DepotThree', 1, 40, 0],
        ['TrainFour', 'DepotFour', 1, 40, 0],
      ],
      mail: [
        [313, 314, 'Depot.DepotZero', train, 'station-command', null],
        [314, 315, train, rail, 'reserve', null],
        [315, 316, rail, train, 'reservation', null],
        [316, 317, train, rail, 'departed', null],
        [320, 321, train, rail, 'arrive', null],
        [321, 322, rail, train, 'arrived', null],
        [323, 324, train, source, 'transfer', 8000],
        [324, 325, source, train, 'transferred', 2000],
        [325, 326, train, source, 'transfer', 6000],
        [326, 327, source, train, 'transferred', 2000],
        [327, 328, train, source, 'transfer', 4000],
        [328, 329, source, train, 'transferred', 2000],
        [329, 330, train, source, 'transfer', 2000],
        [330, 331, source, train, 'transferred', 2000],
        [331, 332, train, rail, 'reserve', null],
        [332, 333, rail, train, 'reservation', null],
        [333, 334, train, rail, 'departed', null],
        [337, 338, train, rail, 'arrive', null],
        [338, 339, rail, train, 'arrived', null],
        [340, 341, train, target, 'transfer', 8000],
        [341, 342, target, train, 'transferred', 2000],
        [342, 343, train, target, 'transfer', 6000],
        [343, 344, target, train, 'transferred', 2000],
        [344, 345, train, target, 'transfer', 4000],
        [345, 346, target, train, 'transferred', 2000],
        [346, 347, train, target, 'transfer', 2000],
        [347, 348, target, train, 'transferred', 2000],
      ],
      balances: [
        [325, 30000, 12000, 0, 2000],    [326, 30000, 12000, 2000, 0],
        [327, 28000, 12000, 2000, 2000], [328, 28000, 12000, 4000, 0],
        [329, 26000, 12000, 4000, 2000], [330, 26000, 12000, 6000, 0],
        [331, 24000, 12000, 6000, 2000], [332, 24000, 12000, 8000, 0],
        [342, 24000, 14000, 8000, -2000],[343, 24000, 14000, 6000, 0],
        [344, 24000, 16000, 6000, -2000],[345, 24000, 16000, 4000, 0],
        [346, 24000, 18000, 4000, -2000],[347, 24000, 18000, 2000, 0],
        [348, 24000, 20000, 2000, -2000],[349, 24000, 20000, 0, 0],
      ].map(([tick, stock, destination, cargo, pending]) =>
        ({ tick, stock, destination, cargo, pending, plates: 32000 })),
      final: [360, 24000, 20000, 0, 0, 32000],
    },
  };
}
