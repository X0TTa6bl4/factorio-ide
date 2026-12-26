import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { coverage, equal, exact, outcomes } from './inventory.mjs';
import { stations } from './stations.mjs';
import { audit } from './history.mjs';

// 0100 — только условия. Прямой запуск зарезервирован для настоящих действий
// 0200. В этом файле нет запасного пути, который выдал бы образец за опыт.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  throw new Error('NOT_RUN VF-01…06. Для прямого прогона требуется подключение 0200.');
}

// VF-01. E02. Отдельно проверяем сам тик и то, что дошло до каждого читателя.
export function chain(result) {
  for (const side of ['engine', 'root', 'configure']) {
    exact(result[side], { tick: 1, A: 10, B: 20, C: 5, from: 'Calc' }, side);
  }
}

export function trajectory(result) {
  for (const [index, tick] of [0, 1, 2, 1, 2].entries()) {
    const entry = result[index];
    const point = ['init', 'step', 'step', 'Back', 'repeat'][index] + '/t' + tick;
    exact(entry, {
      tick, 'r.a/A': 10, 'g.b/B': [0, 20, 20][tick], 'r.c/C': [0, 5, 25][tick],
      'g.zero/Z': { total: 0, parts: [{ plus: [0, 12, 14][tick] }, { minus: [0, -12, -14][tick] }].filter(
        part => tick > 0
      ) },
    }, point);
  }
  equal(result.length, 5, 'trajectory/length');
}

// AC-01 и AW-07. UTF-16, выход Src — первое вхождение, вход Calc — второе.
export const A = 'Constant Src(output:[r.alpha],signals:[{signal:Signal.A,constant:10}])\n' +
  'Arithmetic Calc(input:[r.alpha],output:[g.b],leftOperand:{signal:Signal.A,source:[r]},' +
  'operation:MUL,rightOperand:{constant:2},outputSignal:Signal.B)';
export const B = '// 😀\nconst extra = 5\n' + A.replaceAll('r.alpha', 'g.beta').replace('[r]', '[g]');

// VF-02. Две правки после r=0 в s1. Сравниваем каждый полученный текст,
// координаты, сохранённую версию и повторное открытие.
export function editing(record) {
  exact(record.input, [A, B], 'input');
  equal(record.r, 2, 'revision');
  for (const name of ['accepted', 'slot', 'reopened']) equal(record[name], B, name + '/text');
  equal(record.slotRevision, 2, 'slot/revision');
  assert.ok(record.session && record.reopenedSession && record.session !== record.reopenedSession, 'session');
  const from = B.indexOf('g.beta');
  exact(record.ui, {
    network: 'g.beta', color: 'green', hints: ['beta'], warnings: ['unused-const'],
    part: ['Src', 'g.beta', 10], step: ['Calc', 'g.b', 20],
    selection: ['s1', 'configuration', from, from + 6],
  }, 'UI');
  // Сигнал после первого реального блока. Снятие показа A само по себе не даёт отмены.
  for (const mode of ['atomic', 'cooperative']) {
    const a = record.work[mode];
    equal(a.before, 256, mode + '/first block');
    assert.ok(Number.isInteger(a.processed) && a.processed >= a.before && a.processed < 65536,
      mode + '/A processed');
    assert.ok(Number.isInteger(a.atCancel) && a.atCancel >= a.before && a.atCancel <= a.processed,
      mode + '/Cancel');
    if (mode === 'atomic') {
      equal(a.atCancel, a.before, mode + '/signal');
      assert.ok(a.processed - a.before <= 256, mode + '/tail');
    } else equal(a.processed, a.atCancel, mode + '/tail');
    equal(a.published, false, mode + '/publication');
    equal(a.next, [65536, 65537], mode + '/B');
  }
}

// VF-03. Различаются документы, обе станции, расчёт H и первое отсутствие ответа.
export { stations };

// VF-04. Три независимые сети на каждую десятку устройств по TST-004.
// Прирост на том же экземпляре измеряем до обнуления базы.
export function measurement(sample) {
  for (const size of [30, 100, 300, 1000, 5000]) {
    const groups = size / 10;
    exact(sample.loads['L' + size], {
      devices: size, networks: groups * 3,
      byType: [2 * groups, 3 * groups, 3 * groups, groups, groups],
    }, 'L' + size);
  }
  exact(sample.P06, { devices: 1002, networks: 1000, events: 2 }, 'P06');
  for (const name of ['get', 'keys', 'clone', 'traverse', 'redraw']) {
    const sensor = sample.sensors[name];
    assert.ok(sensor, 'sensor/' + name);
    equal(sensor.source, sample.instance, name + '/instance');
    equal(sensor.after - sensor.before, 1, name + '/calibration');
    equal(sensor.during, 0, name + '/work');
  }
  assert.ok(sample.instance, 'instance');
  // Контрольное сообщение — два символа UTF-8, три байта полезной нагрузки.
  equal(sample.bytes, Buffer.byteLength('Aя'), 'messages/bytes');
  equal(sample.transfers, [1, 1], 'messages/count');
  exact(sample.lifetime, { ports: 0, subscriptions: 0, timers: 0, eventWorkers: 0 }, 'lifetime');
  equal(sample.clock, 'monotonic-ms', 'clock');
  const durations = [];
  for (const [i, entry] of sample.intervals.entries()) {
    const path = 'interval/' + i;
    equal(entry.device, 'desktop', path + '/device');
    equal(entry.clock, sample.clock, path + '/clock');
    assert.ok(Number.isFinite(entry.start), path + '/start');
    assert.ok(Number.isFinite(entry.end) && entry.end > entry.start, path + '/end');
    equal(entry.visible, true, path + '/visibility');
    durations.push(entry.end - entry.start);
  }
  equal(durations.length, 60, 'interval/count');
  durations.sort((a, b) => a - b);
  return { median: (durations[29] + durations[30]) / 2,
    p95: durations[Math.ceil(0.95 * durations.length) - 1], max: durations.at(-1) };
}

// VF-05. Отдельные свидетельства разных процессов. Условные локальные
// адреса нужны только для упражнений по распознаванию источника.
export function origin(observation) {
  const { page, worker, program, received } = observation;
  assert.ok(page && worker, 'worker/origin');
  equal(new URL(worker).origin, worker, 'worker/URL');
  assert.notEqual(worker, page, 'worker/isolation');
  equal(received.origin, worker, 'worker/independent origin');
  equal(received.type, 'DedicatedWorker', 'worker/type');
  assert.ok(program && received.bytes === program, 'worker/bytes');
  equal(received.value, 20, 'worker/value');
}

export function provenance(observation) {
  origin(observation);
  exact(observation.game, { source: 'stable', before: '2.1.24', after: '2.1.24',
    observer: 'game', value: 20 }, 'game');
  exact(observation.phone, { device: 'physical', load: 300, value: 20 }, 'phone');
  exact(observation.drive, { source: 'service', permission: 'drive.file', reread: 20 }, 'Drive');
}

export function graph(observed) {
  exact(observed.edges, [
    ['Analyzer', 'Engine'], ['Analyzer', 'Catalog'], ['Application', 'Workers'],
  ], 'graph');
  coverage(observed.report);
  origin(observed.event);
}

// VF-06. Эталон строк и основания поступают отдельно от самих событий и истории.
// Разбор чужого раздела или перенос единственного успеха на пропущенный путь недопустим.
export function reconciliation(plan, events, baseline, section, evidence, mode) {
  const diff = outcomes(plan, events);
  exact(diff, { missing: [], extra: [], invalid: [] }, 'runs');
  return audit(section, baseline, evidence, mode);
}
