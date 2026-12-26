import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hash, manifest, changedPaths, outcomes, migration } from './inventory.mjs';
import { chain, trajectory, editing, stations, measurement, provenance, graph, reconciliation } from './probes.mjs';
import { edited, measured, environment, traces, q1, q2, answer1, answer2, note, history, signatures } from './samples.mjs';
import { stationSamples } from './station-samples.mjs';
import { list, audit } from './history.mjs';
import { present, missing, selections } from './assignments.mjs';
import { variants, select, manual, standalone } from './variants.mjs';

assert.equal(process.env.ACCEPT_VARIANT, 'base', 'controls: ACCEPT_VARIANT=base');

// Повторно проверяем чистый пример перед каждой отдельной копией.
// Ошибка на другой границе, ошибка импорта и исключение самой подмены не засчитываются.
function compare(t, original, check, corrupt, path) {
  check(original);
  const copy = structuredClone(original);
  corrupt(copy);
  assert.notDeepEqual(copy, original);
  assert.throws(() => check(copy), error =>
    error.code === 'ERR_ASSERTION' && error.message.split('\n')[0] === path, path);
  t.diagnostic('обнаружено ' + path);
}

test('VI-01', t => {
  const files = [
    ['src/z.js', 'abc'], ['src/A.mjs', ''], ['.cursor/tasks/x/media/0100/run.log', 'pass'],
  ];
  const expected = manifest(files);
  const pairs = [
    ['src/A.mjs', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['src/z.js', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  ];
  assert.deepEqual(expected, { pairs, digest: hash(JSON.stringify(pairs)) });
  assert.deepEqual(manifest([...files].reverse()), expected);
  // Две физически разные фикстуры одинаковой длины. Чтение байтов без импорта.
  const directory = 'test/fixtures/architecture/samples/import-cycle/';
  const path = directory + 'module-a.mjs';
  const a = readFileSync(path);
  const b = readFileSync(directory + 'module-b.mjs');
  assert.equal(a.length, b.length);
  const original = manifest([[path, a]]);
  assert.deepEqual(original.pairs, [[path, '19ddc3af0915624bd4dba633f64dda7d5ec1e7aabb69a16dcf15b6dc22083cd3']]);
  assert.deepEqual(changedPaths(original, manifest([[path, readFileSync(path)]])), []);
  assert.deepEqual(changedPaths(original, manifest([[path, b]])), [path]);
  t.diagnostic('подмена байтов ' + path);
  for (const [change, paths] of [
    [rows => { rows[0][1] = 'abd'; }, ['src/z.js']],
    [rows => rows.push(['test/new.mjs', 'abc']), ['test/new.mjs']],
    [rows => { rows[0][0] = 'src/b.js'; }, ['src/b.js', 'src/z.js']],
    [rows => { rows[2][1] = 'fail'; }, []],
  ]) {
    const copy = structuredClone(files);
    assert.deepEqual(changedPaths(expected, manifest(copy)), []);
    change(copy);
    const after = manifest(copy);
    assert.deepEqual(changedPaths(expected, after), paths);
    assert.equal(after.digest === expected.digest, !paths.length);
    t.diagnostic(paths.join(', ') || 'журнал не изменил версию');
  }
});

// Два одинаковых конечных имени при разных файлах, группах и параметрах.
const plan = [
  { file: 'a.mjs', names: ['A', 'step'], parameter: 'A', profile: 'production', repeat: 1 },
  { file: 'b.mjs', names: ['B', 'step'], parameter: 'B', profile: 'production', repeat: 1 },
  { file: 'a.mjs', names: ['A', 'step'], parameter: 'A', profile: 'fast-mock', repeat: 1 },
  { file: 'b.mjs', names: ['B', 'step'], parameter: 'B', profile: 'fast-mock', repeat: 1 },
];
const logs = rows => rows.flatMap((row, id) => [{ id, phase: 'start', row }, { id, phase: 'pass', row }]);

test('VI-02', t => {
  // Контрольные мощности из отдельных назначений. Это план, не число выполненных тестов.
  assert.equal(Object.keys(present).length, 33);
  assert.equal(Object.keys(missing).length, 57);
  assert.deepEqual(selections.map(x => [x.check, x.files.length, x.cases.length]), [
    ['api', 21, 228], ['channels', 7, 88], ['inputs', 2, 19], ['timings', 2, 19],
    ['event', 6, 86], ['graph', 1, 31], ['delivery', 1, 13], ['full', 90, 1008],
  ]);
  const full = selections.find(x => x.check === 'full');
  assert.equal(new Set(full.cases.map(x => JSON.stringify([x.file, x.names]))).size, full.cases.length);
  assert.ok(full.files.every(file => !file.startsWith('test/fixtures/')));
  for (const file of Object.keys(present)) assert.ok(readFileSync(file).length, file);
  const counts = {};
  for (const row of variants) {
    counts[row.name] = (counts[row.name] ?? 0) + 1;
    assert.ok(row.input && row.expected && row.profile && row.attempts > 0, row.key);
    assert.ok(row.command.includes('ACCEPT_VARIANT=' + row.key + ' '), row.key);
    assert.ok(row.command.endsWith(row.seconds + 's node --test ' + row.file), row.key);
  }
  assert.deepEqual(counts, {
    engine: 48, routes: 52, cancellation: 72, stations: 16, isolation: 12, coverage: 15,
    graph: 7, decisions: 1, performance: 2396, stress: 172,
  });
  assert.equal(new Set(variants.map(x => x.name + '/' + x.key)).size, variants.length);
  assert.equal(standalone.filter(x => x.name === 'LZ-02').length, 4);
  assert.equal(standalone.filter(x => x.name === 'UZ-01').length, 1);
  assert.ok(manual.length && manual.every(x => !x.command && x.status === 'BLOCKED'));
  assert.equal(select('performance', 'work.P07.R41.original.root.atomic.desktop.cycles').seconds, 2400);
  assert.equal(select('cancellation', 'C06.configure.cooperative.10000.events').caseSeconds, 300);
  for (const key of ['', undefined, 'C06.root.atomic', 'C14.root.atomic', 'C99.root.cooperative']) {
    assert.throws(() => select('cancellation', key), /ACCEPT_VARIANT/);
  }
  assert.throws(() => select('performance', 'time.P06.L1000.long.root.atomic.desktop.A'), /ACCEPT_VARIANT/);
  t.diagnostic('План ' + JSON.stringify(counts) + ', без выполнения будущих назначений');
  const [a, b] = plan;
  const complete = { missing: [], extra: [], invalid: [] };
  function pair(mutate, missing, extra, invalid = []) {
    const rows = structuredClone(plan);
    assert.deepEqual(outcomes(plan, logs(rows)), complete);
    mutate(rows);
    assert.deepEqual(outcomes(plan, logs(rows)), { missing, extra, invalid });
    t.diagnostic(JSON.stringify({ missing, extra, invalid }));
  }
  pair(rows => { rows[1] = rows[0]; }, [b], [a]);
  const { parameter, ...without } = b;
  pair(rows => { delete rows[1].parameter; }, [b], [without]);
  pair(rows => { rows[1].profile = 'fast-mock'; }, [b], [plan[3]]);
  pair(rows => rows.push({ ...a, repeat: 2 }), [], [{ ...a, repeat: 2 }]);
  pair(rows => rows.push(rows[0]), [], [a]);
  pair(rows => { rows[1].names[0] = 'A'; }, [b], [{ ...b, names: ['A', 'step'] }]);
  for (const phase of ['unfinished', 'skip', 'todo', 'cancelled', 'fail']) {
    const events = logs(plan);
    assert.deepEqual(outcomes(plan, events), complete);
    if (phase === 'unfinished') events.splice(3, 1);
    else events[3].phase = phase;
    const invalid = [{ row: b, phase }];
    assert.deepEqual(outcomes(plan, events), { missing: [b], extra: [], invalid });
    t.diagnostic('B production: ' + phase);
  }
});

test('VI-03', t => {
  const record = {
    saved: { example: 'A=10 × 2', revision: 'v2-a', observer: 'UI', tick: 1, value: 20 },
    excluded: { property: 'before/after', basis: 'stage-2', active: false },
  };
  compare(t, record, migration, x => { x.saved.observer = 'Engine'; }, 'E02/receiver');
  compare(t, record, migration, x => { delete x.saved.example; }, 'E02/example');
  compare(t, record, migration, x => { delete x.excluded.basis; }, 'E11/decision');
  compare(t, record, migration, x => { x.saved.revision = 'v2-b'; }, 'E02/revision');
});

test('VI-04', t => {
  const row = (tick, b, c, parts) => ({
    tick, 'r.a/A': 10, 'g.b/B': b, 'r.c/C': c, 'g.zero/Z': { total: 0, parts },
  });
  const one = () => row(1, 20, 5, [{ plus: 12 }, { minus: -12 }]);
  const two = () => row(2, 20, 25, [{ plus: 14 }, { minus: -14 }]);
  const series = [row(0, 0, 0, []), one(), two(), one(), two()];
  compare(t, series, trajectory, x => { x[1]['r.c/C'] = 25; }, 'step/t1/r.c/C');
  compare(t, series, trajectory, x => { x[2]['g.zero/Z'].parts = x[1]['g.zero/Z'].parts; },
    'step/t2/g.zero/Z/parts/0/plus');
  compare(t, series, trajectory, x => { x[4]['r.c/C'] = 5; }, 'repeat/t2/r.c/C');
  // VF-01, заголовок t1 у всех трёх читателей неизменен.
  const step = () => ({ tick: 1, A: 10, B: 20, C: 5, from: 'Calc' });
  const pages = { engine: step(), root: step(), configure: step() };
  for (const side of Object.keys(pages)) {
    compare(t, pages, chain, x => { x[side].B = 10; }, side + '/B');
  }
});

test('VI-05', t => {
  const result = edited();
  compare(t, result, editing, x => { x.ui.network = 'r.alpha'; }, 'UI/network');
  compare(t, result, editing, x => { x.ui.selection = ['s1', 'configuration', 21, 28]; }, 'UI/selection/2');
  compare(t, result, editing, x => { x.ui.hints = ['alpha']; }, 'UI/hints/0');
  compare(t, result, editing, x => { x.ui.warnings = []; }, 'UI/warnings/0');
  compare(t, result, editing, x => { x.ui.part[1] = 'r.alpha'; }, 'UI/part/1');
  // VF-02. Даже при правильном r теряется символ после записи или открытия.
  for (const stage of ['accepted', 'slot', 'reopened']) {
    compare(t, result, editing, x => { x[stage] = x[stage].slice(0, -1); }, stage + '/text');
  }
  for (const mode of ['atomic', 'cooperative']) {
    compare(t, result, editing, x => { x.work[mode].processed = 65536; }, mode + '/A processed');
    compare(t, result, editing, x => { x.work[mode].processed++; }, mode + '/tail');
  }
});

test('VI-06', t => {
  const result = stationSamples();
  compare(t, result, stations, x => { x.messages.mail = []; },
    'R41-messages/t8/LoadingStation.StationSim→UnloadingStation.StationSim');
  compare(t, result, stations, x => { x.messages.boundaries[9][4] = 1; }, 'R41-messages/t9/CT+counter');
  compare(t, result, stations, x => { x.dispatcher.mail.splice(0, 1); },
    'R146/t313/Depot.DepotZero→Depot.TrainZero/station-command/sent');
  compare(t, result, stations, x => { x.dispatcher.balances[1].cargo += 2000; }, 'R146/t326/Depot.TrainZero/cargo');
  compare(t, result, stations, x => { x.dispatcher.balances[8].pending = 2000; }, 'R146/t342/Depot.TrainZero/pending');
  compare(t, result, stations, x => { x.dispatcher.mail.pop(); },
    'R146/t347/UnloadingStation.StationSim→Depot.TrainZero/transferred');
  // Груз всё ещё на поезде при правильном балансе с отрицательной поправкой.
  compare(t, result, stations, x => {
    x.dispatcher.balances[15] = { ...x.dispatcher.balances[14], tick: 349 };
  }, 'R146/t349/Depot.TrainZero/cargo');
  // VF-03. Число сообщений и состав устройств сохраняются.
  compare(t, result, stations, x => { x.dispatcher.mail[6][3] = 'LoadingStation.StationSim'; },
    'R146/t323/Depot.TrainZero→LoadingStationIronOre.StationSim/transfer/recipient');
  compare(t, result, stations, x => { x.dispatcher.H = 359; }, 'R146/H');
});

test('VI-07', t => {
  const result = measured();
  const check = x => assert.deepEqual(measurement(x), { median: 30.5, p95: 57, max: 60 });
  compare(t, result, check, x => { x.intervals[5].device = 'phone'; }, 'interval/5/device');
  compare(t, result, check, x => { delete x.intervals[9].end; }, 'interval/9/end');
  compare(t, result, check, x => { x.intervals[9].clock = 'wall'; }, 'interval/9/clock');
  compare(t, result, check, x => { x.P06.devices = 1000; }, 'P06/devices');
  compare(t, result, check, x => { x.loads.L1000.networks = 1000; }, 'L1000/networks');
  // VF-04. Значение на экране не меняется при лишней работе.
  compare(t, result, check, x => { x.sensors.traverse.during = 30; }, 'traverse/work');
  for (const name of Object.keys(result.sensors)) {
    compare(t, result, check, x => { delete x.sensors[name]; }, 'sensor/' + name);
    compare(t, result, check, x => { x.sensors[name].after = 5; }, name + '/calibration');
  }
  compare(t, result, check, x => { x.bytes = 2; }, 'messages/bytes');
  compare(t, result, check, x => { x.lifetime.ports = 1; }, 'lifetime/ports');
});

test('VI-08', t => {
  const result = environment();
  compare(t, result, provenance, x => { delete x.worker; }, 'worker/origin');
  compare(t, result, provenance, x => { delete x.game.before; }, 'game/before');
  compare(t, result, provenance, x => { x.game.source = 'experimental'; }, 'game/source');
  compare(t, result, provenance, x => { x.game.observer = 'API'; }, 'game/observer');
  compare(t, result, provenance, x => { x.phone.device = 'emulated'; }, 'phone/device');
  compare(t, result, provenance, x => { x.phone.load = 30; }, 'phone/load');
  compare(t, result, provenance, x => { x.drive.source = 'fixture'; }, 'Drive/source');
});

test('VI-09', t => {
  const result = traces();
  compare(t, result, graph, x => { delete x.report.files['src/dormant.mjs']; }, 'files/src/dormant.mjs');
  compare(t, result, graph, x => { x.report.targets.Worker = x.report.targets.Node; }, 'Worker/process');
  compare(t, result, graph, x => { x.report.targets.Worker.functionHits = 2; }, 'Worker/f');
  compare(t, result, graph, x => { x.report.targets.page.source = x.report.targets.page.source.replace('1', '2'); },
    'page/bytes');
  compare(t, result, graph, x => { delete x.report.targets.Worker.branches.no; }, 'Worker/branches/no');
  // VF-05. Подтверждение изолированного origin требуется независимо от метки процесса.
  compare(t, result, graph, x => { x.edges.pop(); }, 'graph/2');
  for (const process of ['Node', 'page', 'Worker']) {
    compare(t, result, graph, x => { delete x.report.targets[process]; }, process);
  }
  compare(t, result, graph, x => { delete x.event.received.origin; }, 'worker/independent origin');
});

test('VI-10', t => {
  const first = history(q1, '', [answer1, note]);
  const baseline = list(first);
  const evidence = signatures();
  assert.deepEqual(audit(first, baseline, evidence, 'admission').ids, ['Q81']);
  const pending = history(q1, q2.replace('[x]', '[ ]'), [answer1, note]);
  const second = list(pending);
  assert.deepEqual(audit(pending, baseline, evidence, 'inventory').open, ['Q84']);
  const completed = history(q1, q2, [answer1, note, answer2]);
  const clean = { section: completed, evidence, events: logs(plan) };
  const check = sample => reconciliation(plan, sample.events, second, sample.section, sample.evidence, 'admission');
  const accepted = check(clean);
  assert.deepEqual(accepted.ids, ['Q81', 'Q84']);
  assert.deepEqual(accepted.open, []);
  assert.deepEqual(check({ ...clean, section: completed.replace('Q99', 'Q84') }), accepted);
  function replace(source, replacement, path) {
    compare(t, clean, check, x => { x.section = completed.replace(source, replacement); }, path);
  }
  replace(q1 + '\n', '', 'missing/Q81');
  replace(q2, q2 + '\n' + q2, 'duplicate/Q84');
  replace(q1, q1.replace('первого', 'другого'), 'wording/Q81');
  replace(q1 + '\n' + q2, q2 + '\n' + q1, 'order/Q81');
  replace(note, '', 'history/1');
  replace(q2, '- [ ] Q84', 'unparsed');
  replace(q2, q2 + '\n- [ ] Q91 · 04.01.2000 · Новый вариант', 'open/Q91');
  replace(answer2, '', 'answer-source/Q84');
  compare(t, clean, check, x => { delete x.evidence.Q84; }, 'answer/Q84');
  compare(t, clean, check, x => { x.evidence.Q84.check.answer = hash(answer1); }, 'effects-version/Q84');
  // VF-06. Изменяем один путь в записи запуска, затем отдельно одно основание.
  compare(t, clean, check, x => { x.events[0].row.file = 'moved.mjs'; }, 'runs/missing/0');
  compare(t, clean, check, x => { delete x.evidence.Q84.check; }, 'effects/Q84');
  // Отдельно путь из настоящего назначения 0002. Здесь поданы события, не журнал запуска.
  const assigned = selections.find(x => x.check === 'api').cases;
  const api = { ...clean, events: logs(assigned) };
  const inventory = x => reconciliation(assigned, x.events, second, x.section, x.evidence, 'inventory');
  compare(t, api, inventory, x => { x.events[0].row.file = 'test/module/engine/circuit.test.mjs'; },
    'runs/missing/0');
});
