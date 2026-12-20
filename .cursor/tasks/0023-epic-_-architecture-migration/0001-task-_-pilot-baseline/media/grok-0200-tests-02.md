CHANGES_REQUIRED `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0200-tests-02.md`

# Grok: TESTS 02 — 0023/0001/0200

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0200-discovery-crosswalk.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 02
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущая сводка этого этапа:** [grok-0200-tests-01.md](./grok-0200-tests-01.md) (`CHANGES_REQUIRED`). Открыта после самостоятельной проверки текущей версии; блокеры 1–3 сверены ниже.
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`, `isolatedTreeSha256` `608b2d85d86a5f12b7dcfb973d78f0eddd8824d55bf6aef57b57ed760d4843b2`. Evidence `0200-tests-evidence.md` sha256 `70b5c912…cb7d`. Контроли: `verify-discovery-name-control.json` (`capturedAt` 2026-12-20T00:05:57.905Z, sha256 `059b44b3…4572`), `verify-crosswalk-gap-control.json` (00:05:58.216Z, `5c6ebc1c…a1ee`), `verify-inventory-crosswalk-control.json` (00:05:58.566Z, `2cc0c957…cc89`). Карта `contract-crosswalk-inventory.json` (`capturedAt` 2026-12-19T19:57:36.871Z, sha256 `1857df73…62d6`). Registry sha256 `3a5a6263…d9b4`, isolated registry `1f46be20…3089`, executable `7fdda1a0…c1109`, delta `b22dc9d9…730f`, `baseline-special-consumers.json` `126c9d2b…dea3`, `discovery-repro-isolated.json` `05f87133…3f8a` (mtime 2026-12-19T20:03:26Z).
- **Область diff:** артефакты TESTS шага 0200 rev.02 в host `media/`: правки `collect-discovery.mjs`, `collect-executable-discovery.mjs`, новый `discovery-alignment.mjs`, обновлённые контроли имён и gap, `discovery-registry.json` / isolated registry (1143), `discovery-executable.json`, `discovery-delta.md`, `baseline-special-consumers.json`, `0200-tests-evidence.md` rev.02, `tests-id-map.md`. Переиспользованы журнал full 0100, карта 239 строк, inventory, `discovery-repro-isolated.json`. Продуктовые тесты не добавлялись. `test` / `test:full` в этом ревью не запускались. Контрольные скрипты, которые перезаписывают JSON, повторно не запускались. Сверка collector, журнала, registry, alignment, карты и потребителей выполнена read-only.

На TESTS шаг обязан сверить исходные доказательства и предъявить методику с положительным и отрицательным контролем по BASE-01.02, BASE-03.01 и BASE-03.02. Полный прогон не требуется. GREEN реализации в этот перечень не входит.

## Полная проверка текущей версии

### BASE-01.02 — статика ↔ исполнение ↔ repro; пропуск имени

| Поле | Содержание |
|---|---|
| Утверждение | Каждое расхождение объяснено на уровне файла и имени. Нет потерянных или дважды вызванных наборов. Два чтения discovery согласованы. Контроль с пропущенным именем выявлен. Учтены скобки, параметризация и skip. |
| Что ловит | Потерянный или повторно вызванный набор, необъяснённый pass, ложный GREEN при устаревшем repro, пропуск имени или одного из двух одноимённых кейсов. |
| Источник | `collect-discovery.mjs`, `discovery-alignment.mjs`, `discovery-registry.json`, `discovery-registry-isolated-snapshot.json`, `discovery-executable.json`, `discovery-delta.md`, `discovery-repro-isolated.json`, `verify-discovery-name-control.mjs` / `.json`, журнал `isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/test-full-isolated-final.log`, исходник копии `test/unit/editor/event-editing.test.mjs`. |
| Команда контроля | `docker run … f-logic-dev:1.56.1 node …/verify-discovery-name-control.mjs` |
| Факт JSON | `fullAligned: true`, `detectsOmitted: true`, `detectsDuplicateGap: true`, `reproMatch: true`, `passCount: 1160`, `registryTitleCount: 1143`, `staticRawCaseCount: 1146`, `falsePositiveRegexTestCount: 3`, `balanceFormula`: `1146 − 3 − 6 + 23 = 1160`, `unexplainedStaticOnlyCount: 0`, `assignmentComplete: true` (1160/1160), `multisetGapCount: 0`, `duplicateTitle.aligned: true`, `isolatedDiscoveryContentSha256`: `548130e7…078f`. |
| Независимая сверка | Повторный разбор копии тем же правилом collector: 156 файлов, **1143** объявления `node:test`, skip 0, 6 шаблонов `${…}`. Три `.test(` в `event-editing.test.mjs` строки 149/152 (`an  b`) и 155 (`aa`) в registry больше не входят; `falseRegexTestCount: 3` только у этого файла. Registry и isolated registry равны без `capturedAt`. Журнал full: 1160 строк `✔`, `ℹ pass 1160`, `fail 0`, `skipped 0`. Executable rows совпадают с журналом. `onlyInStaticNotInFull` — только 6 шаблонов. 23 runtime-имени привязаны к файлам: PAINT → `incremental-editor-paint.test.mjs`, runtime 2.1.24 → `runtime-evidence.test.mjs`, посты → `rail-entity-interfaces.test.mjs`, период → `depot-registers.test.mjs`. Все 1160 pass назначены; заголовок назначения есть в указанном файле либо раскрывает его шаблон. Дубль «пробел перед переносимой скобкой…»: `event-page.test.mjs:955` logIndex 164 и `events-editor-ui.test.mjs:602` logIndex 188 (журнал строки 165 и 189). `parseConfiguration("/*") сообщает незакрытый комментарий` есть в журнале. Независимый пересчёт alignment: `staticGaps`/`baselineGaps` пусты, `detectsOmitted` и `detectsDuplicateGap` истинны; подстановка необъяснённого static-имени даёт `unexplainedStaticOnly`. |
| Отрицательный контроль | Пропуск registry-имени `образец покрытия исполняется` растит executable-пробелы. Симуляция потери одного из двух одноимённых pass ломает `duplicateTitle.aligned`. Необъяснённый `onlyInStaticNotInFull` даёт `unexplainedStaticOnlyCount > 0`. |
| Итог ID на TESTS | Ложные `.test(`, обратная дельта, file+title и PAINT-01 на текущих registry/журнале сходятся. Два чтения **текущего** collector не зафиксированы: repro JSON хранит hash registry на 1146 кейсов — блокер 1. |

Пересчёт stable hash текущего isolated registry без `capturedAt`: `87eab268a2d49f776c6dd8f74fcf60316bd09275b72c11e724a3716ae75049bf`. В `discovery-repro-isolated.json` и в поле контроля записано `548130e7bc1f7f3ed6c29df5c1bae7f6db737e9a42ba8e70ce19b524284f078f`. Evidence rev.02 прямо помечает repro как переиспользованный. Контроль читает только флаг `reproMatch` и не сверяет hash с текущим registry, поэтому GREEN остаётся при устаревшем втором чтении.

Host-дерево сейчас даёт 157 файлов / 1153 кейса; шаг сверяет снимок копии, не живой host.

### BASE-03.01 — карта реестра ↔ кейсы

| Поле | Содержание |
|---|---|
| Утверждение | У каждой строки есть файл, имя, уровень, режим, свойство, владелец и судьба. Каждое исходное утверждение сопоставлено с исполняемым кейсом и задачей переноса. Сценарии вне пилота объяснены отдельно. |
| Что ловит | Потерянная строка карты, пустые поля, assigned без исполняемого pass, неверное сопоставление имени. |
| Источник | `pilot-test-inventory.md`, `contract-crosswalk-inventory.json`, `verify-inventory-crosswalk-control.mjs` / `.json`, registry, журнал full. |
| Команда контроля | `docker run … node …/verify-inventory-crosswalk-control.mjs` |
| Факт JSON | `rowCount: 239`, `assignedCount: 151`, `outsidePilotCount: 86`, `consumerCount: 2`, `incompleteRowCount: 0`, `assignedNotInTestFullCount: 0`, `fullComplete: true`, `detectsPrunedRow: true`, снятая строка `BG-01: лёгкий ввод без inspectSectionsWork и recalc`. |
| Независимая сверка | 239 = 151 assigned + 86 outside + 2 consumer. Обязательные поля заполнены. У assigned `staticTitle`/`inventoryCase` есть в registry указанного файла. 86 outside с `owner`/`fate`/`file`. Именные ссылки inventory, которых нет в карте: спецстроки `BG`, `UI check`, `Playwright preload`, `dev/run-targeted-browser.mjs` — они относятся к BASE-03.02, карта остаётся 239. Заголовок JSON `assignedCount: 153` по-прежнему считает assigned+consumer; контроль считает слои раздельно. Targeted list: 35 путей, все есть в копии; targeted log `pass 161`. |
| Отрицательный контроль | In-memory удаление одной assigned-строки с `inTestFullPass` ломает `rowComplete` из‑за `rows.length === 239`. |
| Итог ID на TESTS | Состав карты, поля и join assigned → registry/журнал держатся. Контроль полноты опирается на флаг карты — рекомендация, не блокер при независимой сверке. |

### BASE-03.02 — потребители стендов / preload / hooks / селекторов / счётчиков

| Поле | Содержание |
|---|---|
| Утверждение | Потребители селекторов, обоих стендов, preload, hooks и счётчиков проверены по коду и реестру. Нет неучтённых потребителей. Контрольное удаление строки из копии карты выявляет конкретный пробел. Для оставшихся legacy указан маршрут снятия. |
| Что ловит | Неучтённый стенд или helper, ложный GREEN при полной карте без consumer, legacy без маршрута или без имён кейсов. |
| Источник | `baseline-special-consumers.json`, `discovery-registry.json` (`performanceStands`, `legacyOutsidePilot`, `selectorMarkers`, `hooks`), `verify-crosswalk-gap-control.mjs` / `.json`, inventory §«Особые потребители», код копии `test/browser/**`, `ui/tests/check.mjs`, `dev/run-targeted-browser.mjs`. |
| Команда контроля | `docker run … node …/verify-crosswalk-gap-control.mjs` |
| Факт JSON | `rowCount: 239`, два `checks[]`: topology и paired-project, у обоих `detectsGap: true` и `fullHasConsumer: true`. |
| Независимая сверка | Код копии: `topology-debounce-timing.mjs` читает `__topologyPlanner.pendingRevision`, `#live-signals [data-signal-body] .fl-network-block`, `inspectSectionsWorkCount`; `paired-project-input-timing.mjs` — `#live-signals details.fl-network-block__links` и `__signal`. Оба стенда есть в карте и в special-consumers. `__topologyPlanner` в `*.test.mjs`: ровно 5 файлов inventory (BG, combinator-run-index, configure-page, PAINT, shared-run-cleanup). `fastAnalysisInitScript` в тестах: 9 файлов, совпадает с registry `fastAnalysisLocal`. Preload: `playwright-test-setup.mjs` + `fast-analysis-hooks.mjs` (`__configAnalysisNoWorker`, `__topologyDebounceMs=0`). Селекторы стендов не входят в `files[]` и перечислены отдельно. Targeted runner и `ui/tests/check.mjs` указаны. У шести legacy есть `retirementRoute`. |
| Отрицательный контроль | Удаление строки topology **или** paired-project из копии `rows` даёт `detectsGap`. |
| Итог ID на TESTS | Оба стенда, preload/hooks, 5 planner-файлов, 9 fast-analysis и маршруты снятия предъявлены. Перечень кейсов legacy остаётся заглушкой; потребитель счётчика `inspect-sections-baseline.mjs` не учтён — блокер 2. |

Скан `test/**/*.mjs` копии: `inspect-sections-baseline.mjs` вызывает `inspectSectionsWorkCount` / `inspectSectionsCount` и не входит ни в `performanceStands`, ни в `baseline-special-consumers.json`, ни в inventory. В `legacyOutsidePilot` у пяти browser-файлов `cases` = `["registry titles в discovery-registry.json"]`. Фактические имена лежат в `files[]` registry и в `staticCases` хвоста карты; методика шага их как перечень снятия не записывает.

## Согласованность TESTS

Противоположных ожиданий при одинаковых входах нет.

- Контроль имён требует выравнивания static/executable/file и isolated `reproMatch`. Карта требует 151 assigned с `inTestFullPass`. Discovery сверяет 1160 pass снимка; карта — 237 inventory-кейсов.
- Рабочий Worker/debounce BASE-02 и preload `test:full` (no-worker, 0 мс) — разные режимы.
- Стенды topology/paired не входят в 1160; `inTestFull: false` согласован с `performanceStands`.
- Совместимый дубль заголовка в `event-page` и `events-editor-ui` не конфликтует по ожиданию pass; file+title сверка его различает.

Конфликтов, которые сами по себе блокировали бы PASS, нет. Блокируют незакрытое второе чтение текущего discovery и неполный перечень BASE-03.02.

## Сверка с grok-0200-tests-01

| Блокер 01 | Судьба на rev.02 |
|---|---|
| 1. BASE-01.02: 1146 включает ложные `test(`, обратная дельта не объяснена | **Закрыт по составу discovery.** Collector исключает `.test(`; registry 1143; три ложных имени записаны с файлом и строками; delta и evidence дают обе стороны и формулу `1146 − 3 − 6 + 23 = 1160`; контроль краснеет на необъяснённом static-only. |
| 2. BASE-01.02: сверка только по title; PAINT-01 matcher; repro не isolated | **Частично.** Появились `passAssignments` file+title+кратность, multiset, контроль дубля, matcher PAINT-01 под `${label} ${place}`, контроль читает `discovery-repro-isolated.json`. Два чтения текущего collector не повторены: hash repro остался от registry на 1146 — новый блокер 1 этой итерации. |
| 3. BASE-03.02: нет перечня потребителей и маршрута снятия legacy | **Частично.** Есть `baseline-special-consumers.json`, оба gap-control, селекторы/hooks/счётчики стендов, 5+9 файлов, `retirementRoute`. Не закрыты имена кейсов legacy (заглушка вместо списка) и неучтённый `inspect-sections-baseline.mjs` — блокер 2. |

Рекомендации 01 про независимый join inventory-контроля и Docker для BASE-03.01: evidence теперь указывает Docker-команду; сам контроль по-прежнему не читает executable/inventory. Замечание про `verify-discovery-repro.mjs` и host `BASELINE_ROOT` не закрывалось и к текущим блокерам не относится.

## Блокеры

Порядок — по причине: сначала зафиксировать два чтения текущего discovery после смены collector, затем закрыть оставшийся перечень BASE-03.02.

### 1. BASE-01.02 — isolated repro не соответствует текущему registry 1143

- **Место:** `media/discovery-repro-isolated.json` (`discoveryContentSha256` `548130e7…078f`, mtime 2026-12-19T20:03:26Z); `discovery-registry.json` / `discovery-registry-isolated-snapshot.json` (`capturedAt` 2026-12-20T00:05:45Z, 1143 кейса); `verify-discovery-name-control.mjs` строки 45 и 53 (`reproMatch = reproIsolated.reproMatch === true`, без сверки hash); JSON контроля поле `isolatedDiscoveryContentSha256`; `0200-tests-evidence.md` строка 9 («Переиспользовано … `discovery-repro-isolated.json`»).
- **Основание:** критерий BASE-01.02 и задание требуют сопоставить discovery двух чтений. После исключения `.test(` содержимое registry изменилось. Независимый stable hash текущего isolated registry без `capturedAt` = `87eab268a2d49f776c6dd8f74fcf60316bd09275b72c11e724a3716ae75049bf`. Записанный repro hash относится к прежнему чтению на 1146 кейсов. Флаг `reproMatch: true` при этом остаётся зелёным, потому что контроль не сравнивает hash с актуальным registry.
- **Первый шаг:** запустить `verify-discovery-repro-isolated.mjs` на текущем `collect-discovery.mjs` и копии; записать новый `discoveryContentSha256` и `reproMatch`. В `verify-discovery-name-control.mjs` включить в `fullAligned` равенство этого hash пересчитанному hash текущего `discovery-registry-isolated-snapshot.json` (без `capturedAt`). Обновить evidence: repro больше не переиспользовать со старого collector.
- **Проверка:** повтор контроля имён; в JSON `isolatedDiscoveryContentSha256` совпадает с hash текущего isolated registry; подмена hash или `reproMatch: false` краснит контроль; `registryTitleCount` остаётся 1143.

### 2. BASE-03.02 — заглушка кейсов legacy и неучтённый потребитель счётчика

- **Место:** `discovery-registry.json` → `legacyOutsidePilot` строки 156–194 (`cases`: `registry titles в discovery-registry.json` у `display-settings`, `mobile-keyboard-layout`, `drive-project-open`, `editor-entry`, `event-page`); `baseline-special-consumers.json` строки 86–114 (`caseSource: "discovery-registry titles"`); `0200-tests-evidence.md` секция BASE-03.02 («имена кейсов из registry» без списка). Копия: `test/browser/performance/editor-timing/inspect-sections-baseline.mjs` строки 7, 44, 53 (`inspectSectionsWorkCount`). Этого файла нет в `performanceStands`, special-consumers и inventory.
- **Основание:** проверка BASE-03.02: потребители счётчиков по коду и реестру, нет неучтённых потребителей; для оставшихся legacy указан маршрут снятия. Родитель 0001 требует для legacy набор кейсов. Прошлое ревью прямо запретило заглушку вместо имён. `inspectSectionsWorkCount` — тот же класс старых счётчиков, что у BG и topology-стенда; файл на копии есть и читает счётчик.
- **Первый шаг:** в registry / special-consumers / evidence записать фактические имена кейсов шести legacy (из `files[]` или `staticCases` карты), не отсылку. Для `inspect-sections-baseline.mjs` указать владельца, что читает счётчик, маршрут запуска и снятия — либо явное основание, почему скрипт вне перечня потребителей шага. При необходимости добавить файл в `performanceStands`.
- **Проверка:** у каждого из шести legacy в evidence/registry список имён совпадает с registry `files[]`; скан копии по `inspectSectionsWorkCount` не оставляет неучтённого `.mjs` вне перечня; gap-control двух стендов по-прежнему краснеет на удалении строки.

## Рекомендации

- `verify-inventory-crosswalk-control.mjs` по-прежнему не делает независимый join к executable и inventory; независимая сверка это закрыла.
- Заголовок карты `assignedCount: 153` лучше явно отделить от 151 assigned + 2 consumer.
- `runner.preloadFlags` содержит `viewport 768x1024 default context`; в `playwright-test-setup.mjs` viewport не задаётся. Имеет смысл подтвердить фактический default context либо убрать флаг из наблюдаемых preload.
- `verify-discovery-repro.mjs` по-прежнему пишет host registry с `BASELINE_ROOT` по умолчанию.

## Итог

**CHANGES_REQUIRED.** Collector больше не считает `.test(` кейсами: 1143 реальных объявления, формула до 1160, file+title 1160/1160, дубль и PAINT-01 закрыты, карта 239/151/86/2 держится, gap-control ловит оба стенда, перечень planner/hooks/стендов в основном собран. Утвердить TESTS нельзя: isolated repro хранит hash чтения на 1146 и не сверен с текущим registry, у пяти legacy кейсы заданы заглушкой, потребитель счётчика `inspect-sections-baseline.mjs` не учтён.

Перечень для IMPLEMENTATION в этой сводке не утверждается.

Следующий шаг Composer: закрыть блокеры 1 → 2, обновить repro/evidence/перечень потребителей, повторить только затронутые контроли, не запускать `test:full`.
