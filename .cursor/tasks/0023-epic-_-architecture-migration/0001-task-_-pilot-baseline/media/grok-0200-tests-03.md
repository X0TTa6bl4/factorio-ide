CHANGES_REQUIRED `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0200-tests-03.md`

# Grok: TESTS 03 — 0023/0001/0200

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0200-discovery-crosswalk.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 03
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущие сводки этого этапа:** [grok-0200-tests-01.md](./grok-0200-tests-01.md), [grok-0200-tests-02.md](./grok-0200-tests-02.md) (`CHANGES_REQUIRED`). Открыты после самостоятельной проверки текущей версии; судьба блокеров сверена ниже.
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`, `isolatedTreeSha256` `608b2d85d86a5f12b7dcfb973d78f0eddd8824d55bf6aef57b57ed760d4843b2`. Evidence `0200-tests-evidence.md` sha256 `86aa6a38…7812`. Контроли: `verify-discovery-name-control.json` (`capturedAt` 2026-12-20T00:10:42.355Z, sha256 `ff70c878…58d9`), `verify-crosswalk-gap-control.json` (00:10:42.700Z, `6fb08f6e…488c`), `verify-baseline-consumers-control.json` (00:10:43.007Z, `6cc353e8…dbed`), `verify-inventory-crosswalk-control.json` (00:10:43.318Z, `981dcad9…0359`). Карта `contract-crosswalk-inventory.json` (`capturedAt` 2026-12-19T19:57:36.871Z, sha256 `1857df73…62d6` — тот же отпечаток, что в ревью 01 и 02). Registry sha256 `5727ab12…a05a`, isolated registry `b3d46d6f…7783`, executable `7fdda1a0…c1109`, delta `b22dc9d9…730f`, `baseline-special-consumers.json` `f3bfe775…b9a0`, `discovery-repro-isolated.json` `f5668c5c…739d`, inventory `5c7c5d94…3bfa`.
- **Область diff:** артефакты TESTS шага 0200 rev.03 в host `media/`: повтор isolated repro, registry 1143 с `inspect-sections-baseline.mjs` и фактическими `legacyOutsidePilot.cases`, `baseline-special-consumers.json`, контроли имён / gap / inventory / consumers, `0200-tests-evidence.md` rev.03, `tests-id-map.md`. Переиспользованы журнал full 0100, карта 239 строк, inventory, `targeted-browser-list.txt`. Продуктовые тесты не добавлялись. `test` / `test:full` в этом ревью не запускались. Контрольные скрипты, которые перезаписывают JSON, повторно не запускались. Сверка collector, журнала, registry, alignment, карты и потребителей выполнена read-only в Docker.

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
| Независимая сверка | Stable hash без `capturedAt` у `discovery-registry.json` и `discovery-registry-isolated-snapshot.json` совпадает с `discovery-repro-isolated.json`: `a0acdfe6…feb5`. Оба registry сняты с `baselineRoot` копии, 156 файлов, 1143 объявления, skip 0, todo 0, 6 шаблонов `${…}`. Журнал full: `ℹ pass 1160`, fail 0, skipped 0. Имена со скобками есть в registry и журнале: `parseConfiguration("/*") сообщает незакрытый комментарий`, `PAINT-04 Worker (настоящий): две правки без устаревшей диагностики`. Дубль «пробел перед переносимой скобкой…» назначен на `event-page.test.mjs` logIndex 164 и `events-editor-ui.test.mjs` logIndex 188. Все 1160 pass имеют `file`. Targeted list: 35 путей, все есть в копии; targeted log `pass 161`. |
| Отрицательный контроль | Пропуск registry-имени `образец покрытия исполняется` растит executable-пробелы. Потеря одного из двух одноимённых pass ломает `duplicateTitle.aligned`. Несовпадение hash isolated registry с repro входит в `fullAligned`. |
| Итог ID на TESTS | Состав 1143↔1160, file+title, isolated repro текущего collector и контроли пропуска/дубля держатся. Блокер 02.1 закрыт. |

### BASE-03.01 — карта реестра ↔ кейсы

| Поле | Содержание |
|---|---|
| Утверждение | У каждой строки есть файл, имя, уровень, режим, свойство, владелец и судьба. Каждое исходное утверждение сопоставлено с исполняемым кейсом и задачей переноса. Сценарии вне пилота объяснены отдельно. |
| Что ловит | Потерянная строка карты, пустые поля, assigned без исполняемого pass, неверное сопоставление имени. |
| Источник | `pilot-test-inventory.md`, `contract-crosswalk-inventory.json`, `verify-inventory-crosswalk-control.mjs` / `.json`, registry, журнал full. |
| Команда контроля | `docker run … node …/verify-inventory-crosswalk-control.mjs` |
| Факт JSON | `rowCount: 239`, `assignedCount: 151`, `outsidePilotCount: 86`, `consumerCount: 2`, `incompleteRowCount: 0`, `assignedNotInTestFullCount: 0`, `fullComplete: true`, `detectsPrunedRow: true`, снятая строка `BG-01: лёгкий ввод без inspectSectionsWork и recalc`. |
| Независимая сверка | 237 именных строк inventory есть в карте; у всех 151 assigned `inventoryCase` = `staticTitle` = `executableTitle`, каждый заголовок есть среди 1160 pass и в registry указанного файла. 86 outside с `owner`/`fate`/`file`/`property`. Заголовок JSON `assignedCount: 153` считает assigned+consumer; контроль считает слои раздельно. Спецстроки BG / UI check / preload / targeted runner в 239 не входят и относятся к BASE-03.02. |
| Отрицательный контроль | In-memory удаление одной assigned-строки с `inTestFullPass` ломает `rowComplete` из‑за `rows.length === 239`. |
| Итог ID на TESTS | Состав карты, поля и join assigned → registry/журнал держатся. Контроль полноты по-прежнему опирается на флаг карты — рекомендация, не блокер при независимой сверке. |

Хвост `legacy` той же карты к составу 239 строк не относится; его расхождение с registry разобрано в BASE-03.02.

### BASE-03.02 — потребители стендов / preload / hooks / селекторов / счётчиков

| Поле | Содержание |
|---|---|
| Утверждение | Потребители селекторов, обоих стендов, preload, hooks и счётчиков проверены по коду и реестру. Нет неучтённых потребителей. Контрольное удаление строки из копии карты выявляет конкретный пробел. Для оставшихся legacy указан маршрут снятия. |
| Что ловит | Неучтённый стенд или helper, ложный GREEN при полной карте без consumer, legacy без маршрута или без имён кейсов. |
| Источник | `baseline-special-consumers.json`, `discovery-registry.json` (`performanceStands`, `legacyOutsidePilot`, `selectorMarkers`, `hooks`), `verify-crosswalk-gap-control.mjs` / `.json`, `verify-baseline-consumers-control.mjs` / `.json`, `contract-crosswalk-inventory.json` / `contract-crosswalk.md`, inventory §«Особые потребители», код копии. |
| Команда контроля | `docker run … node …/verify-crosswalk-gap-control.mjs`; `docker run … node …/verify-baseline-consumers-control.mjs` |
| Факт JSON | Gap: два `checks[]`, topology и paired-project, у обоих `detectsGap: true` и `fullHasConsumer: true`. Consumers: `fullListed: true`, `legacyHasTitles: true`, `pass: true`; в сохранённом JSON поле `inspectSectionsWorkConsumers`, без `inspectSectionsWorkTimingStands`. |
| Независимая сверка | Скан копии `test/**/*.mjs` по `inspectSectionsWorkCount`: 7 файлов, совпадает с `baseline-special-consumers.inspectSectionsWorkConsumers`. Стенды `incremental-project-timing.mjs`, `inspect-sections-baseline.mjs`, `topology-debounce-timing.mjs` входят в `performanceStands` (7 файлов). `__topologyPlanner` в `*.test.mjs`: 5 файлов inventory. `fastAnalysisInitScript`: 9 файлов. Preload и `ui/tests/check.mjs` указаны. В **registry** и **special-consumers** у шести legacy фактические имена: display-settings 9, event-page 26, остальные по 5 / каталог 1; `retirementRoute` заполнен; списки совпадают с `files[]`. |
| Отрицательный контроль | Удаление строки topology **или** paired-project из копии `rows` даёт `detectsGap`. Контроль `legacyHasTitles` проверяет только `cases.length > 0`. |
| Итог ID на TESTS | Перечень счётчика и имена в registry/special-consumers закрывают формулировку блокера 02.2. Карта шага и контроль перечня оставляют заглушку допустимой и не воспроизводят текущий скрипт — блокер 1. |

Скан `configurationCheckCount` дополнительно находит `config-analysis-host.test.mjs`, `configuration-editor.test.mjs`, `analysis-profile.mjs`, `revision-profile.mjs`. Именные кейсы `config-analysis-host` есть в inventory/карте; helper-профили не являются `*.test.mjs`. Это не отменяет блокер по legacy-хвосту карты.

## Согласованность TESTS

Противоположных ожиданий pass/fail у продуктовых кейсов нет.

- Контроль имён требует выравнивания static/executable/file и isolated hash. Карта требует 151 assigned с `inTestFullPass`. Discovery сверяет 1160 pass снимка; карта — 237 inventory-кейсов.
- Рабочий Worker/debounce BASE-02 и preload `test:full` (no-worker, 0 мс) — разные режимы.
- Стенды topology/paired/inspect-sections не входят в 1160; `inTestFull: false` согласован с `performanceStands`.
- Совместимый дубль заголовка в `event-page` и `events-editor-ui` не конфликтует по ожиданию pass; file+title сверка его различает.

Конфликт артефактов одного шага: для одних и тех же пяти browser-legacy `discovery-registry.json` / `baseline-special-consumers.json` записывают фактические имена кейсов, а `contract-crosswalk-inventory.json` → `legacy[].cases` и `contract-crosswalk.md` записывают `discovery в registry`. Одинаковые файлы, разный перечень снятия. Это блокер BASE-03.02.

## Сверка с grok-0200-tests-01

| Блокер 01 | Судьба на rev.03 |
|---|---|
| 1. BASE-01.02: 1146 включает ложные `test(`, обратная дельта не объяснена | **Закрыт.** Collector исключает `.test(`; registry 1143; три ложных имени записаны с файлом и строками; delta и evidence дают формулу `1146 − 3 − 6 + 23 = 1160`; контроль краснеет на необъяснённом static-only. |
| 2. BASE-01.02: сверка только по title; PAINT-01 matcher; repro не isolated | **Закрыт.** Есть `passAssignments` file+title+кратность, multiset, контроль дубля, matcher PAINT-01, контроль читает isolated repro и сверяет hash текущего isolated registry `a0acdfe6…feb5`. |
| 3. BASE-03.02: нет перечня потребителей и маршрута снятия legacy | **Частично.** Перечень стендов/hooks/planner/fast-analysis и `retirementRoute` в registry есть. Имена кейсов в registry/special-consumers больше не заглушка. Хвост карты и `contract-crosswalk.md` по-прежнему держат `discovery в registry` — блокер 1 этой итерации. Проверка 01 прямо требовала: «не заглушка `discovery в registry`». |

Рекомендации 01 про независимый join inventory-контроля не закрывались и сами по себе не блокируют.

## Сверка с grok-0200-tests-02

| Блокер 02 | Судьба на rev.03 |
|---|---|
| 1. BASE-01.02: isolated repro не соответствует текущему registry 1143 | **Закрыт.** `discovery-repro-isolated.json` переснят; hash `a0acdfe6…feb5` совпадает с независимым пересчётом текущего isolated registry; `reproHashAligned` входит в `fullAligned`. |
| 2. BASE-03.02: заглушка кейсов legacy и неучтённый потребитель счётчика | **Частично.** `inspect-sections-baseline.mjs` есть в `performanceStands` и special-consumers с владельцем, счётчиками и `retirementRoute`. Скан `inspectSectionsWorkCount` не оставляет неучтённого `.mjs`. В registry/special-consumers/evidence имена шести legacy фактические. Карта, на которую опирается gap-control, не пересобрана: sha256 `1857df73…62d6` как в ревью 02; `legacy[].cases` = `discovery в registry`; `retirementRoute` в карте нет. Контроль `legacyHasTitles` заглушку не отличает от списка имён. Сохранённый JSON consumers не соответствует текущему скрипту. Остаток — блокер 1. |

## Блокеры

Порядок — по причине: сначала синхронизировать карту legacy с уже исправленным registry, затем сделать контроль перечня чувствительным к заглушке и переснять JSON текущим скриптом.

### 1. BASE-03.02 — карта legacy не синхронизирована; контроль перечня не ловит заглушку

- **Место:** `contract-crosswalk-inventory.json` строки 3681–3760 (`legacy[].cases`: `discovery в registry` у `display-settings`, `mobile-keyboard-layout`, `drive-project-open`, `editor-entry`, `event-page`; поля `retirementRoute` нет; `capturedAt` 2026-12-19T19:57:36.871Z, sha256 `1857df73…62d6`); `contract-crosswalk.md` строки 26–32; `generate-inventory-crosswalk.mjs` строки 105–108 (копирует `registry.legacyOutsidePilot`, но карта не пересобрана после правки collector). `verify-baseline-consumers-control.mjs` строки 12–14 (`legacyHasTitles` = непустой `cases`); симуляция `cases: ["discovery в registry"]` даёт тот же `true`. Сохранённый `verify-baseline-consumers-control.json` содержит `inspectSectionsWorkConsumers` и не содержит `inspectSectionsWorkTimingStands` / `inspectSectionsWorkTestAssertions`, которые пишет текущий скрипт (строки 16–25). Для сравнения: `discovery-registry.json` строки 162–247 и `baseline-special-consumers.json` строки 132–231 уже содержат фактические имена и `retirementRoute`. Evidence rev.03 утверждает «без заглушки „registry titles“» и «ui/check 3 пункта», тогда как у `ui/tests/check.mjs` один кейс `каталог: структура, axe, модуль`.
- **Основание:** проверка BASE-03.02: для оставшихся legacy указан маршрут снятия; родитель 0001 требует набор кейсов. Результат шага — карта замен и перечень legacy-потребителей. Контрольное удаление строки идёт по `contract-crosswalk-inventory.json`. Ревью 01 запретило заглушку `discovery в registry`. Ревью 02 закрывало перечень по registry/evidence, но текущая методика добавила карту и контроль `legacyHasTitles`, которые оставляют заглушку зелёной. Задание TESTS: для каждого ID нужен контроль, который обнаруживает ошибку. Сохранённый JSON не подтверждает прогон текущего `verify-baseline-consumers-control.mjs`.
- **Первый шаг:** пересобрать карту текущим `generate-inventory-crosswalk.mjs` после актуального `collect-discovery.mjs`, чтобы `legacy[].cases` и `retirementRoute` совпали с registry; обновить `contract-crosswalk.md`. В `verify-baseline-consumers-control.mjs` (или отдельной проверке карты) краснеть, если `cases` содержит `discovery в registry` / `registry titles` либо список не совпадает с `files[]` registry; требовать `retirementRoute`. Переснять `verify-baseline-consumers-control.json` текущим скриптом. Поправить evidence: перечень ui/check — фактические пункты, не «3 пункта», если в registry один кейс.
- **Проверка:** в карте и `contract-crosswalk.md` у пяти browser-legacy те же имена, что в `discovery-registry.json` → `files[]`; у шести legacy есть `retirementRoute`; подстановка `discovery в registry` краснит контроль перечня; JSON контроля содержит поля текущего скрипта; gap-control двух стендов по-прежнему краснеет на удалении строки; `inspect-sections-baseline.mjs` остаётся в `performanceStands`.

## Рекомендации

- `verify-inventory-crosswalk-control.mjs` по-прежнему не делает независимый join к executable и inventory; независимая сверка это закрыла.
- Заголовок карты `assignedCount: 153` лучше явно отделить от 151 assigned + 2 consumer.
- Верхний hash `discovery-repro.json` (`0d43a1ba…98f4`) не совпадает с текущим working registry (`a0acdfe6…feb5`); контроль имён опирается на isolated и это согласовано, host-поле лучше пометить как историческое.
- `runner.preloadFlags` содержит `viewport 768x1024 default context`; в `playwright-test-setup.mjs` копии viewport не задаётся.
- `incremental-project-timing.mjs` читает `inspectSectionsWorkCount` и входит в стенды, но без `owner` / `retirementRoute` / `selectorsAndCounters`, в отличие от `inspect-sections-baseline.mjs`.

## Итог

**CHANGES_REQUIRED.** Isolated repro текущего collector совпал с registry 1143, формула 1146→1160, file+title 1160/1160, карта 239/151/86/2 и gap-control двух стендов держатся, `inspect-sections-baseline.mjs` учтён, в registry/special-consumers имена legacy фактические. Утвердить TESTS нельзя: хвост карты и `contract-crosswalk.md` сохраняют заглушку `discovery в registry` без маршрута снятия, контроль `legacyHasTitles` эту заглушку пропускает, сохранённый JSON consumers не соответствует текущему скрипту.

Перечень для IMPLEMENTATION в этой сводке не утверждается.

Лимит TESTS 3/3 исчерпан. Следующее ревью этого этапа не назначается.
