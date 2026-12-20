CHANGES_REQUIRED `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0200-tests-01.md`

# Grok: TESTS 01 — 0023/0001/0200

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0200-discovery-crosswalk.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 01
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущая сводка этого этапа:** нет (первое ревью TESTS 0200). После самостоятельной проверки открыта [grok-0000-tests-05.md](./grok-0000-tests-05.md) только по BASE-01.02 / BASE-03.01 / BASE-03.02.
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`, `isolatedTreeSha256` `608b2d85d86a5f12b7dcfb973d78f0eddd8824d55bf6aef57b57ed760d4843b2`. Evidence `0200-tests-evidence.md` sha256 `f5e350d8…b0df`. Контроли: `verify-discovery-name-control.json` (`capturedAt` 2026-12-19T23:57:22.316Z, sha256 `8f9cf3e2…88f7`), `verify-crosswalk-gap-control.json` (23:57:22.668Z, `119827da…95d2`), `verify-inventory-crosswalk-control.json` (23:58:14.170Z, `4fa5f1ea…ee15`). Карта `contract-crosswalk-inventory.json` (`capturedAt` 2026-12-19T19:57:36.871Z, sha256 `1857df73…62d6`). Registry sha256 `f55c0456…63c8`, executable `2e4e4be9…ee28`, delta `b263e169…85a3`, inventory `5c7c5d94…3bfa`.
- **Область diff:** артефакты TESTS шага 0200 в host `media/`: `0200-tests-evidence.md` rev.01, повтор JSON двух контролей, новый `verify-inventory-crosswalk-control.mjs` / `.json`, bak-копии прежних JSON. Переиспользованы discovery JSON, карта, реестр, журнал full 0100, `targeted-browser-list.txt`. Продуктовые тесты не добавлялись. `test` / `test:full` в этом ревью не запускались. Контрольные скрипты, которые перезаписывают JSON, повторно не запускались. Сверка журнала, registry, карты, matcher и потребителей выполнена read-only.

На TESTS шаг обязан сверить исходные доказательства и предъявить методику с положительным и отрицательным контролем по BASE-01.02, BASE-03.01 и BASE-03.02. Полный прогон не требуется. GREEN реализации в этот перечень не входит.

## Полная проверка текущей версии

### BASE-01.02 — статика ↔ исполнение ↔ repro; пропуск имени

| Поле | Содержание |
|---|---|
| Утверждение | Каждое расхождение объяснено на уровне файла и имени. Нет потерянных или дважды вызванных наборов. Два чтения discovery согласованы. Контроль с пропущенным именем выявлен. Учтены скобки, параметризация и skip. |
| Что ловит | Потерянный или повторно вызванный набор, необъяснённый pass, ложный GREEN при расхождении repro, пропуск имени в registry. |
| Источник | `discovery-registry.json`, `discovery-registry-isolated-snapshot.json`, `discovery-repro.json`, `discovery-repro-isolated.json`, `discovery-executable.json`, `discovery-delta.md`, `discovery-alignment.mjs`, `verify-discovery-name-control.mjs` / `.json`, журнал `isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/test-full-isolated-final.log`. |
| Команда контроля | `docker run … f-logic-dev:1.56.1 node …/verify-discovery-name-control.mjs` |
| Факт JSON | `fullAligned: true`, `detectsOmitted: true`, `reproMatch: true`, `passCount: 1160`, `registryTitleCount: 1146`, `runtimeOnlyExplainedCount: 23`, `baselineGapCount: 0`, `omittedRegistryTitle`: `образец покрытия исполняется`, `gapsAfterRegistryOmitCount: 1`. Bak до повтора 0200 совпадает по этим полям. |
| Независимая сверка | Журнал full: 1160 строк `✔`, `ℹ pass 1160`, `fail 0`, `skipped 0`. JSON executable совпадает с журналом по порядку заголовков. Registry и isolated registry равны без `capturedAt`; оба сняты с `baselineRoot` копии, 156 файлов, 1146 кейсов, `skippedCases: 0`. `discovery-repro-isolated.json`: `reproMatch: true`, hash `548130e7…078f`. Имя `parseConfiguration("/*") сообщает незакрытый комментарий` есть в registry и в журнале. Шесть шаблонов `${…}` раскрываются в 23 runtime-имени. |
| Отрицательный контроль | Скрипт убирает одно registry-имя, которое есть среди pass, и требует роста числа необъяснённых executable-пробелов. На принятом JSON это срабатывает. |
| Итог ID на TESTS | Контроль пропуска имени и повтор isolated discovery есть. Объяснение дельты 1146↔1160 и проверка потерянных/дважды вызванных наборов на уровне файла не закрыты — блокеры 1 и 2. |

Разбор дельты по текущим артефактам, которого нет в `discovery-delta.md` и evidence:

- В 1146 входят три ложных кейса из `test/unit/editor/event-editing.test.mjs`: `an  b` (строки 149 и 152, `/[{}]/.test(\`a\\n  b\`)`) и `aa` (строка 155, `/a{2}/.test('aa')`). Collector ловит `\btest\s*\(` и принимает `RegExp.prototype.test`.
- `discovery-executable.json` → `onlyInStaticNotInFull` перечисляет шесть шаблонов и уникальные `aa`, `an  b`. Delta-файл и evidence объясняют только 23 runtime-имени.
- После вычета трёх ложных объявлений: `1146 − 3 − 6 + 23 = 1160`. Это согласует числа, но в методике шага этой формулы нет.
- Заголовок `пробел перед переносимой скобкой не требует второго форматирования` встречается дважды в registry и дважды в журнале: `test/browser/event-page.test.mjs:955` и `test/browser/events-editor-ui.test.mjs:602`. Spec-лог файлов не содержит; executable JSON хранит только `title`.
- `registryCoversExecutableTitle` для PAINT-01 требует, чтобы шаблон содержал фазу `start|middle|end`. Шаблон в registry: `PAINT-01 ${label} ${place}: локальная правка ограничена окном`. Независимый вызов matcher для `PAINT-01 ~500 start: …` даёт `false`. Без whitelist из delta остаётся 21 необъяснённый runtime-заголовок, из них 6 — PAINT-01. Evidence утверждает обратное.

`verify-discovery-name-control.mjs` читает `repro.reproMatch` из верхнего уровня `discovery-repro.json` (host hash `0d43a1ba…98f4`), а не из `discovery-repro-isolated.json`. Isolated repro при этом тоже `true`, registry совпадает с копией. Для шага источник repro всё равно должен быть isolated.

Контроль не сравнивает кратность имён, не смотрит `onlyInStaticNotInFull` и не привязывает pass к файлу. Потеря одного из двух одноимённых кейсов сохранит `fullAligned: true`.

### BASE-03.01 — карта реестра ↔ кейсы

| Поле | Содержание |
|---|---|
| Утверждение | У каждой строки есть файл, имя, уровень, режим, свойство, владелец и судьба. Каждое исходное утверждение сопоставлено с исполняемым кейсом и задачей переноса. Сценарии вне пилота объяснены отдельно. |
| Что ловит | Потерянная строка карты, пустые поля, assigned без исполняемого pass, неверное сопоставление имени. |
| Источник | `pilot-test-inventory.md`, `generate-inventory-crosswalk.mjs`, `contract-crosswalk-inventory.json`, `contract-crosswalk.md`, `verify-inventory-crosswalk-control.mjs` / `.json`. |
| Команда контроля | `node …/verify-inventory-crosswalk-control.mjs` (host; evidence так и записала). |
| Факт JSON | `rowCount: 239`, `assignedCount: 151`, `outsidePilotCount: 86`, `consumerCount: 2`, `incompleteRowCount: 0`, `assignedNotInTestFullCount: 0`, `fullComplete: true`, `detectsPrunedRow: true`, снятая строка `BG-01: лёгкий ввод без inspectSectionsWork и recalc`. |
| Независимая сверка | В inventory 237 именованных кейсов: 151 assigned, 86 outside. Плюс две стендовые строки. Заголовок JSON `assignedCount: 153` считает assigned+consumer; контроль считает их раздельно и это согласовано с заданием. У всех 237 именных строк `inventoryCase` совпадает с `staticTitle` и `executableTitle`, каждый заголовок есть среди 1160 pass. `inTestFullPass: false` только у двух стендов. TrainZero → 0010. У outside заполнены `fate: "Вне пилота"` и `property`/`route`. |
| Отрицательный контроль | In-memory удаление одной assigned-строки с `inTestFullPass` ломает `rowComplete` из‑за `rows.length === 239`. |
| Итог ID на TESTS | Состав карты и обязательные поля на текущих артефактах сходятся с реестром и журналом. Контроль полноты опирается на флаг `inTestFullPass` внутри той же карты и не читает inventory/executable — рекомендация, не отдельный блокер при независимой сверке. |

Ограничение generate: спецстроки inventory с несколькими ссылками и пути `ui/` / `dev/` в 239 строк не попали. Для BASE-03.01 задание фиксирует 239 = 237 + 2 стенда; эти потребители относятся к BASE-03.02.

### BASE-03.02 — потребители стендов / preload / hooks / селекторов / счётчиков

| Поле | Содержание |
|---|---|
| Утверждение | Потребители селекторов, обоих стендов, preload, hooks и счётчиков проверены по коду и реестру. Нет неучтённых потребителей. Контрольное удаление строки из копии карты выявляет конкретный пробел. Для оставшихся legacy указан маршрут снятия. |
| Что ловит | Неучтённый стенд или helper, ложный GREEN при полной карте без consumer, legacy без маршрута. |
| Источник | `discovery-registry.json` (`performanceStands`, `legacyOutsidePilot`, `runner.preloadFlags`, `selectorMarkers`, `hooks`), `verify-crosswalk-gap-control.mjs` / `.json`, `pilot-test-inventory.md`, `targeted-browser-list.txt`, код стендов в копии. |
| Команда контроля | `docker run … node …/verify-crosswalk-gap-control.mjs` |
| Факт JSON | `detectsGap: true`, `fullHasConsumer: true`, `rowCount: 239`, `consumerFile`: `test/browser/performance/editor-timing/topology-debounce-timing.mjs`, снятая строка `topology-debounce-timing.mjs`. |
| Независимая сверка | Targeted list: 35 путей, совпадает с 35 секциями `### test/browser/*` inventory. Оба стенда inventory есть в карте как `consumer`. Registry: 6 `performanceStands`, preload `__configAnalysisNoWorker=true`, `__topologyDebounceMs=0`, viewport 768×1024. 32 файла с `selectorMarkers`; browser-файлы из этого списка входят в inventory. `fastAnalysisLocal: true` у 9 файлов, `topologyPlanner: true` у 5: BG, combinator-run-index, configure-page, incremental-editor-paint, shared-run-cleanup. Legacy: 6 файлов с `owner` и `route`. |
| Отрицательный контроль | Удаление строки `topology-debounce-timing.mjs` из копии `rows` даёт `detectsGap`. |
| Итог ID на TESTS | Контроль одного стенда есть. Перечень потребителей по критерию и маршруты снятия legacy в методике шага не предъявлены — блокер 3. |

Код стендов в копии подтверждает потребителей, которых registry.files не сканирует (это не `*.test.mjs`): `topology-debounce-timing.mjs` читает `__topologyPlanner.pendingRevision` и `#live-signals [data-signal-body] .fl-network-block`; `paired-project-input-timing.mjs` использует `#live-signals details.fl-network-block__links` и `__signal`. Inventory держит их в таблице особых потребителей вместе с `ui/tests/check.mjs`, preload/hooks и `dev/run-targeted-browser.mjs`. Evidence BASE-03.02 сводит потребителей к 6 стендам, трём preload-флагам и 35 targeted-файлам.

`legacyOutsidePilot.route` — текущий запуск (`test:full`, отдельный Docker каталога), не маршрут снятия. У пяти browser-legacy поле `cases` = `["discovery в registry"]`; фактические имена лежат в `staticCases` карты, evidence на них не ссылается как на перечень снятия.

## Согласованность TESTS

Противоположных ожиданий при одинаковых входах нет.

- Контроль имён требует `fullAligned` и рост пробелов после пропуска registry-имени. Карта требует 151 assigned с `inTestFullPass`. Это разные слои: discovery сверяет все 1160 pass, карта — 237 inventory-кейсов.
- Рабочий Worker/debounce BASE-02 и preload `test:full` (no-worker, 0 мс) — разные режимы.
- Стенд `topology-debounce-timing.mjs` не входит в 1160; его отсутствие в `inTestFullPass` согласовано с `performanceStands.inTestFull: false`.
- Совместимый дубль заголовка в `event-page` и `events-editor-ui` не конфликтует по ожиданию pass, но ломает title-only сверку файлов.

Конфликтов, которые сами по себе блокировали бы PASS, нет. Блокируют пробелы методики и необъяснённые расхождения.

## Сверка с grok-0000-tests-05

Сводка 05 закрыла BASE-01.02 / BASE-03.01 / BASE-03.02 для корня по JSON: `fullAligned` + `detectsOmitted`, 239 строк, `detectsGap: true`, с оговоркой «на TESTS достаточно». Для шага 0200 этого недостаточно.

| Пункт 05 | Судьба на текущей версии 0200 |
|---|---|
| BASE-01.02: JSON `fullAligned`, `detectsOmitted`, 1160 vs 1146, 23 runtime-имени, skip 0 | JSON повторён и совпал. Для 0200 критерий требует объяснения каждого расхождения на уровне файла и имени. Ложные `aa` / `an  b`, `onlyInStaticNotInFull`, дубль заголовка и пустой file-level журнал 05 не разбирала. Замечание остаётся открытым как блокеры 1–2. |
| BASE-03.01: 239 строк | Состав подтверждён независимо. Для 0200 добавлен контроль `verify-inventory-crosswalk-control`. Полнота полей и join к executable на текущей карте держатся. |
| BASE-03.02: `detectsGap: true`, на TESTS достаточно | Контроль одного стенда на месте. Шаг 0200 требует потребителей селекторов, обоих стендов, preload, hooks, счётчиков и маршрут снятия legacy. Это не закрыто — блокер 3. |

Других замечаний 05 по этим трём ID нет. Блокер 05 про BASE-02.06 к перечню 0200 не относится.

## Блокеры

Порядок — по причине: сначала ложный статический discovery и необъяснённая обратная дельта, затем контроль полноты наборов по файлу и имени, затем перечень потребителей BASE-03.02.

### 1. BASE-01.02 — 1146 включает ложные `test(`, обратная дельта не объяснена

- **Место:** `media/collect-discovery.mjs` строки 64–72 (`callPattern = /\btest\.(?:skip|todo)\s*\(|\btest\s*\(/g`); ложные кейсы в `discovery-registry.json` у `test/unit/editor/event-editing.test.mjs` строки 149/152/155 (`an  b`, `an  b`, `aa`); исходник копии `test/unit/editor/event-editing.test.mjs` строки 149, 152, 155. `discovery-executable.json` → `deltaExplain.onlyInStaticNotInFull` уже содержит `aa` и `an  b`. `discovery-delta.md` и `0200-tests-evidence.md` (таблица слоёв и BASE-01.02) объясняют только 23 runtime-имени. `verify-discovery-name-control.mjs` строки 25–26 считают `fullAligned` только по executable-пробелам.
- **Основание:** критерий BASE-01.02: каждое расхождение объяснено на уровне файла и имени. Сейчас `fullAligned: true` при необъяснённых статических именах. Число 1146 нельзя читать как число объявлений `test(`.
- **Первый шаг:** исключить вызовы `.test(` / не-`node:test` либо явно классифицировать три ложных кейса как расхождение collector с файлом и строкой. В delta и evidence записать обе стороны: 23 runtime-имени, 6 шаблонов, 3 ложных статических имени, формулу `1146 − 3 − 6 + 23 = 1160`. Контроль должен краснеть, если `onlyInStaticNotInFull` содержит имя без объяснения.
- **Проверка:** повтор `verify-discovery-name-control.mjs` после правки; в JSON или delta есть файл+имя для `aa` / `an  b` и шести шаблонов; `baselineGapCount` по-прежнему учитывает только настоящие необъяснённые pass; контрольный пропуск настоящего registry-имени всё ещё даёт `detectsOmitted: true`.

### 2. BASE-01.02 — сверка только по title; потерянный набор и PAINT-01 matcher не ловятся

- **Место:** `collect-executable-discovery.mjs` строки 11–33 (из spec-лога берётся только title); журнал `test-full-isolated-final.log` без путей файлов; `discovery-alignment.mjs` строки 33–38 (PAINT-01 matcher требует фазу в шаблоне); `verify-discovery-name-control.mjs` строки 18–26 и 54 (`loadDiscoveryAlignmentInputs` → `discovery-repro.json`, не isolated). Дубль заголовка: `event-page.test.mjs:955` и `events-editor-ui.test.mjs:602`, в журнале строки 165 и 189.
- **Основание:** критерий требует уровень файла и имени и отсутствие потерянных или дважды вызванных наборов. Title-only множество скрывает пропажу одного из двух одноимённых кейсов. Evidence ошибочно утверждает, что PAINT-01 runtime-имена покрывает `registryCoversExecutableTitle`. Контроль repro смотрит host-чтение, шаг требует `discovery-repro-isolated.json`.
- **Первый шаг:** привязать каждый pass к файлу (порядок файлов `test:full` + registry, либо иной воспроизводимый ключ файл+имя+кратность). Сверять кратность, не уникальные title. Исправить PAINT-01 matcher под фактический шаблон `${label} ${place}` либо перестать утверждать покрытие matcher. В контроле читать `discovery-repro-isolated.reproMatch`. Добавить отрицательный контроль: убрать один из двух одноимённых pass или один статический файл — контроль должен обнаружить пробел.
- **Проверка:** для дубля в отчёте два файла и две строки журнала; исчезновение одного из них даёт RED; PAINT-01 без whitelist покрывается шаблоном либо явно остаётся в объяснённом runtime-списке с рабочей проверкой; JSON контроля содержит isolated `reproMatch`.

### 3. BASE-03.02 — нет перечня потребителей селекторов, hooks, счётчиков и маршрута снятия legacy

- **Место:** `0200-tests-evidence.md` секция BASE-03.02 (строки 73–84): утверждение сужено до performance-стендов, preload и legacy; сводка — 6 стендов, 3 preload-флага, 35 targeted-файлов. `verify-crosswalk-gap-control.mjs` проверяет только `topology-debounce-timing.mjs`. `collect-discovery.mjs` сканирует лишь `*.test.mjs`, стенды `.mjs` в `files[]` не попадают. `legacyOutsidePilot` задаёт `route: "test:full"` / «отдельный Docker каталог». Таблица особых потребителей inventory строки 11–16 не разобрана в evidence как обязательный перечень.
- **Основание:** проверка шага BASE-03.02: «Проверить потребителей селекторов, обоих стендов, preload, hooks и счётчиков по коду и реестру. Нет неучтённых потребителей. … Для оставшихся legacy указан маршрут снятия». Контроль одного стенда не показывает отсутствие других неучтённых потребителей. Текущий `route` — маршрут запуска, не снятия.
- **Первый шаг:** в методике и evidence перечислить: оба стенда inventory и их селекторы/счётчики по коду копии; preload `playwright-test-setup.mjs` и `fast-analysis-hooks.mjs`; файлы с `selectorMarkers` / `fastAnalysisLocal` / `topologyPlanner`; `ui/tests/check.mjs` и `dev/run-targeted-browser.mjs`. Для каждого — владелец и судьба из inventory или registry. Для шести legacy указать маршрут снятия (или явное основание «маршрут сохраняется до задачи X») и фактический список кейсов. Второй отрицательный контроль: удалить из копии карты строку `paired-project-input-timing.mjs` либо иного реального потребителя и показать конкретный пробел.
- **Проверка:** evidence содержит таблицу потребителей с путём в коде/registry; удаление второй стендовой строки краснит контроль; у каждого legacy есть маршрут снятия и имена кейсов, не заглушка `discovery в registry`.

## Рекомендации

- `verify-inventory-crosswalk-control.mjs` проверять `inTestFullPass` независимым join к `discovery-executable.json` и к строкам `pilot-test-inventory.md`, не только флагом карты. Сейчас независимая сверка это закрыла, контроль сам — нет.
- Запускать inventory-контроль той же Docker-командой, что и два других контроля шага.
- `generate-inventory-crosswalk.mjs` не разбирает спецстроки с несколькими ссылками; для BASE-03.02 эти потребители всё равно должны быть в перечне, даже если карта остаётся 239 строк.
- `tests-id-map.md` для BASE-03.01 уже указывает новый контроль; после правок синхронизировать формулировки RED.
- `verify-discovery-repro.mjs` пишет в `discovery-registry.json` с host `BASELINE_ROOT` по умолчанию. Повтор host repro не должен затирать registry копии без явной пометки.

## Итог

**CHANGES_REQUIRED.** Карта 239 строк, 35 targeted-путей, skip 0, скобки в `parseConfiguration("/*")`, isolated repro и контроли пропуска имени / строки стенда на JSON зелёные. Утвердить TESTS нельзя: статический discovery считает три `.test(` регулярных выражений, обратная дельта не объяснена, сверка идёт по title без файла, PAINT-01 matcher не покрывает runtime-имена, перечень BASE-03.02 не включает селекторы, hooks, счётчики и маршрут снятия legacy.

Перечень для IMPLEMENTATION в этой сводке не утверждается.

Следующий шаг Composer: закрыть блокеры 1 → 2 → 3, обновить delta/evidence/контроли, повторить только затронутые контроли, не запускать `test:full`.
