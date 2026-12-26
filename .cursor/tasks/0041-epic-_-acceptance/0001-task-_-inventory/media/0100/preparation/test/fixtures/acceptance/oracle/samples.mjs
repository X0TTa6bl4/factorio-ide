import { hash } from './inventory.mjs';

// Наблюдения для 0100, введённые вручную. Никаких запусков приложения.
export function edited() {
  const first = 'Constant Src(output:[r.alpha],signals:[{signal:Signal.A,constant:10}])\n' +
    'Arithmetic Calc(input:[r.alpha],output:[g.b],leftOperand:{signal:Signal.A,source:[r]},' +
    'operation:MUL,rightOperand:{constant:2},outputSignal:Signal.B)';
  const last = '// 😀\nconst extra = 5\nConstant Src(output:[g.beta],signals:[{signal:Signal.A,constant:10}])\n' +
    'Arithmetic Calc(input:[g.beta],output:[g.b],leftOperand:{signal:Signal.A,source:[g]},' +
    'operation:MUL,rightOperand:{constant:2},outputSignal:Signal.B)';
  return {
    input: [first, last], r: 2, accepted: last, slot: last, reopened: last, slotRevision: 2,
    session: 'first', reopenedSession: 'second',
    ui: { network: 'g.beta', color: 'green', hints: ['beta'], warnings: ['unused-const'],
      part: ['Src', 'g.beta', 10], step: ['Calc', 'g.b', 20], selection: ['s1', 'configuration', 43, 49] },
    work: {
      atomic: { before: 256, atCancel: 256, processed: 512, published: false, next: [65536, 65537] },
      cooperative: { before: 256, atCancel: 768, processed: 768, published: false, next: [65536, 65537] },
    },
  };
}

export function measured() {
  const calibrated = () => ({ source: 'L30-1', before: 5, after: 6, during: 0 });
  return {
    instance: 'L30-1',
    loads: {
      L30: { devices: 30, networks: 9, byType: [6, 9, 9, 3, 3] },
      L100: { devices: 100, networks: 30, byType: [20, 30, 30, 10, 10] },
      L300: { devices: 300, networks: 90, byType: [60, 90, 90, 30, 30] },
      L1000: { devices: 1000, networks: 300, byType: [200, 300, 300, 100, 100] },
      L5000: { devices: 5000, networks: 1500, byType: [1000, 1500, 1500, 500, 500] },
    },
    P06: { devices: 1002, networks: 1000, events: 2 },
    sensors: { get: calibrated(), keys: calibrated(), clone: calibrated(),
      traverse: calibrated(), redraw: calibrated() },
    transfers: [1, 1], bytes: 3,
    lifetime: { ports: 0, timers: 0, subscriptions: 0, eventWorkers: 0 },
    clock: 'monotonic-ms',
    intervals: Array.from({ length: 60 }, (_, i) => ({
      device: 'desktop', clock: 'monotonic-ms', start: 100 * i, end: 100 * i + 60 - i, visible: true,
    })),
  };
}

export function environment() {
  return {
    page: 'http://127.0.0.1:8000',
    worker: 'http://127.0.0.1:8001',
    program: 'const value = 20',
    received: { origin: 'http://127.0.0.1:8001', type: 'DedicatedWorker', bytes: 'const value = 20', value: 20 },
    game: { source: 'stable', before: '2.1.24', after: '2.1.24', observer: 'game', value: 20 },
    phone: { device: 'physical', load: 300, value: 20 },
    drive: { source: 'service', permission: 'drive.file', reread: 20 },
  };
}

export function traces() {
  const source = 'export function f(x) { return x ? 1 : 0 }\n';
  const visits = (process, count) => ({
    process, source, file: 'src/probe.js', unloaded: ['src/dormant.mjs'],
    functionHits: count, lineHits: count, branches: { yes: count, no: 0 },
  });
  return {
    edges: [['Analyzer', 'Engine'], ['Analyzer', 'Catalog'], ['Application', 'Workers']],
    report: {
      files: { 'src/probe.js': source, 'src/dormant.mjs': 'export const idle = 1\n' },
      targets: { Node: visits('Node', 2), page: visits('page', 3), Worker: visits('Worker', 1) },
    },
    event: environment(),
  };
}

// Только вымышленные вопросы. Не копировать сюда живые формулировки или ответы.
export const q1 = '- [x] Q81 · 01.01.2000 · Пример первого выбора';
export const q2 = '- [x] Q84 · 02.01.2000 · Пример второго выбора';
export const note = '02.01.2000. Уточнение по Q81 относится к первой паре.';
export const answer1 = '01.01.2000. Подтверждён Q81.';
export const answer2 = '03.01.2000. Подтверждён Q84.';

export function history(first, second, notes) {
  return ['## Критерии приёмки', '- [ ] C1. Техническая часть', '### Вопросы владельцу',
    first, second, ...notes, '## После запуска', '- [ ] Q99 · 04.01.2000 · Соседний раздел'].join('\n');
}

function proof(id, question, date, answer) {
  return { id, question: hash(question.replace('[x]', '[ ]')), date,
    ownerConfirmed: true, answer: hash(answer),
    check: { reference: 'control/' + id, passed: true, answer: hash(answer) } };
}

export function signatures() {
  return {
    Q81: proof('Q81', q1, '01.01.2000', answer1),
    Q84: proof('Q84', q2, '03.01.2000', answer2),
  };
}
