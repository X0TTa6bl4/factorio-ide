PASS `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0200-implementation-01.md`

# Grok: IMPLEMENTATION 01 — 0023/0001/0200

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0200-discovery-crosswalk.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** implementation
- **Индекс:** 01
- **Вердикт:** PASS
- **Предыдущая сводка этого этапа:** нет (первое ревью IMPLEMENTATION). После самостоятельной проверки открыты утверждённый TESTS PASS [grok-0200-tests-04.md](./grok-0200-tests-04.md) и для истории [grok-0200-tests-01.md](./grok-0200-tests-01.md), [grok-0200-tests-02.md](./grok-0200-tests-02.md), [grok-0200-tests-03.md](./grok-0200-tests-03.md).
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`, `isolatedTreeSha256` `608b2d85d86a5f12b7dcfb973d78f0eddd8824d55bf6aef57b57ed760d4843b2`. Утверждённые TESTS: evidence `0200-tests-evidence.md` sha256 `f7a58a02…54dc`, карта `contract-crosswalk-inventory.json` `03604d6e…e86e` (`capturedAt` 2026-12-20T00:14:55.638Z), registry `5727ab12…a05a`, isolated registry `b3d46d6f…7783`, executable `7fdda1a0…c1109`, delta `b22dc9d9…730f`, inventory `5c7c5d94…3bfa`, isolated repro `f5668c5c…739d`. Скрипты TESTS без смены: consumers `26eb1e2d…42f9`, generate `e9c0e7d3…2ffe`. IMPLEMENTATION JSON: `verify-discovery-name-control.json` 2026-12-20T00:18:29.900Z sha256 `ed1bd57b…0f9`; gap 00:18:29.930Z; consumers 00:18:30.033Z; inventory 00:18:30.056Z. `baseline-special-consumers.json` после пересборки контролем `4a18e11f…3f6` (на TESTS был `96185e0b…83dd` из‑за `capturedAt`). Отчёт [0200-implementation-report.md](./0200-implementation-report.md).
- **Область diff:** подтверждение GREEN шага 0200 в host `media/`: отчёт реализации и повторно записанные JSON четырёх контролей плюс пересобранный `baseline-special-consumers.json`. Карта, registry, executable, delta, evidence rev.04, inventory и скрипты методики не менялись относительно TESTS PASS. Снимок не пересоздавался, `test` / `test:full` не запускались, продуктовый код и продуктовые тесты не менялись этим шагом. Другие шаги 0001 не входят в перечень.

На IMPLEMENTATION шаг обязан подтвердить весь обязательный GREEN BASE-01.02, BASE-03.01 и BASE-03.02 по утверждённой методике TESTS. Полный прогон вне шага не требуется.

## Полная проверка текущей версии

Сначала сверка с нуля по заданию, inventory, registry, журналу, карте, потребителям и отчёту. Контрольные скрипты, которые перезаписывают JSON, ревьюер не запускал. Хеши, состав карты, alignment, скобки, skip, targeted list и скан потребителей пересчитаны read-only, в том числе в Docker `f-logic-dev:1.56.1`. Перед Docker: `docker ps --no-trunc` — тестового `f-logic-dev` нет; работают только `app` и paused `rabbitmq`.

Утверждённый перечень TESTS сохранён: те же четыре контроля, та же карта `03604d6e…e86e`, тот же registry и evidence. Подмены, скрытых фильтров и обхода журнала снимка нет.

### BASE-01.02 — статика ↔ исполнение ↔ repro; пропуск имени

| Поле | Содержание |
|---|---|
| Утверждение | Каждое расхождение объяснено на уровне файла и имени. Нет потерянных или дважды вызванных наборов. Контроль с пропущенным именем выявлен. Учтены скобки, параметризация и skip. |
| Что ловит | Потерянный или повторно вызванный набор, необъяснённый pass, ложный GREEN при устаревшем repro, пропуск имени или одного из двух одноимённых кейсов. |
| Источник | `discovery-registry.json`, `discovery-registry-isolated-snapshot.json`, `discovery-executable.json`, `discovery-delta.md`, `discovery-repro-isolated.json`, `verify-discovery-name-control.mjs` / `.json`, журнал `isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/test-full-isolated-final.log`. |
| Команда | `docker run … f-logic-dev:1.56.1 node …/verify-discovery-name-control.mjs` |
| Факт Composer | Отчёт: exit 0; `fullAligned: true`, `assignmentComplete` 1160/1160, `detectsOmitted: true`, `detectsDuplicateGap: true`, `reproMatch` + `reproHashAligned: true`, hash `a0acdfe6…feb5`, live `capturedAt` 2026-12-20T00:18:29.900Z. |
| Факт ревьюера | JSON совпадает с независимым пересчётом: `passCount` 1160, `registryTitleCount` 1143, формула `1146 − 3 − 6 + 23 = 1160`, `unexplainedStaticOnlyCount` 0, `baselineGapCount` 0, `multisetGapCount` 0. Stable hash host/isolated registry без `capturedAt` = isolated repro = `a0acdfe6…feb5`. Журнал: `ℹ pass 1160`, fail 0, skipped 0; 1160 строк `✔` совпадают по порядку с executable. Skip 0, todo 0. Скобки в журнале: `parseConfiguration("/*") сообщает незакрытый комментарий`, `PAINT-04 Worker (настоящий): две правки без устаревшей диагностики`. Дубль «пробел перед переносимой скобкой…» назначен на `event-page.test.mjs` и `events-editor-ui.test.mjs`. Все 1160 pass имеют `file`. Targeted list: 35 путей = 35 секций `### test/browser/*`; targeted log `pass 161`. Docker read-only: assignment 1160/1160, `detectsOmitted` и `detectsDuplicateGap` истинны, omitted title `образец покрытия исполняется`. |
| Отрицательный контроль | Пропуск registry-имени `образец покрытия исполняется` растит executable-пробелы. Потеря одного из двух одноимённых pass ломает `duplicateTitle.aligned`. Несовпадение hash isolated registry с repro входит в `fullAligned`. |
| Итог ID | GREEN. Состав 1143↔1160, file+title, isolated repro и контроли пропуска/дубля держатся. Регрессии относительно TESTS PASS нет. |

### BASE-03.01 — карта реестра ↔ кейсы

| Поле | Содержание |
|---|---|
| Утверждение | У каждой строки есть файл, имя, уровень, режим, свойство, владелец и судьба. Каждое исходное утверждение сопоставлено с исполняемым кейсом и задачей переноса. Сценарии вне пилота объяснены отдельно. |
| Что ловит | Потерянная строка карты, пустые поля, assigned без исполняемого pass, неверное сопоставление имени. |
| Источник | `pilot-test-inventory.md`, `contract-crosswalk-inventory.json`, `contract-crosswalk.md`, `verify-inventory-crosswalk-control.mjs` / `.json`, registry, журнал full. |
| Команда | `docker run … node …/verify-inventory-crosswalk-control.mjs` |
| Факт Composer | `rowCount: 239`, `assignedCount: 151`, `outsidePilotCount: 86`, `consumerCount: 2`, `fullComplete: true`, `detectsPrunedRow: true`, live 00:18:30.056Z. Карта не пересобиралась: sha256 `03604d6e…e86e`. |
| Факт ревьюера | Inventory: 237 именных строк (151 assigned + 86 outside) плюс две стендовые consumer. Все 237 есть в карте; `inventoryCase` = `staticTitle` = `executableTitle`. Обязательные поля заполнены, `incompleteRowCount` 0, все 151 assigned имеют `inTestFullPass`. Судьбы assigned: Переписан 76, Перенесён 74, Объединён 1. Outside: `fate` «Вне пилота», заполнены `owner`/`file`/`property`. TrainZero → 0010, executable title совпадает. Заголовок JSON/`contract-crosswalk.md` пишет `assignedCount: 153` = 151+2 consumer; контроль считает слои раздельно, как в задании. Спецстроки BG / UI check / preload / targeted runner в 239 не входят и закрыты BASE-03.02. Docker read-only: 239/151/86/2, incomplete 0, named join true. |
| Отрицательный контроль | In-memory удаление одной assigned-строки с `inTestFullPass` ломает `rowComplete` из‑за `rows.length === 239`. Снятая строка контроля: `BG-01: лёгкий ввод без inspectSectionsWork и recalc`. |
| Итог ID | GREEN. Состав карты, поля и join assigned → registry/журнал держатся. |

### BASE-03.02 — потребители стендов / preload / hooks / селекторов / счётчиков

| Поле | Содержание |
|---|---|
| Утверждение | Потребители селекторов, обоих стендов, preload, hooks и счётчиков проверены по коду и реестру. Нет неучтённых потребителей. Контрольное удаление строки из копии карты выявляет конкретный пробел. Для оставшихся legacy указан маршрут снятия. |
| Что ловит | Неучтённый стенд или helper, ложный GREEN при полной карте без consumer, legacy без маршрута или без имён кейсов, рассинхрон карты и registry. |
| Источник | `baseline-special-consumers.json`, `discovery-registry.json`, `verify-crosswalk-gap-control.mjs` / `.json`, `verify-baseline-consumers-control.mjs` / `.json`, карта / `contract-crosswalk.md`, inventory §«Особые потребители», код копии. |
| Команда | `docker run … node …/verify-crosswalk-gap-control.mjs`; `docker run … node …/verify-baseline-consumers-control.mjs` |
| Факт Composer | Gap: topology и paired-project, оба `detectsGap` / `fullHasConsumer`. Consumers: `pass: true`, `registryLegacyOk`, `crosswalkLegacyOk`, `legacyAligned`, `rejectsStub: "discovery в registry"`. Live 00:18:29.930Z и 00:18:30.033Z. |
| Факт ревьюера | Скан копии `test/**/*.mjs` по `inspectSectionsWorkCount`: 7 файлов, совпадает с special-consumers, `inspectSectionsWorkUnlisted` пуст. `__topologyPlanner` в `*.test.mjs`: 5 файлов inventory. `fastAnalysisInitScript`: 9 файлов. 32 файла с `selectorMarkers` совпадают со сканом и входят в inventory. Оба стенда inventory есть в карте как `consumer`. Preload `playwright-test-setup.mjs` + `fast-analysis-hooks.mjs` (`__configAnalysisNoWorker=true`, `__topologyDebounceMs=0`), targeted runner (35 путей) и `ui/tests/check.mjs` указаны. Шесть legacy: фактические имена (display-settings 9, mobile-keyboard 5, drive 5, editor-entry 5, event-page 26, каталог 1), `retirementRoute` заполнен; карта, registry и special-consumers согласованы; заглушки `discovery в registry` нет. `incremental-project-timing.mjs` читает счётчик и входит в `performanceStands`. |
| Отрицательный контроль | Удаление строки topology **или** paired-project из копии `rows` даёт `detectsGap`. Подстановка `cases: ["discovery в registry"]` ломает `legacyRowsOk`. |
| Итог ID | GREEN. Перечень потребителей, gap двух стендов, имена и маршруты legacy держатся. |

## Согласованность с утверждёнными TESTS

Противоположных ожиданий нет. Discovery сверяет 1160 pass снимка; карта — 237 inventory-кейсов + 2 стенда. Рабочий Worker BASE-02 и preload `test:full` (no-worker, 0 мс) остаются разными режимами. Стенды не входят в 1160. Совместимый дубль заголовка различается file+title. Изменение `baseline-special-consumers.json` после IMPLEMENTATION — только `capturedAt` пересборки контролем; перечень потребителей тот же.

Возврат на TESTS не требуется: утверждённые скрипты, карта, registry и evidence не менялись.

## Сверка с прошлыми сводками

Предыдущих сводок IMPLEMENTATION нет. Блокеры TESTS 01–03 на текущей версии остаются закрытыми, как зафиксировал TESTS PASS 04.

| Источник | Замечание | Судьба на IMPLEMENTATION |
|---|---|---|
| TESTS 01 блокер 1 | 1146 включает ложные `test(`, дельта не объяснена | **Закрыт.** Registry 1143, формула `1146 − 3 − 6 + 23 = 1160`. |
| TESTS 01 блокер 2 | сверка только по title; PAINT-01; repro не isolated | **Закрыт.** file+title 1160/1160, isolated hash `a0acdfe6…feb5`. |
| TESTS 01 блокер 3 | нет перечня потребителей и маршрута снятия | **Закрыт.** Перечень и `retirementRoute` на месте. |
| TESTS 02 блокер 1 | isolated repro не соответствует registry 1143 | **Закрыт.** `reproHashAligned` входит в GREEN 00:18:29Z. |
| TESTS 02 блокер 2 | заглушка legacy и неучтённый счётчик | **Закрыт.** Имена фактические; `inspect-sections-baseline.mjs` учтён. |
| TESTS 03 блокер 1 | карта legacy не синхронизирована | **Закрыт.** Карта `03604d6e…e86e` с фактическими `legacy[].cases` не менялась; IMPLEMENTATION JSON consumers содержит поля текущего скрипта. |

Рекомендации TESTS 04 не закрывались и сами по себе не блокируют GREEN реализации.

## Блокеры

Нет.

## Рекомендации

- `verify-inventory-crosswalk-control.mjs` по-прежнему не делает независимый join к executable и inventory; независимая сверка это закрыла.
- Заголовок карты `assignedCount: 153` лучше явно отделить от 151 assigned + 2 consumer.
- Верхний hash `discovery-repro.json` (`0d43a1ba…98f4`) не совпадает с текущим working registry (`a0acdfe6…feb5`); контроль имён опирается на isolated.
- `runner.preloadFlags` содержит `viewport 768x1024 default context`; в `playwright-test-setup.mjs` копии viewport не задаётся.
- `incremental-project-timing.mjs` читает `inspectSectionsWorkCount` и входит в стенды, но без `owner` / `retirementRoute` / `selectorsAndCounters`.
- Контроль consumers отвергает `discovery в registry`, но не отвергает прежнюю заглушку `registry titles`.
- Отчёт реализации мог бы явно указать sha256 JSON контролей после повторного прогона; текущие `capturedAt` и поля достаточны для сверки.

## Ограничения

Ревьюер не перезапускал контрольные скрипты, которые пишут JSON в `media/`. GREEN подтверждён сохранёнными JSON IMPLEMENTATION и независимым read-only пересчётом тех же утверждений, включая Docker. Полный `test:full` в шаге не назначен и не запускался. Конкурирующей тестовой нагрузки не было: замеры в перечень не входят.

## Итог

**PASS.** BASE-01.02 подтверждён: 1143↔1160, file+title 1160/1160, isolated repro `a0acdfe6…feb5`, контроли пропуска имени и дубля. BASE-03.01 подтверждён: карта 239/151/86/2, полный join имён, `detectsPrunedRow`. BASE-03.02 подтверждён: gap двух стендов, перечень потребителей, legacy с именами и маршрутом снятия. Утверждённый перечень TESTS выполнен без пропусков и ослаблений. Полный прогон вне шага не требовался.
