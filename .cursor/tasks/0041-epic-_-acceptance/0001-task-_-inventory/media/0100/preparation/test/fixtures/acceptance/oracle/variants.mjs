import assert from 'node:assert/strict';
import { selections } from './assignments.mjs';

// Только данные ожидаемых запусков 0041. Не запускает команды, не подключает run/.
// Один закрытый ключ соответствует одному именованному тесту. Повторы в серии
// и связанные действия выполняются внутри него с отдельными наблюдениями.
const routes = ['root', 'configure'];
const modes = ['atomic', 'cooperative'];
const screens = ['desktop', 'touch'];
const layouts = ['long', 'split'];
const documents = ['configuration', 'events'];
const endpoints = { root: '/', configure: '/pages/configure/' };
const profiles = { desktop: '1440×900', touch: '390×700 touch, перенос, CPU 4×' };
const runs = [];

function command(file, seconds, environment) {
  return 'docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp ' +
    '-e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json ' + environment +
    '-v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s ' +
    seconds + 's node --test ' + file;
}

function add(task, check, name, key, seconds, input, expected, parameters = {}) {
  const file = 'test/fixtures/acceptance/run/' + name + '.mjs';
  const { page, mode, screen } = parameters;
  const profile = page ? 'production ' + endpoints[page] + ' ' + mode + ' ' + profiles[screen ?? 'desktop'] : 'Node';
  runs.push({ task, check, name, key, file, seconds, input, expected, profile,
    attempts: 1, caseSeconds: 60, ...parameters,
    command: command(file, seconds, '-e ACCEPT_VARIANT=' + key + ' ') });
}

// 0002, в каждом разрешённом варианте оба профиля. Недопустимая внутренняя
// форма остаётся проверкой API. На странице фиксируется ближайший отказ.
const engine = {
  E01: ['EC WP WS', 'Два прогона, оба цвета и направления, отклонение дублей до смены Circuit'],
  E02: ['ET HR SY', 'A=10, B=A×2, C=B+5. (10,0,0) → (10,20,5) → (10,20,25), оба порядка'],
  E03: ['EN', 'Качества, оба цвета, int32 через обе границы, вклад при нуле'],
  E04: ['KC', 'signals и sections, 0,5×10=5, группы, пустые и выключенные'],
  E05: ['KA', '11 операций, маски, Each, сдвиги −1/0/31/32, состояние после ошибки'],
  E06: ['DC', '6 сравнений × 3 отношения, группы, обе ветви, копирование, недопустимые сочетания'],
  E07: ['KS KT SA', 'Все режимы Selector, удержание и границы качества, TIME без world заблокирован'],
  E08: ['HS HR', 'Один вызов на две причины, проверка удержания, веера, импульса и таймера'],
  E09: ['HB HC HR', 'Пределы 1/100/пользовательский, 101→1, Recall, новый экземпляр и неверный снимок'],
  E10: ['KT HC HR', 'Два значения после восстановления, смена seed после Reset'],
  E11: ['EP WE EW EV', 'main, super, public, почта, set+pulse дают 150/150/150/50, чужой вклад после clear'],
  E12: ['EF', 'Отказ последнего, граница commit, discard и lost без частичной публикации'],
};
const workflows = {
  K01: 'AB[1,2)→AC, D7→8, IME, Undo, дубли, неверная база и разрез UTF-16',
  K02: 'Дерево и область, перенос и копия, защита последнего раздела и непустой папки',
  K03: 'Item/Recipe, ru/en, запасная подпись, normal и отказ rare в base',
  K04: 'Каретка Arithmetic→Decider, Tab и касание, форматирование, reload и View',
  K05: 'Два глобальных добавления и снятия по одному дают 2/5→7→7→7→2/5',
  K06: 'A→B→A, C и новая сессия. beta, координата, предупреждение, вклад и переход',
  K07: 'Отправка при 4, приём при 5, getLast при 6, Back и повтор',
  K08: 'Отказ на 75 из 100. Back даёт 74 и 73, lost требует Reset',
  K09: '↔ на вход, вклад на выход, ±12→±14 при нуле, снятие строк и сохранение фокуса',
  K10: 'Full1→Delta2→игнор Full2→Full3, атомарность и один resync',
  K11: 'Файл, reload, оба текста и UUID, отказ записи, quota, UF-13',
  K12: 'Две вкладки 9→10 и конфликт, три выбора, третья запись 11 и повторная сверка',
  K13: 'Два локальных клиента Drive, гонка, 409, смена аккаунта, отмена, тело и число файлов',
};
const cancellation = {
  C01: 'До старта ноль обращений',
  C02: 'После блока остаток ограничен, B завершила N=65536 с N+1',
  C03: 'До смены кеша сохраняется прежняя база, следующий ответ как на чистом входе',
  C04: 'После отправки нет применения старого ответа, Pause до снятия задержки',
  C05: '100 замен, предел 1+1 на полосу, выполнены A и последняя с N+2',
  C06: 'Весь текст, подтверждённые префиксы, D, каретка, помощь и ровно одно применение каждой правки',
  C07: 'Смена цели без сдвига D, Undo и новый ввод до окна сохраняют фокус и текст',
  C08: 'Те же UUID и r, новая сессия и epoch, старые порты закрыты',
  C09: 'Отмена не теряет транзакцию и подтверждённый commit',
  C10: 'Пропуск, повтор ack, base-mismatch и gap, единственная сверка зеркала',
  C11: 'Потеря EditorWorker и AnalysisWorker, одно восстановление, затем видимый отказ',
  C12: 'Потеря ProjectWorker, сохранён ввод и видна последняя доказанная база',
  C13: 'Таймаут EventWorker и потеря SimulationWorker, lost до Reset без автоповтора',
  C14: 'Отсутствие общей памяти или Web Worker',
  C15: 'Закрытие освобождает ресурсы, повторное открытие эквивалентно чистому',
};

for (const page of routes) {
  for (const mode of modes) {
    const suffix = page + '.' + mode;
    const context = { page, mode };
    for (const [id, [group, expected]] of Object.entries(engine)) {
      add('0002', 'pages', 'engine', id + '.' + suffix, 600, id + ' base + space-age', expected,
        { ...context, groups: group.split(' '), playback: id === 'E02' ? 'SY-01…04, X и S, 1/2/3/2/3/4/5/6/7/8' : null });
    }
    for (const [id, expected] of Object.entries(workflows)) {
      const check = id === 'K13' ? 'cloud' : Number(id.slice(1)) >= 11 ? 'local' : 'workflows';
      add('0003', check, 'routes', id + '.' + suffix, 600, id, expected, {
        ...context, prefixes: ['/', '/factorio-ide/'], slots: ['new', 'own', 'other'],
        controls: { K04: '299/300', K06: '999/1000 и позиция', K09: 'вклад',
          K11: '399/400', K12: 'подтверждение вкладки', K13: 'тело облачной копии' }[id] ?? null,
      });
    }
    for (const [id, expected] of Object.entries(cancellation)) {
      if (id === 'C14') continue;
      const check = Number(id.slice(1)) <= 10 ? 'cancellation' : 'recovery';
      if (id === 'C06') {
        for (const [size, count] of [['L100', 1000], ['L300', 10000]]) {
          for (const kind of documents) {
            const key = [id, page, mode, count, kind].join('.');
            add('0004', check, 'cancellation', key, 600, [size, kind, count], expected,
              { ...context, caseSeconds: 300 });
          }
        }
      } else add('0004', check, 'cancellation', id + '.' + suffix, 600, id, expected,
        { ...context, caseSeconds: 300 });
    }
    for (const [input, expected] of [
      ['R41-original', 'C/T 0/0, 1/0, 0/1 до t17, почта пуста'],
      ['R41-messages', 'Отправка 8 → доставка 9 → счётчик 10, C/T как у original'],
      ['R146', 'Шесть разделов, 146 устройств, до H, по 4×2000 в обе стороны, 44000 руды и 32000 пластин'],
      ['trains', 'Два файла, t8/9/15/16 груз 67/100/50/0, второй поезд топливо 40 на t8'],
    ]) {
      add('0005', input === 'trains' ? 'reopen' : 'inputs+journey+reopen', 'stations',
        input + '.' + suffix, 1800, input, expected, { ...context, caseSeconds: input === 'R146' ? 180 : 60 });
    }
    for (const input of ['file', 'local', 'drive']) {
      add('0008', 'event+budget+origins', 'isolation', input + '.' + suffix, 600, input,
        'Нет запуска до команды, один изолированный порт, проверенные байты, 99999/100000/100001, discard или lost',
        { ...context, provider: input === 'drive' ? 'local fixture' : 'local' });
    }
    for (const target of ['page', 'worker']) {
      add('0010', 'coverage', 'coverage', target + '.' + suffix, 1800, target,
        'Первый код, байты и координаты функций, строк и ветвей. События до освобождения',
        { ...context, roles: target === 'worker'
          ? ['ProjectWorker', 'EditorWorker', 'AnalysisWorker', 'SimulationWorker', 'EventWorker'] : ['page'] });
    }
  }
  for (const mode of ['no-shared', 'no-worker']) {
    add('0004', 'recovery', 'cancellation', 'C14.' + page + '.' + mode, 600, 'C14',
      mode === 'no-shared' ? 'cooperative' : 'unsupported-browser без переноса расчётов на main',
      { page, mode, caseSeconds: 300 });
  }
  for (const mode of [...modes, 'default']) {
    add('0010', 'graph', 'graph', 'runtime.' + page + '.' + mode, 600, 'HTML и Worker',
      'URL, инициатор, байты, сообщения, один владелец и настройки реальной выдачи', { page, mode });
  }
}
add('0010', 'graph', 'graph', 'static', 600, 'Все входы и незагруженные .js/.mjs',
  'Статические, повторные и динамические импорты. Обнаружены внутренний импорт, цикл и второй путь');
for (const [module, groups] of Object.entries({
  engine: 'EC EN ET KC KA DC KS KT EP HB HC HR HS', catalog: 'CP CC CS', workers: 'WP',
  project: 'PD PT PR', analyzer: 'AC AN AP AH', editor: 'EH', ui: 'UV',
})) {
  add('0010', 'coverage', 'coverage', 'node.' + module, 1800, module,
    'Node/V8, исходники и незагруженные файлы, функции, строки, ветви и конкретные вызовы',
    { groups: groups.split(' ') });
}
add('0011', 'decisions', 'decisions', 'admission', 180, 'Текущий раздел вопросов, история и основания',
  'Открытый или неподтверждённый пункт блокирует допуск', { attempts: 2, phases: ['0011', 'architecture'] });

const loads = [
  ['L30', 'long'], ['L30', 'split'], ['L100', 'long'], ['L100', 'split'],
  ['L300', 'long'], ['L300', 'split'], ['R41', 'original'], ['R146', 'original'],
];
const actions = {
  P01: { cold: 'Новый контекст', warm: 'Повторное открытие' },
  P02: Object.fromEntries(documents.flatMap(language =>
    ['start', 'middle', 'end'].map(position => [language + '-' + position,
      'Символ, точная граница UTF-16 и отдельно ближайший непустой ответ']))),
  P03: { incomplete: 'Паузы 300/400/1000 мс', complete: 'Законченный ввод с ранней диагностикой' },
  P04: { step: 'Прогретый шаг', 'step-constant': 'Шаг без событий с K=1' },
  P05: { analysis: 'Занятый анализ', formatting: 'Занятое форматирование' },
  P06: { A: '+12/−12 → +14/−14', B: '+12/−12 → +14/−12' },
  P07: { cycles: '120 шагов, 100 Back, повтор до 120, Reset, другой проект, закрытие' },
  P08: { filter: 'Фильтр', expand: 'Раскрытие', scroll: 'Прокрутка', navigate: 'Переход по вкладу' },
};
const targets = {
  P01: 'Текст, затем панель без старта конструктора',
  P02: 'Текст, каретка, обработчик, первый rAF, подсветка и подсказка в правильной позиции',
  P03: 'Раздельные этапы, независимое чтение IndexedDB, актуальная диагностика и панель',
  P04: 'Показанный тик и значение, равный итог из одинакового начального снимка',
  P05: 'А прервана, готовность, фактический старт следующего запроса и ответ',
  P06: 'Одна сеть, один канал, 2/1 строки и итог 0/2. Адрес, фокус, ноль посторонних чтений',
  P07: 'Нет старых ресурсов, ограничена история, все 20 циклов и тренд памяти по процессам',
  P08: 'Документ, диапазон и фокус соответствуют видимой цели',
};
const short = { calibration: 1, warmup: 5, series: 3, observations: 20, order: 'AB/BA' };
function performance(type, id, load, layout, page, mode, screen, action, input) {
  const key = [type, id, load, layout, page, mode, screen, action].join('.');
  const lifetime = id === 'P07';
  const real = load.startsWith('R');
  const check = lifetime ? 'lifetime' : type === 'work' ? 'structure' : 'timings';
  const series = lifetime ? { cycles: 20, continuous: true }
    : type === 'work' ? { calibration: 1, observed: 1, clean: 1 }
      : action === 'cold' ? { calibration: 1, contexts: 10 } : short;
  add('0006', check, 'performance', key, lifetime && real ? 2400 : 1800, input, targets[id],
    { page, mode, screen, type, id, load, layout, action, series, caseSeconds: lifetime && real ? 90 : 60 });
}

for (const page of routes) for (const mode of modes) for (const screen of screens) {
  for (const [id, choices] of Object.entries(actions)) {
    const inputs = id === 'P06' ? [['networks', 'special']] : loads;
    for (const [load, layout] of inputs) for (const [action, input] of Object.entries(choices)) {
      if (action === 'step-constant' && load.startsWith('R')) continue;
      for (const type of id === 'P07' ? ['work'] : ['work', 'time']) {
        performance(type, id, load, layout, page, mode, screen, action, input);
      }
    }
  }
  for (const load of ['L1000', 'L5000']) for (const layout of layouts) {
    for (const scheme of ['mixed', 'sparse', 'fan', 'cycle', 'constant']) {
      const key = [load, layout, scheme, page, mode, screen].join('.');
      const scale = load === 'L1000';
      const context = { page, mode, screen, load, layout, scheme, caseSeconds: scale ? 120 : 300 };
      add('0007', scale ? 'loads+scale' : 'loads+stress', 'stress', key, 1800, [load, layout, scheme],
        scale ? 'Функциональный проход и парное L300 на той же схеме' :
          'Две правки, отмена, 100 шагов, пауза, Back, повтор, Reset и закрытие',
        { ...context, attempts: 3, observations: ['work', 'time'] });
      if (scheme === 'mixed' && layout === 'long' && page === 'root' && screen === 'desktop') {
        for (const fault of ['stall', 'lost', 'link']) {
          add('0007', 'failure', 'stress', key + '.' + fault, 1800, fault,
            'Точка отказа достигнута, последняя доказанная база цела, повторное открытие доступно', context);
        }
      }
    }
  }
}

// 100 одиночных и step(100) — одна пара на снимке на вход. Один прямой API,
// без размножения по адресам и экранам. Для него в ключе указан один хост.
for (const [load, layout] of loads) for (const type of ['work', 'time']) {
  for (const action of load.startsWith('R') ? ['api'] : ['api', 'api-constant']) {
    performance(type, 'P04', load, layout, 'root', 'atomic', 'desktop', action,
      'Из одного снимка 100 одиночных и step(100), отдельно тики/с и затраты на шаг');
  }
}

// Независимые назначения отдельно от общего набора. Идентичность будущего
// наблюдения с уже назначенным опытом сверяется до 0200 по входу и условиям.
export const standalone = [];
for (const page of routes) for (const mode of modes) {
  const file = 'test/fixtures/storage/p03-pages.mjs';
  standalone.push({ task: '0006', check: 'timings', name: 'LZ-02', file, page, mode, screens, series: short,
    input: ['L30', 'L100', 'L300', 'R41', 'R146'], expected: targets.P03, seconds: 3600,
    command: command(file, 3600, '-e P03_ROUTE=' + page + ' -e P03_MODE=' + mode + ' ') });
}
const p06 = 'test/fixtures/ui/p06.mjs';
standalone.push({ task: '0006', check: 'timings', name: 'UZ-01', file: p06, routes, modes, screens,
  input: ['networks.special.A', 'networks.special.B'], expected: targets.P06, series: short,
  seconds: 3600, command: command(p06, 3600, '') });
standalone.push({ task: '0010', check: 'delivery', name: 'catalog', file: 'ui/tests/check.mjs',
  input: ['/ui/', '/factorio-ide/ui/'], expected: 'Два экземпляра, отключение и повторное подключение, без сессии приложения',
  seconds: 900, preparation: 'docker build -t f-logic-ui-check:1.56.1 -f ui/tests/Dockerfile ui/tests',
  command: 'docker run --rm --ipc=host -v "$PWD:/workspace:ro" -v "$UI_CHECK_DIR:/artifacts" ' +
    'f-logic-ui-check:1.56.1 timeout --verbose --kill-after=10s 900s node ui/tests/check.mjs' });

export const variants = runs;

export function select(name, key) {
  const rows = variants.filter(row => row.name === name && row.key === key);
  assert.equal(rows.length, 1, 'ACCEPT_VARIANT/' + name + '/' + String(key));
  return rows[0];
}

// Для расширенных ключей и выборок можно выгрузить план по одной строке JSON
// на команду. Никакой команды при этом не исполняется.
export const schedule = [...selections, ...standalone, ...variants];

// Ручные условия не получают команды или ключ внешней записи.
// Длительность реального обращения должен разрешить владелец до начала опыта.
export const manual = [];
function condition(task, check, input, expected, policy) {
  manual.push({ task, check, input, expected, policy, status: 'BLOCKED' });
}
for (const [input, expected] of [
  ['environment', 'Принятая версия, область действий, тестовая среда, настройки и реальные заголовки'],
  ['identity', 'drive.file, вход, выбор и отмена папки, выбор JSON и доступ только для чтения'],
  ['effects', 'Один файл, два клиента, создание, чтение, обновление, гонка и неопределённый результат'],
  ['isolation', 'Отдельный origin, отсутствие выполнения при чтении, проверка до и после отзыва'],
]) condition('0008', 'external', input, expected, '0040/0007, выделенная среда и разрешённое действие с лимитом');

for (const profile of ['base', 'space-age']) {
  condition('0009', 'stable', profile, 'Дата и соответствие stable.alpha/expansion, версии игры, данных и приложения',
    'Официальная версия на день проверки');
  for (const input of ['дробный множитель', 'сумма и переполнение', 'MUL', 'DIV', 'MOD', 'POW', 'SHL', 'SHR',
    'Decider обе ветви и пустой вход', 'Selector равенство и индекс', 'удержание и RANDOM', 'сравнение рангов',
    'качества', 'характеристики предмета', 'TIME']) {
    condition('0009', 'game', [profile, input], 'Тот же тик, провода и соседнее значение. Неприменимость требует основания',
      'Реальный игровой ввод на подтверждённой stable');
  }
}
for (const page of routes) {
  for (const [load, layout] of loads.filter(([name]) => name.startsWith('L'))) {
    for (const id of ['P01', 'P02', 'P03', 'P04', 'P05', 'P07', 'P08']) {
      condition('0009', 'phone', [page, load, layout, id, Object.keys(actions[id])], targets[id],
        'Физический телефон, доступный режим и методика 0006 с тем же числом повторов');
    }
  }
  for (const variant of ['A', 'B']) condition('0009', 'phone', [page, 'networks.special', variant], targets.P06,
    'Физический телефон, специальный вход P06');
  condition('0009', 'phone', [page, 'IME'], 'Клавиатура, перенос, длинная строка, переход, Undo, фокус, reload и View',
    'Обе ориентации, версии и фактические ширины');
  condition('0009', 'phone', [page, 'K16'], 'Калибровка событий на границах лимита и доступность изоляции',
    'Физическое устройство');
}
condition('0009', 'evidence', 'Игра и телефон', 'Источник, дата, версия и отказы на заменах',
  'Первичные материалы stable, game и phone');
condition('0010', 'migration', 'V1 2dea0f6 → принятые V2', 'Свойство, получатель, отрицательный контроль и решение об исключении',
  'Ведомость 0300 и первичные журналы');
condition('0011', 'reconciliation', 'Условия 0001–0010', 'Сверка каждой версии, первичного журнала и его хеша один раз',
  'Принятая общая версия и полные исходы');
condition('0011', 'admission', 'full, reconciliation, decisions', 'Нет незакрытых обязательств и неоднозначных решений',
  'Явные ответы и подтверждение последствий');
