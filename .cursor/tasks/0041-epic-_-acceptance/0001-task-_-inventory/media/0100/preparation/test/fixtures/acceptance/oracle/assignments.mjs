// Только назначения. Никакой зависимости от реестра, вывода раннера или продукта.
// Текущий срез: объявления test из Git adaed28d, включая развёрнутые циклы
// runtime-evidence и test-select. Тела тестов, записывающие временные фикстуры,
// не вносят дополнительных назначений в основной процесс.
const range = (prefix, last) => Array.from({ length: last + 1 },
  (_, i) => prefix + '-' + String(i).padStart(2, '0'));

export const present = {
  'test/browser/smoke.test.mjs': [
    "headless Chromium исполняет ES-модуль и открывает статическую библиотеку",
  ],
  'test/contract/catalog/search.test.mjs': range('CS', 10),
  'test/contract/engine/arithmetic.test.mjs': range('KA', 9),
  'test/contract/engine/constant.test.mjs': range('KC', 8),
  'test/contract/engine/decider.test.mjs': range('DC', 8),
  'test/contract/engine/random-time.test.mjs': range('KT', 8),
  'test/contract/engine/selector.test.mjs': range('KS', 10),
  'test/contract/engine/simulation.test.mjs': range('ET', 12),
  'test/contract/workers/protocol.test.mjs': range('WP', 12),
  'test/integration/runner-acceptance.test.mjs': [
    "RUN-05.01 — сверить реестр 0001 с --list и журналами наборов",
    "RUN-05.02 — c8, структура UI и снимок media без вложенного test:full",
    "RUN-F4 — полный набор без фикстур",
    "RUN-F7 — отсутствующий и пустой E2E",
    "RUN-F8 — первый E2E попадает в полный запуск",
    "RUN-F9 — ошибка обхода не скрывается",
  ],
  'test/integration/runner-browser.test.mjs': [
    "RUN-04.01 — fast и ключ storage, затем чистый контекст на динамическом порту",
    "RUN-04.02 — прерывание после запуска браузера, следующий сценарий чист",
  ],
  'test/integration/runner-cli.test.mjs': [
    "RUN-02.03 — неизвестный уровень, опечатка флага, отсутствующий --file, пустое пересечение",
    "RUN-03.01 — диспетчер: PASS+FAIL ненулевой, затем только PASS нулевой",
    "RUN-03.02 — shell и JS: --list совпадает с предвыборкой и профилями",
    "RUN-F1 — смешанная выборка не теряет файл",
    "RUN-F2 — файл и фактическое имя",
  ],
  'test/integration/workers/lifecycle.test.mjs': range('WL', 11),
  'test/module/catalog/channels.test.mjs': range('CC', 8),
  'test/module/catalog/profile.test.mjs': range('CP', 10),
  'test/module/engine/circuit.test.mjs': range('EC', 12),
  'test/module/engine/networks.test.mjs': range('EN', 9),
  'test/unit/architecture.test.mjs': [
    "продуктовый архитектурный граф отсутствует — NOT_APPLICABLE",
    "ARC-01.02 — Widget→Workspace, транзитивный реэкспорт, запрещённый и разрешённый import()",
    "TC-07 — продуктовый граф без политики V2 даёт FAIL",
    "TC-08 — снятый режим pilot даёт отказ без чтения удалённых страниц",
    "TC-09 — overlayFiles обнаруживает запрещённую зависимость в корректном образце",
    "ARC-01.03 — цикл импортов на изолированном образце",
    "CA-01",
    "CA-02",
    "CA-03",
    "CA-04",
    "WA-01",
  ],
  'test/unit/coverage-sample.test.mjs': [
    "образец покрытия исполняется",
  ],
  'test/unit/editor/editor-line-viewport.test.mjs': [
    "visibleLogicalLines ограничивает диапазон буфером",
    "lineIndexAtScroll и высоты переноса согласованы",
    "unionMeasureSpan расширяет правку видимым окном",
    "буфер по умолчанию предсказуем",
  ],
  'test/unit/editor/visible-viewport.test.mjs': [
    "без visualViewport остаётся размер окна",
    "совпадение с окном не двигает оболочку",
    "клавиатура задаёт высоту и сдвиг видимой области",
    "меню остаётся над клавиатурой и переворачивается у нижнего края",
    "окно логических строк редактора учитывает прокрутку textarea",
    "узкий список скорости не растягивается до ширины подсказок",
  ],
  'test/unit/runner-execution.test.mjs': [
    "TC-01 — несколько успешных тест-кейсов дают PASS и точное число",
    "TC-02 — один пустой файл как весь набор даёт FAIL и 0 кейсов",
    "TC-03 — несколько пустых файлов дают FAIL независимо от числа файлов",
    "TC-04 — все тесты skipped дают FAIL",
    "TC-05 — все тесты todo дают FAIL",
    "TC-06 — смесь skip и todo без выполненных тестов даёт FAIL",
    "TC-07 — один успешный тест среди skip/todo проходит проверку нулевого прогона",
    "TC-08 — один упавший тест даёт FAIL и сохраняет причину",
    "TC-09 — ошибка загрузки файла сохраняет исходную причину",
    "TC-10 — suite не удваивает вложенный тест-кейс",
    "TC-11 — выбор несуществующего теста по имени даёт FAIL",
    "TC-12 — выбор существующего теста по имени выполняет только его",
    "TC-13 — явно запрошенный skipped тест не считается выполненным",
    "TC-15 — отсутствующие продуктовые уровни дают NOT_APPLICABLE при выполненных unit-тестах",
  ],
  'test/unit/runner-selection.test.mjs': [
    "RUN-01.01 — Unit U, Module M, контракт C, smoke S и профиль P; уровни Unit, затем Unit+Module",
    "RUN-01.02 — вторая область, пересечение уровня и области, --file без дублей, --list без запуска",
    "RUN-01.03 — полный набор пяти записей; дубликат регистрации и незарегистрированный тест",
    "RUN-02.01 — --changed производителя и пересекающейся зависимости",
    "RUN-02.02 — --changed absent.js --list: причина полного выбора без запуска",
    "RUN-F3 — карта известного изменения ui/scripts/catalog.js",
  ],
  'test/unit/server.test.mjs': [
    "по умолчанию слушает localhost и отдаёт smoke-модуль",
    "не отдаёт файлы вне корня и неизвестные пути",
    "префикс GitHub Pages отдаёт те же файлы и не принимает POST",
    "явный host 0.0.0.0 нужен только для проброса порта",
  ],
  'test/unit/signal-catalog/chooser-review.test.mjs': [
    "сверка: удаление публичного пути сохраняет сырую запись, добавление не выдумывает группу",
    "сверка не теряет вложенные пути рецептов бочек",
    "сверка отвергает чужую версию, неполные вкладки, дубли и неизвестные ключи",
    "CLI принимает явную сверку и отвергает повтор/пропущенное значение",
    "пользовательский экспорт: 693 игровых ключа, 185 удалений, 5 добавлений, десять групп",
  ],
  'test/unit/signal-catalog/contract.test.mjs': [
    "CAT-02 CAT-05 CAT-08 обычный предмет, подпись и подтип",
    "CAT-03 CAT-06 коллизия не сливает типы и не добавляет суффикс",
    "CAT-04 служебное имя остаётся строкой без пути",
    "CAT-03 CAT-04 перенос размера не затирает существующий путь",
    "CAT-09 мета, качество и параметр не становятся обычным каналом",
    "CAT-10 отсутствующая группа учитывается и не становится Unsorted",
    "CAT-11 порядок входа и пустой order не меняют путь",
    "CAT-12 CAT-13 сложная подпись не становится выдуманным переводом",
    "CAT-14 качество сигнала не размножает строки",
    "CAT-15 отсутствующее hide_from_signal_gui не становится false",
    "CAT-16 CAT-17 скрытая запись и отсутствующая иконка остаются в учёте",
    "совпадение иконки рецепта смотрит только item, fluid и virtual",
    "скрытый предмет не скрывает recipe-сигнал с той же иконкой",
    "рецепт наследует subgroup/order главного продукта, сохраняя явные настройки",
    "разные разделы одного имени не конфликтуют, мета не требует подгруппы",
    "покрытие, diff профилей и версий объясняют потери",
    "CAT-25 CAT-26 вложенные бочки не дублируют плоский рецепт",
    "CAT-27 CAT-28 предмет улья и пары астероида",
    "CAT-20 индекс читает путь любой глубины",
    "ключ иконки сохраняет порядок слоёв и не зависит от порядка полей",
  ],
  'test/unit/signal-catalog/errors.test.mjs': [
    "CAT-23 схема записи и групп отвергает повреждённый вход",
    "служебные сигналы сверяются с отдельным списком",
    "пустой корректный профиль даёт ноль строк",
    "загрузчик отвергает пропуски, порчу и чужой тип",
    "CAT-23 публикация не затирает прежний результат при ошибке",
    "пустое ревью и неполный manifest не подставляют факты",
  ],
  'test/unit/signal-catalog/format.test.mjs': [
    "канонический JSON не зависит от порядка ключей и локали сравнения",
    "CAT-02 CAT-04 имя из prototype.name без перевода и без сокращения",
    "CAT-04 ведущий цифровой блок переносится целиком, остальные цифры сохраняются",
  ],
  'test/unit/signal-catalog/runtime-evidence.test.mjs': [
    "runtime-свидетельство: версия, архив, файлы и исходники probe зафиксированы",
    "runtime 2.1.24: четыре asteroid-chunk скрыты из меню и имеют предметный alias",
    "runtime: выбор сущности на карте не равен выбору сигнала в chooser",
    "runtime 2.1.24 base: исходное множество и официальный профиль совпадают",
    "runtime 2.1.24 base: видимость обычных рецептов, включая rocket-part",
    "runtime 2.1.24 space-age: исходное множество и официальный профиль совпадают",
    "runtime 2.1.24 space-age: видимость обычных рецептов, включая rocket-part",
  ],
  'test/unit/signal-catalog/snapshot.test.mjs': [
    "CAT-01 CAT-24 каждый исходный ID учтён один раз",
    "CAT-02 CAT-06 CAT-09 контрольные имена и разные типы wooden-chest",
    "CAT-03 CAT-07 CAT-20 CAT-21 пути однозначны, профили не склеены",
    "CAT-12 CAT-13 CAT-14 CAT-16 CAT-17 подписи, качество и иконки не подменены",
    "CAT-25 CAT-26 CAT-27 CAT-28 бочки, улей, астероиды и биолаборатория",
    "CAT-18 CAT-19 CAT-22 происхождение, перестановка входов и baseline",
    "готовые файлы и CLI совпадают с этой сборкой",
  ],
  'test/unit/smoke.test.mjs': [
    "smoke-модуль возвращает маркер",
    "статические страницы не требуют Node, Playwright и прикладного сервера",
  ],
  'test/unit/test-plan.test.mjs': [
    "test:plan исполняет каждое назначенное тело один раз, сохраняет три списка ключей",
    "test:plan сравнивает каждое поле с декларацией до вызова тел",
    "test:plan отклоняет пустой план, повторное назначение и дубли деклараций",
    "test:plan не позволяет пропустить падающее тело через окружение, продолжает после FAIL",
    "test:plan не засчитывает пропуск, TODO, отсутствие события и поддельный TAP",
    "test:plan останавливает начатое тело и не запускает следующее при общем лимите",
    "test:plan сохраняет чужие отчёты и отвергает совпадающие пути и ссылки",
    "test:plan принимает объявленный вариант, отдельно подтверждает исход исполненного тела",
    "test:plan отклоняет незаявленный дубль фактического события и подмену файла",
    "test:plan не выходит за корень через путь и символическую ссылку",
    "test:plan различает дедлайн кейса и лимит плана",
    "test:plan через CLI сохраняет входной план, отклоняет лишние опции и перезапись",
    "f-logic при отказе Docker оставляет чужие файлы и контейнеры нетронутыми",
    "test:plan повторно сверяет вариант по завершившемуся файлу",
    "test:plan при занятом имени контейнера завершается без очистки и повторов",
  ],
  'test/unit/test-select.test.mjs': [
    "test:select --list объединяет файлы без дублей и не исполняет их",
    "test:select исполняет только точные имена и применяет preload только к browser",
    "test с путём ограничивает запуск файлом и возвращает ошибку упавшего теста",
    "повтор одного пути запускает файл один раз",
    "пустая выборка, опечатка или отсутствующий файл отменяют весь запуск",
    "отсутствующее имя даёт ошибку даже при наличии других совпадений",
    "пустой тестовый файл не засчитывается как успешная проверка",
    "test — успешный файл не скрывает empty без выполненных кейсов",
    "test — успешный файл не скрывает skipped без выполненных кейсов",
    "test — точное имя проверяется по всем профилям вместе",
    "test:select — успешный файл не скрывает empty без выполненных кейсов",
    "test:select — успешный файл не скрывает skipped без выполненных кейсов",
    "test:select — точное имя проверяется по всем профилям вместе",
  ],
};

// Перечень 0040/0008 с объединением 0037/0010 и 0038/0011.
// Для отсутствующих файлов состав cases взят из постановок TESTS, включая 00.
export const missing = {
  'test/integration/workers/cancellation.test.mjs': range('WC', 9), // 0031/0003
  'test/integration/workers/simulation.test.mjs': range('WS', 11), // 0031/0004
  'test/integration/workers/event-port.test.mjs': range('WE', 10), // 0031/0005
  'test/module/engine/event-program.test.mjs': range('EP', 10), // 0032/0001
  'test/integration/engine/event-runtime.test.mjs': range('EW', 14), // 0032/0002
  'test/integration/engine/event-turns.test.mjs': range('EV', 14), // 0032/0003
  'test/integration/engine/event-faults.test.mjs': range('EF', 14), // 0032/0004
  'test/contract/engine/history.test.mjs': range('HB', 8), // 0033/0001
  'test/contract/engine/checkpoint.test.mjs': range('HC', 8), // 0033/0002
  'test/contract/engine/baseline.test.mjs': range('HR', 6), // 0033/0003
  'test/contract/engine/scheduler.test.mjs': range('HS', 8), // 0033/0004
  'test/module/project/document.test.mjs': range('PD', 13), // 0034/0001
  'test/module/project/text.test.mjs': range('PT', 12), // 0034/0002
  'test/contract/project/tree.test.mjs': range('PR', 14), // 0034/0003
  'test/integration/project/worker.test.mjs': range('PW', 13), // 0034/0004
  'test/contract/analyzer/configuration.test.mjs': range('AC', 12), // 0035/0001
  'test/contract/analyzer/topology.test.mjs': range('AN', 12), // 0035/0002
  'test/contract/analyzer/program.test.mjs': range('AP', 14), // 0035/0003
  'test/module/analyzer/assistance.test.mjs': range('AH', 14), // 0035/0004
  'test/integration/analyzer/workers.test.mjs': range('AW', 14), // 0035/0005
  'test/integration/analyzer/execution.test.mjs': range('AX', 16), // 0035/0006
  'test/integration/analyzer/stations.test.mjs': range('AR', 7), // 0035/0007
  'test/module/editor/history.test.mjs': range('EH', 12), // 0036/0001
  'test/ui-component/editor/window.test.mjs': range('EI', 13), // 0036/0002
  'test/integration/editor/sync.test.mjs': range('ED', 14), // 0036/0003
  'test/ui-component/editor/assistance.test.mjs': range('EM', 14), // 0036/0004
  'test/integration/editor/browser.test.mjs': range('EB', 11), // 0036/0005
  'test/performance/editor/series.test.mjs': range('EO', 10), // 0036/0006
  'test/integration/application/workspace.test.mjs': range('SW', 9), // 0037/0001
  'test/integration/application/documents.test.mjs': range('SD', 10), // 0037/0002
  'test/integration/application/analysis.test.mjs': range('SA', 10), // 0037/0003
  'test/integration/application/simulation.test.mjs': range('SS', 10), // 0037/0004
  'test/integration/application/playback.test.mjs': range('SY', 11), // 0037/0005
  'test/integration/application/networks.test.mjs': range('SN', 14), // 0037/0006
  'test/integration/application/local.test.mjs': range('SL', 12), // 0037/0008
  'test/integration/application/cloud.test.mjs': range('SC', 13), // 0037/0009
  'test/ui-component/ui/shell.test.mjs': range('UH', 9), // 0038/0001
  'test/viewmodel/ui/window.test.mjs': range('UV', 13), // 0038/0002
  'test/ui-component/ui/networks.test.mjs': range('UN', 11), // 0038/0003
  'test/ui-component/ui/workbench.test.mjs': range('UW', 11), // 0038/0004
  'test/e2e/ui/pages.test.mjs': range('UP', 12), // 0038/0005
  'test/e2e/ui/routes.test.mjs': range('UR', 12), // 0038/0006
  'test/e2e/ui/layout.test.mjs': range('UL', 10), // 0038/0007
  'test/performance/ui/performance.test.mjs': range('UT', 7), // 0038/0008
  'test/e2e/ui/local.test.mjs': range('UF', 13), // 0038/0009
  'test/e2e/ui/drive.test.mjs': range('UC', 10), // 0038/0010
  'test/contract/storage/codec.test.mjs': range('LC', 12), // 0039/0001
  'test/integration/storage/transactions.test.mjs': range('LT', 13), // 0039/0002
  'test/integration/storage/local.test.mjs': range('LS', 11), // 0039/0003
  'test/integration/storage/conflict.test.mjs': range('LR', 10), // 0039/0004
  'test/e2e/storage/files.test.mjs': range('LF', 10), // 0039/0006
  'test/e2e/storage/tabs.test.mjs': range('LB', 10), // 0039/0007
  'test/integration/drive/access.test.mjs': range('DA', 14), // 0040/0001
  'test/integration/drive/open.test.mjs': range('DO', 11), // 0040/0002
  'test/contract/drive/upload.test.mjs': range('DU', 13), // 0040/0003
  'test/integration/drive/cloud.test.mjs': range('DB', 13), // 0040/0004
  'test/e2e/drive/pages.test.mjs': range('DP', 12), // 0040/0006
};

const architecture = 'test/unit/architecture.test.mjs';
export const missingArchitecture = [
  'WA-02', 'WA-03', 'EA-01', 'EA-02', 'PA-01', 'PA-02',
  'AA-01', 'AA-02', 'AA-03', 'EG-01', 'EG-02', 'EG-03',
  'GX-01', 'UG-01', 'UG-02', 'UG-03', 'LG-01', 'LG-02', 'DG-01', 'DG-02',
];
export const assigned = { ...present, ...missing, [architecture]: [...present[architecture], ...missingArchitecture] };

// Самостоятельные вызовы. HR-01…06 читаются в составе api, не добавляются повторно.
export const selections = [
  { task: '0002', check: 'api', seconds: 1800, files: [
    'test/integration/workers/simulation.test.mjs',
    'test/module/catalog/profile.test.mjs',
    'test/module/catalog/channels.test.mjs',
    'test/contract/catalog/search.test.mjs',
    'test/module/engine/circuit.test.mjs',
    'test/module/engine/networks.test.mjs',
    'test/contract/engine/simulation.test.mjs',
    'test/contract/engine/constant.test.mjs',
    'test/contract/engine/arithmetic.test.mjs',
    'test/contract/engine/decider.test.mjs',
    'test/contract/engine/selector.test.mjs',
    'test/contract/engine/random-time.test.mjs',
    'test/module/engine/event-program.test.mjs',
    'test/integration/workers/event-port.test.mjs',
    'test/integration/engine/event-runtime.test.mjs',
    'test/integration/engine/event-turns.test.mjs',
    'test/integration/engine/event-faults.test.mjs',
    'test/contract/engine/history.test.mjs',
    'test/contract/engine/checkpoint.test.mjs',
    'test/contract/engine/baseline.test.mjs',
    'test/contract/engine/scheduler.test.mjs',
  ] },
  { task: '0004', check: 'channels', seconds: 1800, files: [
    'test/e2e/storage/tabs.test.mjs',
    'test/integration/application/playback.test.mjs',
    'test/integration/editor/sync.test.mjs',
    'test/integration/analyzer/workers.test.mjs',
    'test/contract/workers/protocol.test.mjs',
    'test/integration/workers/lifecycle.test.mjs',
    'test/integration/workers/cancellation.test.mjs',
  ] },
  { task: '0005', check: 'inputs', seconds: 1800, files: [
    'test/e2e/storage/files.test.mjs',
    'test/integration/analyzer/stations.test.mjs',
  ] },
  { task: '0006', check: 'timings', seconds: 1800, files: [
    'test/performance/ui/performance.test.mjs',
    'test/performance/editor/series.test.mjs',
  ] },
  { task: '0008', check: 'event', seconds: 1800, files: [
    'test/e2e/drive/pages.test.mjs',
    'test/contract/analyzer/program.test.mjs',
    'test/integration/analyzer/execution.test.mjs',
    'test/integration/workers/event-port.test.mjs',
    'test/integration/engine/event-runtime.test.mjs',
    'test/integration/engine/event-faults.test.mjs',
  ] },
  { task: '0010', check: 'graph', seconds: 180, files: [
    'test/unit/architecture.test.mjs',
  ] },
  { task: '0010', check: 'delivery', seconds: 600, files: [
    'test/e2e/ui/routes.test.mjs',
  ] },
  { task: '0011', check: 'full', seconds: 3600, files: Object.keys(assigned) },
].map(selection => {
  const { check, seconds, files } = selection;
  const action = check === 'full' ? 'test:full' : 'test:select ' + files.map(f => '--file ' + f).join(' ');
  const cases = files.flatMap(file => assigned[file].map(name => ({
    file, names: [name], repeat: 1,
    profile: file.startsWith('test/browser/') ? 'browser'
      : file.startsWith('test/performance/') ? 'performance-smoke' : 'default',
    source: present[file]?.includes(name) ? 'adaed28d' : 'missing',
  })));
  return { ...selection, command: './dev/f-logic --timeout ' + seconds + ' ' + action, cases };
});
