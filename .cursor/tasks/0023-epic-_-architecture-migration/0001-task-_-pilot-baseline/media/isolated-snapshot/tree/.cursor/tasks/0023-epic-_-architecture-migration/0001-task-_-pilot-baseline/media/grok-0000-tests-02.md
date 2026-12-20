# Grok: TESTS 02 — 0023/0001

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 02
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущая сводка:** [grok-0000-tests-01.md](./grok-0000-tests-01.md) (`CHANGES_REQUIRED`)
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`; control `baseline-performance-protocol-control.json` (`capturedAt` 2026-12-19T20:21:29.045Z); verify `baseline-protocol-verify.json` (`capturedAt` 2026-12-19T20:21:29.082Z, `controlGreen.pass: true`); probe `worker-mode-probe.json` (`capturedAt` 2026-12-19T20:20:24.999Z).
- **Область diff:** fix-up методики и контролей в `media/` после ревью 01: `baseline-performance-protocol.mjs`, `baseline-protocol-dom.mjs`, `baseline-protocol-validation.mjs`, `baseline-protocol-verify.mjs`, `worker-mode-probe.mjs`, контроли BASE-01/03, `generate-inventory-crosswalk.mjs`, `contract-crosswalk-inventory.json`, `verification.md`, `tests-id-map.md`, `protocol.md`, control/verify/probe JSON, синхронизация тех же файлов в `isolated-snapshot/tree/.../media/`. Продуктовый код и старые implementation-сводки не проверялись как diff. Хеши host `media/` и копии для 10 файлов методики совпали.

Fix-up закрыл часть блокеров 01: scale больше не подставляет сеть, Worker смотрят через `host.active`, порт на control даёт `red_1→red_2` и связь, карта 151+86 на месте, байты методики в копии совпадают с host. `controlGreen.pass: true` этого не закрывает: verify не смотрит видимость раскрытия сигнала, credit-цикл не отбрасывает невалидный повтор, targeted run 1 по-прежнему не подтверждён логом.

## Судьба замечаний ревью 01

| # | Блокер 01 | Статус |
|---|---|---|
| 1 | BASE-02.03 scale без видимого канала | Закрыт с ограничением. Fallback снят, ключи только из DOM (`networkKeyCount: 1000`, `domKeysOnly: true`), тик `0→1`, `changedNetworks: ["green_1000"]`, `portValueAfter: "9999"`. `portValueBefore: null`: до шага у `green_1000` нет `signal-A` (константа даёт `signal-B`). Журнал не сохраняет `valuesSnapshot`. |
| 2 | BASE-02.05 нет живой отбраковки | Не закрыт. Появились четыре `invalidRepeatRuns`, но `two-channels-changed` собран подстановкой, `missing-port` не ждёт публикацию, credit-цикл не читает `valid`. |
| 3 | BASE-02.04 порт/пробел/debounce | Частично. Порт на 390/1440 × 0/1000: разные значения, revision 1→2, `acceptedLinkOnRed2`, `publicationWaitMs` ≈1040/40. Пробел сравнивает только имена сетей; `handlerMs` пробела включает ожидание публикации. |
| 4 | BASE-02.01 лог не доказывает Worker | Закрыт с ограничением. Production: `workerCreated/workerActive: true`, revision 1=1, debounce 1000. Preload: `workerCreated: false`. Probe вызывает `checkSection`, рабочий путь порта — `inspectProject`. |
| 5 | Копия со старым скриптом | Закрыт. Хеш `baseline-performance-protocol.mjs` host=copy `eb11d30e3200…`; совпали fixtures/verify/validation/dom/probe/контроли. Control шёл с `runContext: host-working-tree` на тех же байтах. |
| 6 | BASE-02.07 серии | Не закрыт. `targeted-run1.log` по-прежнему одна строка BG-01; в JSON серий нет Chromium/контекстов и `docker ps`. |
| 7 | Контроли 01.01/01.02/03.02 | Частично. 03.02 теперь ищет реального потребителя стенда. 01.01 проверяет наличие dirty-файлов в копии, без повторного хеширования. 01.02 GREEN при 23 именах журнала вне registry. |
| 8 | BASE-03.01 неполная карта | Закрыт. 151 `assigned` + 86 `outside` + 2 `consumer`; у строк есть `file`/`level`/`mode`/`property`/`owner`/`fate`; 151 assigned все `inTestFullPass: true`. |

## Покрытие по ID

| ID | Утверждение проверки | Что ловит | Факт на TESTS 02 |
|---|---|---|---|
| BASE-01.01 | Манифест совпадает с HEAD, dirty 0020/PAINT/BG, хешами копии и средой; пропуск dirty-файла в контрольной копии обнаружен | Потерянный вход снимка | Частично. Манифест и HEAD на месте; 77 dirtyFocusPaths есть в `isolated-snapshot/tree`. Контроль сравнивает наличие путей, не sha256 копии с манифестом. Повторного хеширования копии нет. |
| BASE-01.02 | Два чтения discovery совпадают с журналом, включая скобки, параметризацию и skip; пропущенное имя выявлено | Потерянный или двойной набор | Не закрыт. `discovery-repro.json` `reproMatch: true`; delta 1146 vs 1160 объясняет 23 runtime-имени. Контроль ставит `pass = detectsMissing && reproMatch` и не требует `fullAligned`. На полной карте 23 pass-имени журнала уже отсутствуют в registry (`PAINT-01 ~4800 end…` нет в registry, шаблон `PAINT-01 ${label}` есть). Пропуск `passes[0]` находится, но полная сверка имён не является условием GREEN. |
| BASE-01.03 | Unit/browser/c8 пишут в копию; хост не меняется | Запись вне копии | Частично, переиспользование. Unit 844, `hostLcovUnchanged: true`, c8 в копии. Снимка путей browser/исторических media до и после нет. На TESTS допустимо ограничение после закрытия блокеров ниже. |
| BASE-02.01 | Рабочий Chromium: Worker, запрос и ответ одной ревизии, таймер 1000 мс; отдельно legacy без Worker | Ложный Worker | В основном есть. Probe и `workerProduction` control: production Worker активен, revision совпала, 1000 мс; preload без Worker. Probe не меняет порт и не вызывает `inspectProject`. |
| BASE-02.02 | 390 и 1440: 10/10, оба раскрытия видимы, ключи и время до кадра; нет контрола → невалидный повтор | Пустой состав, скрытое раскрытие | Не закрыт. Состав 10/10, `green_1`, `signal-A`, `expandLinksMs.listVisible: true`. `expandSignalMs.ok: true` при `listVisible: false` на обеих ширинах. Verify смотрит только `ok`. Селектор ищет потомка `.fl-live-signals__row` внутри `details`, который сам является этой строкой; раскрытый список источников — `.fl-live-signals__sources`. |
| BASE-02.03 | 1000 ключей, тик, ровно один канал, MO до клика и применения, фактический DOM | Ложный масштаб | В основном есть на control. 1000 DOM-ключей, `9999` после шага, один `green_1000`, fallback выключен. Нет сохранённого сравнения значений по всем ключам. |
| BASE-02.04 | Порт и пробел, 1000 и 0 мс, обе ширины; связь / прежний граф; ввод, debounce, публикация раздельно | Пауза вместо готовности, пробел с новым графом | Частично. Четыре port-журнала годные. Четыре space-журнала: digest = `"red_1"` до и после, без ключей связей. `validateSpaceJournal` не требует неизменности рёбер и не отделяет debounce. |
| BASE-02.05 | Живые контроли: нет порта, тик не менялся, 0 или 2 канала; ошибочный повтор исключён; видны клик и тайм-аут | Зачёт невалидного повтора | Не закрыт. Четыре записи с `valid: false`. `two-channels-changed` подставляет тик `0→1` и сети без измерения. `missing-port` передаёт в валидатор заранее заданные `revisionAfter: 1` и `acceptedLinkOnRed2: false`. Credit-цикл пишет sample без проверки `scaleValidation`/`portValidation`/`compositionOk`. Отдельных проб клика и тайм-аута нет. |
| BASE-02.06 | ≥30 валидных повторов, статистика | Короткая выборка | На TESTS — методика. Запускать 30 повторов нельзя, пока скрипт не отбраковывает повторы. Scale в credit-режиме даже не копит выборку времени, только journal первого повтора. |
| BASE-02.07 | 3× targeted и full: состав, код, wall, Chromium/контексты; без пересечений | Смешение нагрузки | Не закрыт. Full 3×1160 и targeted run 2/3 (`pass 161`) читаются. Run 1 лог повреждён, в JSON `integrity: damaged`. Счётчиков Chromium/контекстов нет. `concurrencyNote` по-прежнему говорит, что параллельные контейнеры не логировались. |
| BASE-03.01 | Файл, имя, уровень, режим, свойство, владелец, судьба; вне пилота отдельно | Потерянная строка | Закрыт на TESTS. 237 строк inventory + 2 потребителя стендов. |
| BASE-03.02 | Потребители селекторов, стендов, preload, hooks, счётчиков; удаление строки карты выявляет пробел | Неучтённый потребитель | В основном есть. Контроль удаляет строку `topology-debounce-timing.mjs` и требует пробел на полной карте без удаления. Registry по-прежнему содержит стенды и legacy-маршруты. |

Обязательный перечень TESTS: BASE-01.01–03, BASE-02.01–07, BASE-03.01–02. GREEN условия этапа не выполнены: BASE-02.02 не доказал видимость раскрытия сигнала, BASE-02.05 не даёт живую отбраковку в выборке, BASE-02.07 не подтверждает targeted run 1, BASE-01.02 контроль не требует полной сверки имён.

## Согласованность с действующими тестами

Конфликтующих ожиданий при одинаковых условиях не найдено.

- Рабочий профиль протокола (Worker, debounce 1000, 390/1440) и `test:full` / targeted (preload `__configAnalysisNoWorker=true`, `__topologyDebounceMs=0`, 768×1024) остаются разными режимами.
- BG-02 по-прежнему требует один recalc на валидную смену порта; протокол пишет тайминги и не задаёт иной счётчик.
- Стенд `topology-debounce-timing.mjs` и baseline-протокол — разные стенды; inventory относит замену селектора к 0010.
- Бюджет ввода 0020/0012 исключён (`excludes0020InputBudget: true`).
- Ten-by-ten 10/10 совпадает с 0020/0008.

Совместимых дублей, которые блокировали бы этап, нет.

## RED / контроль

- Старый isolated журнал остаётся RED: 17 issues в сумме isolated+host (`tick «—»`, `scale-1000-combinators`, 9 port reps). Это годный RED на устаревшую методику.
- Control заявлен GREEN, но `auditControl` пропускает `expandSignalMs.listVisible === false`, не проверяет Worker и не требует живого two-channel / missing-port наблюдения.
- `verify-discovery-name-control.mjs` может завершиться кодом 0 при `fullMissing.length === 23`.
- Control `dockerPs.error`: `spawnSync docker ENOENT` внутри контейнера. Отдельный `docker-ps-control-tests.txt` показывает два контейнера `f-logic-dev` с отладочным scale-probe (`elastic_mahavira`, `elated_antonelli`) плюс сервер приложения. Для зачётных серий такая нагрузка недопустима; на TESTS это ограничение control-прогона.

## Блокеры

Порядок — по причинам: сначала доказательство UI-повтора и отбраковка, затем серии и контроли снимка.

### 1. BASE-02.02 — раскрытие сигнала не доказано видимым

- **Место:** `media/baseline-performance-protocol.mjs` (`measureTenByTen`, `expandSignalMs`); `media/baseline-performance-protocol-control.json` (`expandSignalMs.listVisible: false` на 390 и 1440); `media/baseline-protocol-verify.mjs` (`auditControl` проверяет только `ok`).
- **Основание:** критерий требует, чтобы оба раскрытия были видимы. Журнал сам пишет `listVisible: false`, verify всё равно GREEN. В `pages/configure/network-panel.js` раскрываемый сигнал — сам `details.fl-live-signals__row`; внутри появляется `.fl-live-signals__sources`, не вторая строка `.fl-live-signals__row`.
- **Первый шаг:** после `details.open = true` проверять `details.open` и видимость списка источников (`summary` + `.fl-live-signals__sources` / `aria-expanded`); `ok` ставить только если контрол найден и раскрытие видно; verify красный при `listVisible !== true`.
- **Проверка:** новый control JSON: на 390 и 1440 `expandLinksMs.listVisible` и `expandSignalMs.listVisible` оба `true`; повтор без контрола или со скрытым списком не проходит verify.

### 2. BASE-02.05 / 02.06 — отбраковка не входит в выборку

- **Место:** `runInvalidRepeatProbes` в `baseline-performance-protocol.mjs`; credit-цикл ten-by-ten/scale/port/space; `validateInvalidRepeatEntry` проверяет только флаг `liveProbe` и `valid: false`.
- **Основание:** критерий требует живые контрольные прогоны и исключение каждого ошибочного повтора из выборки; ошибки клика и тайм-ауты должны быть видны. Сейчас two-channel повтор — подстановка в валидатор, missing-port не наблюдает публикацию, credit-цикл не отбрасывает `valid: false`. Пока так, 30 повторов запускать нельзя.
- **Первый шаг:** для missing-port дождаться фактического исхода публикации и записать revision/связь; для two-channels получить два реальных изменения DOM либо явно пометить сценарий как синтетический и добавить живой контрпример; в цикле выборки не включать повтор с `valid !== true`; добавить наблюдаемые click/timeout отказы.
- **Проверка:** четыре живых RED с измеренными полями; искусственно помеченный `valid: true` ошибочный повтор валит verify; невалидный sample не увеличивает `n` выборки.

### 3. BASE-02.04 — пробел не сравнивает рёбра графа и не разделяет интервалы

- **Место:** `measureSpaceChange` и `topologyNetworkNamesScript`; `validateSpaceJournal`; space-строки control JSON (`graphDigestBefore/After: "red_1"`, `handlerMs` 66–77 при `revisionAfter: 4`).
- **Основание:** для пробела нужен прежний граф (ключи/рёбра), отдельно ввод, фактический debounce и публикация. Имена сетей могут остаться `red_1` при смене связей. `handlerMs` включает ожидание публикации.
- **Первый шаг:** для пробела писать тот же fingerprint, что у порта (`networkNames` + `connectionKeys`); в журнал класть `inputMs`, фактический debounce и `publicationWaitMs`; verify красный, если digest связей изменился.
- **Проверка:** четыре space-записи с совпавшими ключами связей и раздельными интервалами; порт оставить как в текущем control.

### 4. BASE-02.07 — targeted run 1 и состав серий не подтверждены

- **Место:** `wall-time-isolated-series.json` (`targetedSeries[0].integrity: damaged`); `isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/targeted-run1.log` (одна строка); `wall-time-series-isolated.mjs` (нет Chromium/контекстов и `docker ps`).
- **Основание:** критерий требует состав, коды, wall time, запуски Chromium и контексты; повреждённый лог требует независимого подтверждения. Full 3× и targeted 2/3 читаются, run 1 — нет. Пересъёмку нельзя откладывать, если TESTS предъявляет эти серии как базу сравнения.
- **Первый шаг:** после `docker ps` без второго тест-контейнера переснять только targeted run 1; в JSON серий добавить интервалы, `docker ps` и счётчики запусков/контекстов; full 3× не переснимать без смены условий.
- **Проверка:** три целых targeted-лога с `pass 161`; в JSON есть интервалы, `docker ps` и счётчики; пересечений нет.

### 5. BASE-01.02 — контроль GREEN при неполной сверке имён

- **Место:** `verify-discovery-name-control.mjs` (`pass = detectsMissing && repro.reproMatch`, `fullAligned` не входит в код выхода); registry 1146 шаблонных имён vs 1160 исполненных.
- **Основание:** критерий требует сопоставить discovery с журналом и отдельно выявить пропущенное имя. 23 runtime-имени объяснены в `discovery-delta.md`, но контроль не проверяет, что каждое расхождение из этого списка, и не краснеет на полной карте без симуляции пропуска сверх уже отсутствующих имён.
- **Первый шаг:** учитывать параметризованные runtime-имена при сверке; `fullAligned` сделать обязательным; пропуск вносить в копию полного списка после этой сверки.
- **Проверка:** контроль красный, если из полной сверенной карты ничего не выкинуто и детектор всё равно видит дыру вне объяснённого delta; зелёный только когда одно имя реально убрано и найдено.

### 6. BASE-01.01 — нет повторного хеширования копии

- **Место:** `verify-snapshot-manifest-control.mjs` (`existsSync` по dirtyFocusPaths); `snapshot-manifest.json` хранит общий `contentSnapshotId`, не таблицу хешей для повторной сверки копии.
- **Основание:** критерий требует совпадения перечня, хешей значимых входов и версий среды и отдельно обнаружить пропуск dirty-файла. Наличие файла в копии не доказывает совпадение содержимого.
- **Первый шаг:** пересчитать sha256 dirty/focus файлов в `isolated-snapshot/tree` и сравнить с входами `contentSnapshotId`; контроль пропуска оставить на копии перечня без одного пути.
- **Проверка:** отчёт с числом сверенных файлов и нулём расхождений хешей; копия перечня без одного dirty-файла красная.

BASE-01.03 и BASE-02.01 можно оставить с ограничениями после закрытия блокеров выше. BASE-02.03 на control уже показывает `9999` и одну сеть; в журнал стоит добавить снимок значений по ключам. BASE-03.01 закрыт. BASE-03.02 контроль потребителя стенда достаточен для TESTS.

## Рекомендации

- Probe BASE-02.01: после открытия rail сменить порт и сопоставить revision `inspectProject`, как на рабочем пути `pages/configure/page.js`.
- `auditControl` должен проверять `workerProduction.workerCreated` и `revisionMatch`.
- Писать `docker ps` с хоста в артефакт: внутри `f-logic-dev` бинарника `docker` нет.
- Обновить `protocol.md`: там всё ещё `workerCheckLogDelta>0`.
- Перед следующим control остановить оставшиеся отладочные контейнеры scale-probe.
- В scale-журнале сохранять `valuesSnapshot` до и после, не только `changedNetworks`.

## Итог

**CHANGES_REQUIRED.** Предыдущие блокеры 1, 4, 5 и 8 в основном закрыты: scale без fallback, Worker через `host.active`, копия с теми же байтами методики, карта 151+86. Утвердить этап нельзя: BASE-02.02 зачитывает раскрытие сигнала при `listVisible: false`, BASE-02.05 не исключает невалидный повтор из выборки, пробел BASE-02.04 не сравнивает рёбра графа, targeted run 1 не подтверждён, контроли discovery и снимка не выполняют полную сверку имён и хешей.

Следующий шаг Composer: закрыть блокеры 1→6, повторить control/verify и контрпримеры, не запускать зачётные 30 повторов.
