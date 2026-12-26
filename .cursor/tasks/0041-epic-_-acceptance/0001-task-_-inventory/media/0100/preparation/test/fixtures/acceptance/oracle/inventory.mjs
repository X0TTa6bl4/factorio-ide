import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

// Все входы — переданные наблюдения. Обход проекта и чтение журналов принадлежат 0200.
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export function equal(actual, expected, path) {
  assert.deepStrictEqual(actual, expected, path);
}

// Для небольшого закрытого набора полей. Локализуем первое расхождение.
export function exact(actual, expected, path) {
  if (!expected || typeof expected !== 'object') return equal(actual, expected, path);
  assert.ok(actual && typeof actual === 'object', path);
  equal(Array.isArray(actual), Array.isArray(expected), path);
  for (const key of Object.keys(expected)) {
    const next = path + '/' + key;
    assert.ok(Object.hasOwn(actual, key), next);
    exact(actual[key], expected[key], next);
  }
  for (const key of Object.keys(actual)) assert.ok(Object.hasOwn(expected, key), path + '/' + key);
  if (Array.isArray(expected)) equal(actual.length, expected.length, path + '/length');
}

const utf8 = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));

export function manifest(entries) {
  const files = new Map();
  for (const [path, bytes] of entries) {
    if (/^\.cursor\/tasks\/.*\/media\/.*\.log$/.test(path)) continue;
    assert.ok(!files.has(path), 'duplicate/' + path);
    files.set(path, hash(bytes));
  }
  assert.ok(files.size, 'empty tree');
  const pairs = [...files].sort(([a], [b]) => utf8(a, b));
  return { pairs, digest: hash(JSON.stringify(pairs)) };
}

export function changedPaths(before, after) {
  const a = new Map(before.pairs);
  const b = new Map(after.pairs);
  return [...new Set([...a.keys(), ...b.keys()])].filter(p => a.get(p) !== b.get(p)).sort(utf8);
}

// Путь имени — массив, поэтому suite/A и один тест с именем 'suite/A' различны.
export function outcomes(plan, events) {
  assert.ok(plan.length, 'empty plan');
  const key = item => JSON.stringify([item.file, item.names, item.parameter, item.profile, item.repeat]);
  const missing = [...plan];
  const extra = [];
  const started = new Map();
  const invalid = [];
  for (const { id, phase, row } of events) {
    if (phase === 'start') {
      assert.ok(!started.has(id), 'duplicate start/' + id);
      started.set(id, row);
      continue;
    }
    assert.ok(started.has(id), 'missing start/' + id);
    equal(started.get(id), row, 'unmatched end/' + id);
    started.delete(id);
    if (phase !== 'pass') {
      invalid.push({ row, phase });
      continue;
    }
    const at = missing.findIndex(item => key(item) === key(row));
    if (at < 0) extra.push(row);
    else missing.splice(at, 1);
  }
  for (const row of started.values()) invalid.push({ row, phase: 'unfinished' });
  return { missing, extra, invalid };
}

export function migration(record) {
  equal(record.saved.example, 'A=10 × 2', 'E02/example');
  equal(record.saved.revision, 'v2-a', 'E02/revision');
  equal(record.saved.observer, 'UI', 'E02/receiver');
  equal(record.saved.tick, 1, 'E02/tick');
  equal(record.saved.value, 20, 'E02/B');
  equal(record.excluded.property, 'before/after', 'E11/old phases');
  equal(record.excluded.basis, 'stage-2', 'E11/decision');
  equal(record.excluded.active, false, 'E11/returned');
}

// Сравнение с числом попаданий на учебном исходнике. Незагруженный файл
// остаётся в знаменателе, отсутствие телеметрии не означает ноль.
export function coverage(report) {
  const main = 'src/probe.js';
  const dormant = 'src/dormant.mjs';
  const bytes = Buffer.from('export function f(x) { return x ? 1 : 0 }\n');
  const catalog = new Map([[main, bytes], [dormant, Buffer.from('export const idle = 1\n')]]);
  for (const [file, source] of catalog) {
    assert.ok(Object.hasOwn(report.files, file), 'files/' + file);
    equal(hash(report.files[file]), hash(source), 'bytes/' + file);
  }
  equal(Object.keys(report.files).sort(), [...catalog.keys()].sort(), 'files');
  for (const [target, hits] of [['Node', 2], ['page', 3], ['Worker', 1]]) {
    const sample = report.targets[target];
    assert.ok(sample, target);
    equal(sample.process, target, target + '/process');
    equal(sample.unloaded, [dormant], target + '/unloaded');
    equal(sample.file, main, target + '/file');
    equal(hash(sample.source), hash(bytes), target + '/bytes');
    equal(sample.functionHits, hits, target + '/f');
    equal(sample.lineHits, hits, target + '/line-1');
    exact(sample.branches, { yes: hits, no: 0 }, target + '/branches');
  }
  equal(Object.keys(report.targets).sort(), ['Node', 'Worker', 'page'], 'targets');
}
