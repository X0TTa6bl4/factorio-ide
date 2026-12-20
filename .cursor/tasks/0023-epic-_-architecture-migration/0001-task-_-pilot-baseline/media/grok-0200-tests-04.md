PASS `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0200-tests-04.md`

# Grok: TESTS 04 — 0023/0001/0200

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0200-discovery-crosswalk.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 04 (после поручения пользователя «продолжай», вне лимита 3/3)
- **Вердикт:** PASS
- **Предыдущие сводки этого этапа:** [grok-0200-tests-01.md](./grok-0200-tests-01.md), [grok-0200-tests-02.md](./grok-0200-tests-02.md), [grok-0200-tests-03.md](./grok-0200-tests-03.md) (`CHANGES_REQUIRED`). Открыты после самостоятельной проверки текущей версии; судьба блокеров сверена ниже.
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`, `isolatedTreeSha256` `608b2d85d86a5f12b7dcfb973d78f0eddd8824d55bf6aef57b57ed760d4843b2`. Evidence `0200-tests-evidence.md` sha256 `f7a58a02…54dc`. Карта `contract-crosswalk-inventory.json` (`capturedAt` 2026-12-20T00:14:55.638Z, sha256 `03604d6e…e86e`), `contract-crosswalk.md` `005c5f3b…9dec`. Контроли: `verify-discovery-name-control.json` (`capturedAt` 2026-12-20T00:15:02.033Z, sha256 `0fce5967…56ed`), `verify-crosswalk-gap-control.json` (00:15:02.403Z, `5822455d…9ba0`), `verify-baseline-consumers-control.json` (00:15:02.831Z, `da47059c…686b`), `verify-inventory-crosswalk-control.json` (00:15:03.162Z, `65d002b2…989b`). Registry sha256 `5727ab12…a05a`, isolated registry `b3d46d6f…7783`, executable `7fdda1a0…c1109`, delta `b22dc9d9…730f`, `baseline-special-consumers.json` `96185e0b…83dd`, `discovery-repro-isolated.json` `f5668c5c…739d`, inventory `5c7c5d94…3bfa`. Скрипт consumers `26eb1e2d…42f9`, generate `e9c0e7d3…2ffe`.
- **Область diff:** артефакты TESTS шага 0200 rev.04 в host `media/`: пересобранные `contract-crosswalk-inventory.json` / `contract-crosswalk.md` с фактическими `legacy[].cases` и `retirementRoute`, обновлённый `verify-baseline-consumers-control.mjs` / `.json`, `0200-tests-evidence.md` rev.04. Переиспользованы registry 1143, isolated repro, executable, delta, карта 239 строк, inventory, `targeted-browser-list.txt`, журнал full. Продуктовые тесты не добавлялись. `test` / `test:full` в этом ревью не запускались. Контрольные скрипты, которые перезаписывают JSON, повторно не запускались. Сверка collector, журнала, registry, alignment, карты и потребителей выполнена read-only, в том числе в Docker `f-logic-dev:1.56.1`. Перед Docker: `docker ps --no-trunc` — тестового контейнера нет; работают только `app` и paused `rabbitmq`.

На TESTS шаг обязан сверить исходные доказательства и предъявить методику с положительным и отрицательным контролем по BASE-01.02, BASE-03.01 и BASE-03.02. Полный прогон не требуется. GREEN реализации в этот перечень не входит.

## Полная проверка текущей версии

### BASE-01.02 — статика ↔ исполнение ↔ repro; пропуск имени

| Поле | Содержание |
|---|---|
| Утверждение | Каждое расхождение объяснено на уровне файла и имени. Нет потерянных или дважды вызванных наборов. Два чтения discovery согласованы. Контроль с пропущенным именем выявлен. Учтены скобки, параметризация и skip. |
| Что ловит | Потерянный или повторно вызванный набор, необъяснённый pass, ложный GREEN при устаревшем repro, пропуск имени или одного из двух одноимённых кейсов. |
| Источник | `collect-discovery.mjs`, `discovery-alignment.mjs`, `discovery-registry.json`, `discovery-registry-isolated-snapshot.json`, `discovery-executable.json`, `discovery-delta.md`, `discovery-repro-isolated.json`, `verify-discovery-name-control.mjs` / `.json`, журнал `isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/test-full-isolated-final.log`. |
| Команда контроля | `docker run … f-logic-dev:1.56.1 node …/verify-discovery-name-control.mjs` |
| Факт JSON | `fullAligned: true`, `detectsOmitted: true`, `detectsDuplicateGap: true`, `reproMatch: true`, `reproHashAligned: true`, `passCount: 1160`, `registryTitleCount: 1143`, `staticRawCaseCount: 1146`, `falsePositiveRegexTestCount: 3`, `balanceFormula`: `1146 − 3 − 6 + 23 = 1160`, `unexplainedStaticOnlyCount: 0`, `assignmentComplete: true` (1160/1160), `multisetGapCount: 0`, `duplicateTitle.aligned: true`, `isolatedDiscoveryContentSha256` = `isolatedRegistryContentSha256` = `a0acdfe61347dd83ccdfcb3cbcdfc49cccb86a92d24f78ba35e9d276b2e5feb5`. |
| Независимая сверка | Stable hash без `capturedAt` у `discovery-registry.json` и `discovery-registry-isolated-snapshot.json` совпадает с `discovery-repro-isolated.json`: `a0acdfe6…feb5`. Оба registry сняты с `baselineRoot` копии, 156 файлов, 1143 объявления, skip 0, todo 0, 6 шаблонов `${…}`. Журнал full: `ℹ pass 1160`, fail 0, skipped 0, 1160 строк `✔`. Имена со скобками есть в registry и журнале: `parseConfiguration("/*") сообщает незакрытый комментарий`, `PAINT-04 Worker (настоящий): две правки без устаревшей диагностики`. Дубль «пробел перед переносимой скобкой…» назначен на `event-page.test.mjs` и `events-editor-ui.test.mjs`. Все 1160 pass имеют `file`. Targeted list: 35 путей, совпадает с 35 browser-файлами карты; targeted log `pass 161`. Повторный read-only пересчёт alignment в Docker: `staticGaps`/`baselineGaps` пусты, assignment 1160/1160, `detectsOmitted` и `detectsDuplicateGap` истинны. |
| Отрицательный контроль | Пропуск registry-имени `образец покрытия исполняется` растит executable-пробелы. Потеря одного из двух одноимённых pass ломает `duplicateTitle.aligned`. Несовпадение hash isolated registry с repro входит в `fullAligned`. |
| Итог ID на TESTS | Состав 1143↔1160, file+title, isolated repro текущего collector и контроли пропуска/дубля держатся. Регрессии относительно rev.03 нет. |

### BASE-03.01 — карта реестра ↔ кейсы

| Поле | Содержание |
|---|---|
| Утверждение | У каждой строки есть файл, имя, уровень, режим, свойство, владелец и судьба. Каждое исходное утверждение сопоставлено с исполняемым кейсом и задачей переноса. Сценарии вне пилота объяснены отдельно. |
| Что ловит | Потерянная строка карты, пустые поля, assigned без исполняемого pass, неверное сопоставление имени. |
| Источник | `pilot-test-inventory.md`, `contract-crosswalk-inventory.json`, `verify-inventory-crosswalk-control.mjs` / `.json`, registry, журнал full. |
| Команда контроля | `docker run … node …/verify-inventory-crosswalk-control.mjs` |
| Факт JSON | `rowCount: 239`, `assignedCount: 151`, `outsidePilotCount: 86`, `consumerCount: 2`, `incompleteRowCount: 0`, `assignedNotInTestFullCount: 0`, `fullComplete: true`, `detectsPrunedRow: true`, снятая строка `BG-01: лёгкий ввод без inspectSectionsWork и recalc`. |
| Независимая сверка | 237 именных строк inventory есть в карте; у всех именных строк заполнены `staticTitle` и `executableTitle`, нет расхождения `inventoryCase` / static / executable. 151 assigned имеют `inTestFullPass`. 86 outside с `owner`/`fate`/`file`/`property`. Заголовок JSON и `contract-crosswalk.md` пишут `assignedCount: 153` (assigned+consumer); контроль считает слои раздельно и совпадает с заданием (151 + 86 + 2). Спецстроки BG / UI check / preload / targeted runner в 239 не входят и относятся к BASE-03.02. TrainZero → 0010. |
| Отрицательный контроль | In-memory удаление одной assigned-строки с `inTestFullPass` ломает `rowComplete` из‑за `rows.length === 239`. |
| Итог ID на TESTS | Состав карты, поля и join assigned → registry/журнал держатся. Контроль полноты по-прежнему опирается на флаг карты — рекомендация, не блокер при независимой сверке. |

Хвост `legacy` той же карты к составу 239 строк не относится; его сверка с registry разобрана в BASE-03.02.

### BASE-03.02 — потребители стендов / preload / hooks / селекторов / счётчиков

| Поле | Содержание |
|---|---|
| Утверждение | Потребители селекторов, обоих стендов, preload, hooks и счётчиков проверены по коду и реестру. Нет неучтённых потребителей. Контрольное удаление строки из копии карты выявляет конкретный пробел. Для оставшихся legacy указан маршрут снятия. |
| Что ловит | Неучтённый стенд или helper, ложный GREEN при полной карте без consumer, legacy без маршрута или без имён кейсов, рассинхрон карты и registry. |
| Источник | `baseline-special-consumers.json`, `discovery-registry.json` (`performanceStands`, `legacyOutsidePilot`, `selectorMarkers`, `hooks`), `verify-crosswalk-gap-control.mjs` / `.json`, `verify-baseline-consumers-control.mjs` / `.json`, `contract-crosswalk-inventory.json` / `contract-crosswalk.md`, inventory §«Особые потребители», код копии. |
| Команда контроля | `docker run … node …/verify-crosswalk-gap-control.mjs`; `docker run … node …/verify-baseline-consumers-control.mjs` |
| Факт JSON | Gap: два `checks[]`, topology и paired-project, у обоих `detectsGap: true` и `fullHasConsumer: true`. Consumers: `specialSchemaOk: true`, `fullListed: true`, `registryLegacyOk: true`, `crosswalkLegacyOk: true`, `legacyAligned: true`, `rejectsStub: "discovery в registry"`, `pass: true`; JSON содержит `inspectSectionsWorkTimingStands` и `inspectSectionsWorkTestAssertions`. |
| Независимая сверка | Скан копии `test/**/*.mjs` по `inspectSectionsWorkCount`: 7 файлов, совпадает с `baseline-special-consumers.inspectSectionsWorkConsumers`, `inspectSectionsWorkUnlisted` пуст. Стенды `incremental-project-timing.mjs`, `inspect-sections-baseline.mjs`, `topology-debounce-timing.mjs` входят в `performanceStands` (7 файлов). `__topologyPlanner` в `*.test.mjs`: 5 файлов inventory, совпадает с `topologyPlannerConsumers`. `fastAnalysisInitScript`: 9 файлов, совпадает с registry. 32 файла с `selectorMarkers` входят в inventory. Preload `playwright-test-setup.mjs` + `fast-analysis-hooks.mjs`, targeted runner и `ui/tests/check.mjs` указаны. У шести legacy фактические имена: display-settings 9, mobile-keyboard 5, drive 5, editor-entry 5, event-page 26, каталог 1 (`каталог: структура, axe, модуль` — ярлык assert-скрипта `ui/tests/check.mjs`, не `node:test`). Списки registry / special-consumers / `crosswalk.legacy` / `files[]` совпадают; `retirementRoute` заполнен и согласован. `contract-crosswalk.md` §Legacy больше не содержит `discovery в registry`. |
| Отрицательный контроль | Удаление строки topology **или** paired-project из копии `rows` даёт `detectsGap`. Подстановка `cases: ["discovery в registry"]` ломает `legacyRowsOk`. Снятие `retirementRoute` только у карты ломает `legacyAligned`. |
| Итог ID на TESTS | Перечень потребителей, gap двух стендов, имена и маршруты legacy на карте, registry и special-consumers сходятся. Блокер 03.1 закрыт. |

## Согласованность TESTS

Противоположных ожиданий pass/fail у продуктовых кейсов нет. Конфликта перечня снятия между артефактами одного шага больше нет.

- Контроль имён требует выравнивания static/executable/file и isolated hash. Карта требует 151 assigned с `inTestFullPass`. Discovery сверяет 1160 pass снимка; карта — 237 inventory-кейсов.
- Рабочий Worker/debounce BASE-02 и preload `test:full` (no-worker, 0 мс) — разные режимы.
- Стенды topology/paired/inspect-sections не входят в 1160; `inTestFull: false` согласован с `performanceStands`.
- Совместимый дубль заголовка в `event-page` и `events-editor-ui` не конфликтует по ожиданию pass; file+title сверка его различает.
- Для одних и тех же шести legacy `discovery-registry.json`, `baseline-special-consumers.json`, `contract-crosswalk-inventory.json` → `legacy[]` и `contract-crosswalk.md` записывают одни и те же фактические имена и маршруты снятия.

## Сверка с grok-0200-tests-01

| Блокер 01 | Судьба на rev.04 |
|---|---|
| 1. BASE-01.02: 1146 включает ложные `test(`, обратная дельта не объяснена | **Закрыт.** Collector исключает `.test(`; registry 1143; три ложных имени записаны с файлом и строками; delta и evidence дают формулу `1146 − 3 − 6 + 23 = 1160`. |
| 2. BASE-01.02: сверка только по title; PAINT-01 matcher; repro не isolated | **Закрыт.** Есть `passAssignments` file+title+кратность, multiset, контроль дубля, matcher PAINT-01, контроль читает isolated repro и сверяет hash `a0acdfe6…feb5`. |
| 3. BASE-03.02: нет перечня потребителей и маршрута снятия legacy | **Закрыт.** Перечень стендов/hooks/planner/fast-analysis есть. У шести legacy фактические имена и `retirementRoute` есть в registry, special-consumers, карте и `contract-crosswalk.md`. Заглушка `discovery в registry` в текущих артефактах шага отсутствует. |

Рекомендации 01 про независимый join inventory-контроля не закрывались и сами по себе не блокируют.

## Сверка с grok-0200-tests-02

| Блокер 02 | Судьба на rev.04 |
|---|---|
| 1. BASE-01.02: isolated repro не соответствует текущему registry 1143 | **Закрыт.** Hash isolated repro `a0acdfe6…feb5` совпадает с независимым пересчётом текущего isolated registry; `reproHashAligned` входит в `fullAligned`. |
| 2. BASE-03.02: заглушка кейсов legacy и неучтённый потребитель счётчика | **Закрыт.** `inspect-sections-baseline.mjs` учтён. Имена шести legacy фактические во всех текущих артефактах шага, включая карту. |

## Сверка с grok-0200-tests-03

| Блокер 03 | Судьба на rev.04 |
|---|---|
| 1. BASE-03.02: карта legacy не синхронизирована; контроль перечня не ловит заглушку | **Закрыт.** Карта пересобрана: sha256 `03604d6e…e86e`, `capturedAt` 2026-12-20T00:14:55.638Z. У пяти browser-legacy в `legacy[].cases` те же имена, что в `files[]`; у шести есть `retirementRoute`. `contract-crosswalk.md` строки 26–32 показывают превью имён, «всего N кейсов», запуск и снятие. `verify-baseline-consumers-control.mjs` краснеет на `discovery в registry` (`legacyRowsOk`) и на рассинхроне cases/`retirementRoute` с registry. Сохранённый JSON соответствует текущему скрипту: `inspectSectionsWorkTimingStands`, `inspectSectionsWorkTestAssertions`, `registryLegacyOk`, `crosswalkLegacyOk`, `legacyAligned`. Gap-control двух стендов по-прежнему краснеет на удалении строки. `inspect-sections-baseline.mjs` остаётся в `performanceStands`. Evidence больше не утверждает «3 пункта» у ui/check. |

Проверка 03 прямо требовала совпадения имён карты с `files[]`, `retirementRoute` у шести legacy, RED на `discovery в registry`, поля текущего скрипта в JSON, живой gap-control и учёт `inspect-sections-baseline.mjs`. На rev.04 это выполнено.

## Блокеры

Нет.

## Рекомендации

- `verify-inventory-crosswalk-control.mjs` по-прежнему не делает независимый join к executable и inventory; независимая сверка это закрыла.
- Заголовок карты `assignedCount: 153` лучше явно отделить от 151 assigned + 2 consumer.
- Верхний hash `discovery-repro.json` (`0d43a1ba…98f4`) не совпадает с текущим working registry (`a0acdfe6…feb5`); контроль имён опирается на isolated и это согласовано, host-поле лучше пометить как историческое.
- `runner.preloadFlags` содержит `viewport 768x1024 default context`; в `playwright-test-setup.mjs` копии viewport не задаётся.
- `incremental-project-timing.mjs` читает `inspectSectionsWorkCount` и входит в стенды, но без `owner` / `retirementRoute` / `selectorsAndCounters`, в отличие от `inspect-sections-baseline.mjs`.
- Контроль consumers отвергает строку `discovery в registry`, но не отвергает прежнюю заглушку `registry titles`; текущие артефакты её не содержат. Имеет смысл добавить эту строку в отказ и явно требовать непустой `retirementRoute`, а не только равенство с registry.
- `legacyCasesAlign` сверяет карту с `legacyOutsidePilot`, а не напрямую с `files[]`; независимая сверка совпадение с `files[]` подтвердила.

## Итог

**PASS.** Isolated repro текущего collector совпал с registry 1143, формула 1146→1160, file+title 1160/1160, карта 239/151/86/2 и gap-control двух стендов держатся, `inspect-sections-baseline.mjs` учтён. Хвост карты и `contract-crosswalk.md` содержат фактические имена legacy и маршруты снятия; контроль consumers отвергает `discovery в registry` и сверяет карту с registry. Противоположных ожиданий TESTS нет.

Перечень для IMPLEMENTATION: сохранить текущие контроли BASE-01.02 (`verify-discovery-name-control.mjs`), BASE-03.01 (`verify-inventory-crosswalk-control.mjs`) и BASE-03.02 (`verify-crosswalk-gap-control.mjs`, `verify-baseline-consumers-control.mjs`) вместе с картой `03604d6e…e86e`, registry `5727ab12…a05a`, special-consumers `96185e0b…83dd` и evidence `f7a58a02…54dc`. Полный прогон в этом шаге не назначен.
