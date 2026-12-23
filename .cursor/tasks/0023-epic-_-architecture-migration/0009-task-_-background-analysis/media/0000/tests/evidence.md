# 0009 TESTS — iter 12 launch 2, попытка 6 (после review 11)

Только тесты и фикстуры. `dev/commands.mjs` и продукт в этой попытке не менялись. IMPLEMENTATION не начинался. Preview/save/check не вызывались.

Предыдущее ревью: [grok-0000-tests-11.md](./reviews/grok-0000-tests-11.md). Единственный открытый блокер review 11 — CUT-06-PHASE. Сохранены закрытыми GATE-RERUN, EVIDENCE-DRAFT, CUT-06-MAP, CUT-06-TICK, CUT-06-WAIT, CUT-06-SPURIOUS, DRAFT-01, DRAFT-02, DRAFT-04.

## Регистрация `--list`

- [list-budget](./logs/list-budget-iter12-launch2.log): `test/performance/analysis-budget.test.mjs`
Имена и факт исполнения — по событиям настоящего запуска.

## Прогоны iter 12

| Файл / ID | Команда | Лимит | Журнал | Итог |
|---|---|---|---|---|
| CUT-06.01–03 | `./dev/f-logic --timeout 1800 test:select --file test/performance/analysis-budget.test.mjs` | 1800 с, факт ~23 с | [analysis-budget-iter12-launch2.log](./logs/analysis-budget-iter12-launch2.log) | 1 pass / 3 fail |

RUN-F7–F9, GATE-RERUN и BG-DRAFT в iter12 не перезапускались: их входы не менялись. Действительны журналы iter10. Полный `test:full` проекта не запускался. После прогона `docker ps` показал только посторонний `app`.

## Закрытие замечания review 11 (тестовая сторона)

- **CUT-06-PHASE:** эталон ищет операцию полного ключа только среди скриптов, которые штатный Worker реально разобрал. Точка без `locations` — отказ наблюдаемости. Холодный G требует `kRef≥1`; `kRef=0` эталон не принимает. Критерий 0500 фиксирует, что штатный `inspect-project` вызывает только `inspectSections` и не исполняет `wireGraphKey`. Iter12: CUT-06.01 падает на эталоне G(1) до открытия страницы — ключ не привязан, среди загруженных нет `incremental-topology.js`. Контроли в тесте: `kRef=0` на холодном H валит сверку; непривязанная точка не считается нулём; отсутствие датчика K не ноль; второй проход Worker сверх эталона валит H. Штатный Worker, обязательный `heavyMatch`, окна H/U и `M.P=1` сохранены.

Текущий RED CUT-06.01 — отказ наблюдаемости эталона на текущем штатном обработчике, не принятый нулевой ключ. После 0700 Worker должен исполнить фактическую операцию полного ключа, иначе эталон останется RED.

## CUT-06

- CUT-06.01 RED: эталон G(1) — операция полного ключа не привязана. CUT-06.02 RED: `outbound=[]`. CUT-06.03 RED: после изолированного контроля missing датчиков открытия D.

Карта: [id-results.json](./id-results.json). Это не TESTS PASS.

---

# 0009 TESTS — iter 11 launch 2, попытка 5 (после review 10)

Только тесты и фикстуры. `dev/commands.mjs` и продукт в этой попытке не менялись. IMPLEMENTATION не начинался. Preview/save/check не вызывались.

Предыдущее ревью: [grok-0000-tests-10.md](./reviews/grok-0000-tests-10.md). Единственный открытый блокер review 10 — CUT-06-PHASE. Сохранены закрытыми GATE-RERUN, EVIDENCE-DRAFT, CUT-06-MAP, CUT-06-TICK, CUT-06-WAIT, CUT-06-SPURIOUS, DRAFT-01, DRAFT-02, DRAFT-04.

## Регистрация `--list`

- [list-budget](./logs/list-budget-iter11-launch2.log): `test/performance/analysis-budget.test.mjs`
Имена и факт исполнения — по событиям настоящего запуска.

## Прогоны iter 11

| Файл / ID | Команда | Лимит | Журнал | Итог |
|---|---|---|---|---|
| CUT-06.01–03 | `./dev/f-logic --timeout 1800 test:select --file test/performance/analysis-budget.test.mjs` | 1800 с, факт ~23 с | [analysis-budget-iter11-launch2.log](./logs/analysis-budget-iter11-launch2.log) | 1 pass / 3 fail |

RUN-F7–F9, GATE-RERUN и BG-DRAFT в iter11 не перезапускались: их входы не менялись. Действительны журналы iter10. Полный `test:full` проекта не запускался. После прогона `docker ps` показал только посторонний `app`.

## Закрытие замечания review 10 (тестовая сторона)

- **CUT-06-PHASE:** `measureWorkerInspectReference` снимает `vRef`/`kRef` независимым CDP-наблюдателем штатного Worker: посещения — тело цикла `probeSectionBundles`, ключ — `wireGraphKey`, полный обход сверяется с `inspectSectionsWorkCount`. `fullGraphKeys` больше не константа 0; `sectionVisits` не берётся из `bundles.length`. Холодное H требует `W.K≥1` вместе с равенством эталону. Контроли: отсутствие датчика K не ноль; второй проход Worker сверх эталона валит H; `kRef=0` при фактическом ключе валит эталон. Штатный Worker, обязательный `assert.equal(heavyMatch.ok)`, окна H/U и `M.P=1` сохранены.

Текущий RED CUT-06.01 — продуктовый: после успешного эталона G(1) отсутствуют датчики владельцев, включая `projectSerializations@main`. Сверка холодного H с `W.K≥1` выполнится после появления датчиков 0700.

## CUT-06

- CUT-06.01 RED: missing включает `projectSerializations@main`. CUT-06.02 RED: `outbound=[]`. CUT-06.03 RED: после изолированного контроля missing датчиков открытия D.

Карта: [id-results.json](./id-results.json). Это не TESTS PASS.

---

# 0009 TESTS — iter 10 launch 2, попытка 4 (после review 9)

Только тесты и фикстуры. `dev/commands.mjs` и продукт в этой попытке не менялись. IMPLEMENTATION не начинался. Preview/save/check не вызывались.

Предыдущее ревью: [grok-0000-tests-09.md](./reviews/grok-0000-tests-09.md). Сохранены закрытыми GATE-RERUN, EVIDENCE-DRAFT, CUT-06-MAP, DRAFT-01, DRAFT-04.

## Регистрация `--list`

- [list-draft](./logs/list-draft-iter10-launch2.log): `test/integration/analysis-draft.test.mjs`
- [list-budget](./logs/list-budget-iter10-launch2.log): `test/performance/analysis-budget.test.mjs`
Имена и факт исполнения — по событиям настоящего запуска.

## Прогоны iter 10

| Файл / ID | Команда | Лимит | Журнал | Итог |
|---|---|---|---|---|
| RUN-F7–F9 | `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name 'RUN-F7 — отсутствующий и пустой E2E' --name 'RUN-F8 — первый E2E попадает в полный запуск' --name 'RUN-F9 — ошибка обхода не скрывается'` | 600 с, факт ~2 с | [runner-f7-f9-iter10-launch2.log](./logs/runner-f7-f9-iter10-launch2.log) | 1 pass / 2 fail |
| GATE-RERUN | `./dev/f-logic --timeout 1800 test:select --file test/integration/analysis-worker.test.mjs --file test/integration/analysis-ready.test.mjs --file test/browser/incremental-editor-paint.test.mjs` | 1800 с, факт ~54 с | [gate-rerun-iter10-launch2.log](./logs/gate-rerun-iter10-launch2.log) | 35/35 PASS |
| BG-DRAFT.01–05 | `./dev/f-logic --timeout 1800 test:select --file test/integration/analysis-draft.test.mjs` | 1800 с, факт ~5 с | [analysis-draft-iter10-launch2.log](./logs/analysis-draft-iter10-launch2.log) | 2 pass / 4 fail |
| CUT-06.01–03 | `./dev/f-logic --timeout 1800 test:select --file test/performance/analysis-budget.test.mjs` | 1800 с, факт ~22 с | [analysis-budget-iter10-launch2.log](./logs/analysis-budget-iter10-launch2.log) | 1 pass / 3 fail |

Полный `test:full` проекта не запускался. После прогонов `docker ps` показал только посторонний `app`.

## Закрытие замечаний review 9 (тестовая сторона)

- **CUT-06-TICK:** `projectSerializations` инициализируется `null`; gate больше не увеличивает его по `inspect-project`. 06.01/03 называют `projectSerializations@main` среди missing.
- **CUT-06-WAIT:** применение B связывает revision отправки с `viewRevision`/`sourceRevision` потребителей 0400; `includes` снят; generation/workerIndex обязательны. Текущий RED — продуктовый `outbound=[]`.
- **CUT-06-PHASE:** эталон на штатном `config-analysis-worker.js`; сверка H обязательна; `assertPhaseZeroExcept` проверяет обе стороны M/W.
- **CUT-06-SPURIOUS:** контроль на изолированной копии малого D до рабочих окон 06.03; 06.02 больше не вызывает обход. 06.03 дошёл до `requireSensors` после контроля.
- **DRAFT-02:** `r` из ревизии редактора / `check-section`; обязательны `writeAttempts` и `reportDraft`; `v` отдельно. Текущий RED .02 — продуктовый `fullTreeScans +2`.

## RUN-F7–F9

- **RUN-F7 RED** (ожидаемо до 0404): дерево без `test/e2e` — exit 1, `ENOENT`.
- **RUN-F8 GREEN.**
- **RUN-F9 RED** (ожидаемо до 0404): пустой обязательный состав exit 0.

## BG-DRAFT / CUT-06

- BG-DRAFT.05 GREEN. .01 RED `fullTreeScans +1` на 0 мс. .02 RED `fullTreeScans +2`. .03 RED владелец. .04 RED `fullTreeScans +5`, стек совпадает с текущим файлом.
- CUT-06.01 RED: missing включает `projectSerializations@main`. CUT-06.02 RED: `outbound=[]`. CUT-06.03 RED: после изолированного контроля missing датчиков открытия D.

Карта: [id-results.json](./id-results.json). Это не TESTS PASS.

---

# 0009 TESTS — iter 8 launch 2 (после review 7)

Только тесты и фикстуры. `dev/commands.mjs` и продукт не менялись. IMPLEMENTATION не начинался.

## Прогоны iter 8 (review 07 → правки TICK/MAP/WAIT/PHASE/SPURIOUS/DRAFT/GATE)

| Файл / ID | Команда | Лимит | Журнал | Итог |
|---|---|---|---|---|
| BG-DRAFT.01–05 | `./dev/f-logic --timeout 1800 test:select --file test/integration/analysis-draft.test.mjs` | 300 с, факт ~6 с | [analysis-draft-iter8-launch2.log](./logs/analysis-draft-iter8-launch2.log) | 2 pass / 4 fail |
| CUT-06.01–03 | `./dev/f-logic --timeout 1800 test:select --file test/performance/analysis-budget.test.mjs` | 1800 с, факт ~22 с | [analysis-budget-iter8-launch2.log](./logs/analysis-budget-iter8-launch2.log) | 1 pass / 3 fail |
| GATE-RERUN CUT-02.01 | `./dev/f-logic --timeout 900 test:select --file test/integration/analysis-worker.test.mjs --name 'CUT-02.01 …'` | 900 с, TERM без вывода | [gate-cut02-01-iter8-launch2.log](./logs/gate-cut02-01-iter8-launch2.log) | inconclusive |

### Закрытие замечаний review 7 (тестовая сторона)

- **CUT-06-TICK:** из `transport-gate.mjs` убраны `__flAnalysisBudgetWorkerMetrics` и bump по inbound; `readBudgetSensors` читает `configurationCheckCount`, `fullGraphKeys` как `null` если нет hosted.
- **CUT-06-MAP:** карта main выровнена с draft-читателем.
- **CUT-06-WAIT:** `waitForLocalCheckApplied` — id/generation/revision ответа + сдвиг `c1`, без `readAcceptedRevision===editor revision`.
- **CUT-06-PHASE:** снимки O/L/WL/Q/U по именам фаз; `assertColdOpenSerialization` требует `M.P=1`.
- **CUT-06-SPURIOUS:** `assertSpuriousPassDetected(page)` — реальный `inspectSections` в браузере.
- **DRAFT-01:** `assertMainFullTreeScansUnchanged` на 0/399/400/999/1000 (пробел и порт).
- **DRAFT-02:** workbench hook + `assertStoredRevisionMatches(stored, revisionAfterInput)`.
- **DRAFT-04:** noWorker pagehide → reload без seed; основная ветка RED `fullTreeScans +5`.

Детали по ID: [id-results.json](./id-results.json).

---

# 0009 TESTS — iter 7 launch 2 (после review 6)

Только тесты и фикстуры. `dev/commands.mjs` не менялся. `manifest.json` не создавался. IMPLEMENTATION не начинался.

Предыдущее ревью: [grok-0000-tests-06.md](./reviews/grok-0000-tests-06.md). Старые preview `551104a4…` / `85618e24…` не действующий манифест.

## Регистрация `--list`

[--list iter7](./logs/list-iter7.log): файлы `runner-acceptance`, `analysis-draft`, `analysis-budget` в выборке. Имена и факт исполнения — по событиям запуска, не по `--list`.

## Прогоны iter 7

| Файл / ID | Команда | Лимит | Журнал | Итог |
|---|---|---|---|---|
| RUN-F7–F9 | `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name 'RUN-F7 — отсутствующий и пустой E2E' --name 'RUN-F8 — первый E2E попадает в полный запуск' --name 'RUN-F9 — ошибка обхода не скрывается'` | 600 с, факт ~2.4 с | [runner-f7-f9-iter7-launch2.log](./logs/runner-f7-f9-iter7-launch2.log) | 1 pass / 2 fail |
| BG-DRAFT.01–05 | `./dev/f-logic --timeout 1800 test:select --file test/integration/analysis-draft.test.mjs` (+ `--list` [list-draft](./logs/list-draft-iter7-launch2.log)) | 1800 с, факт ~5.0 с | [analysis-draft-iter7-launch2.log](./logs/analysis-draft-iter7-launch2.log) | 2 pass / 4 fail |
| CUT-06.01–03 | `./dev/f-logic --timeout 1800 test:select --file test/performance/analysis-budget.test.mjs` (+ `--list` [list-budget](./logs/list-budget-iter7-launch2.log)) | 1800 с, факт ~143 с | [analysis-budget-iter7-launch2.log](./logs/analysis-budget-iter7-launch2.log) | 1 pass / 3 fail |

После TIMEOUT контейнер не оставался: `docker ps` показал только посторонний `app`. Полный `test:full` проекта не запускался. Дочерний `commands.mjs test:full` шёл только во временных копиях RUN-F7–F9.

## RUN-F7–F9

Эталон до вызова: U = `test/unit/run-f7-anchor.test.mjs` / «RUN-F7 — якорный unit-контроль»; E = `test/e2e/first-e2e.test.mjs` / «RUN-F8 — первый e2e в полном наборе». Сверка по событиям дочернего процесса (путь, имя, pass/fail, кратность).

- **RUN-F7 RED** (ожидаемо до 0404): дерево без `test/e2e` — exit 1, `ENOENT .../test/e2e`. Пустой `test/e2e` исполнил `{U:pass×1}`. Пункт (2) выполнен после RED (1).
- **RUN-F8 GREEN** на текущем раннере: `{U,E}` pass×1, вложенный `test/e2e/panel/first-e2e.test.mjs`, fail E с `RUN_F8_FAIL_MARKER`, после удаления E сверка называет пропавший E, служебная фикстура 0.
- **RUN-F9 RED** (ожидаемо до 0404): пустой обязательный состав exit 0; U не исполнен. Контроль пустого необязательного каталога с U — exit 0. Ветки «файл вместо test/e2e» и «нет test/unit» дошли до проверки пустого состава.

## CUT-06-WAIT и CUT-06-TICK (launch 2)

- **CUT-06-WAIT:** пробел через `setRangeText` + `InputEvent`; `waitForOutboundCheckSection` после `dispatchSince`; удержание ответа B по `id` исходящего; `waitForInboundChecked({ id })` после release. Продукт: outbound `check-section` пуст — RED ([analysis-budget-iter7-launch2.log](./logs/analysis-budget-iter7-launch2.log)).
- **CUT-06-TICK:** `assertPositiveOwnerDeltaByStream` на потоке владельца; `assertMainForbiddenStayZero` на main; `assertOwnerStreamSensorsConnected` + пассивные счётчики в `transport-gate.mjs` (Worker) и `projectSerializations` на main. CUT-06.01 RED: после порта G(1) таймаут топологии; CUT-06.03 RED: `projectSerializations=2` при открытии D (ожидалось ≤1).

Фикстуры G(N)/T(N)/D собраны из `project`/`section`/`constant` и `pub08PulseSnapshot`.

## BG-DRAFT

Стенд переведён на проект A / `.03` / `.05` из 0500. BG-DRAFT.05 GREEN. Остальные RED: .01 нет нового `inspect-project` на 1000 мс после порта; .02 `fullTreeScans +2`; .03 pending уже `red_1→s3`; .04 нет датчика `sectionVisits`.

## Регрессия

CUT-01…BG-READY и RUN-F1–F6 в этой итерации не перезапускались. Изменён `transport-gate.mjs` (добавлены поля id/revision/generation, старые читатели совместимы). Полный GREEN 0500 из 28 файлов не назначался.

## Входы манифеста (не записанный manifest.json)

28 файлов итоговой команды 0500 плюс транзитивные фикстуры и помощники. `dev/commands.mjs`, логи, статусы и очередь не входят.

См. `manifestPreview.include` в [id-results.json](./id-results.json).
