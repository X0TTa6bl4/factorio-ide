---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/simulation.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-simulation.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Управлять ручными шагами и восстановлением

[Контракт и критерии](./0000-simulation.md) · [Входы и регрессия](../0000-application.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/application/simulation.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Использовать прямой эталон [E02](../../../docs/v2/testing/cases.md) и действующие F2, S и AX-14. Дополнительно взять счётчик X=X+1 на обратной связи. Фиксировать переходы у реального Simulation, полные поля Workspace и наблюдения на callback. Seed и историю снимать у владельца по действующему входу либо в проверяемой копии с неизменёнными командами. Не добавлять их в DTO страницы.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `SS-01` | Начать с F. Удержать ответ первого step и запросить ещё один до решения | До принятия нет изменения тика по нажатию. При конкуренции busy, ровно один запуск и один commit. На t1 B=20 от Calc, playback=paused. |
| C1 | `SS-02` | Вызвать step(0), step(1.5), шаг до ready, в pending и при invalid. Снять лишние поля запроса | Ошибки формы и недоступности различимы, не создан прогон, не сделан переход. После исправления F доступна. |
| C1 | `SS-03` | В F2 после t1 выбрать East.events и сделать следующий шаг. Открыть Main | На обоих разделах t2 одного runId. Тот же seed и нет повторного запуска или анализа из-за выбора. |
| C1 | `SS-04` | На X выполнить step(3), back, step. Повторить Back до начала и за границей | Значения 3,2,3. Версии состояния строго возрастают даже при убывании tick. Сверх истории history-exhausted без сдвига. |
| C1 | `SS-05` | В S пройти t4…7, откатить и повторить при исходном seed. Проверить вложенные поля и два random на расширенном S | Ряд по EV-07 до и после Back совпадает, при t=6 остаётся только getLast. Вложенные поля, почта и обе дроби совпали в том же запуске. Лишнего конструктора нет. |
| C2 | `SS-06` | На AX-14 вызвать step(100), Back, Back и повтор неудачной части | Первый исход completed=74, tick=74, failedTick=75, error. Первый Back оставляет 74 без ошибки. Следующий 73, при двух шагах снова подтверждён только 74 и ошибка 75. |
| C2 | `SS-07` | Использовать тот же Guard с отказом на 15 вместо 75. Задержать подтверждение discard | До решения нет принятого ERR. После него отдельно 15 ERR и данные тика 14 с проверенным Source. Не выдавать будущие данные за принятые. |
| C2 | `SS-08` | По отдельности потерять SimulationWorker, EventWorker и подтверждение начатого commit | В каждом случае lost вместо обычной ошибки. Повторный Step и чтение до Reset не разрешены, поздний ответ не возвращает значения. |
| C2 | `SS-09` | После обычной паузы, ERR и lost вызвать Reset. Удержать старый ответ при следующем старте | После Reset idle, runId, tick и failedTick null. Новые запуск, seed и история, при потере восстановлена актуальная подготовка. Старый ответ не применяется. |
| C2 | `SS-10` | На текущем t1 F внести комментарий, затем заменить 10 на 12. Отдельно проверить реальный TIME из SA-09 | После комментария сохранился исходный прогон. После принятия значимого изменения новый запуск даёт B=24 вместо 20. На TIME t1 (5,1,4), t4 (8,0,4). |

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-application.md#версии-и-проверки). `test-controls` — только SS-00. На реальной F подтвердить шаг и независимое чтение B=20. На копии ответа изменить completed и сдвинуть failedTick к последнему успешному при том же видимом числе. Контроль отвергает оба случая.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/application/simulation.test.mjs --name SS-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 и на корне выполнить все команды. Каждый вариант подтвердить отдельно по фактическим сообщениям и состоянию у владельца.

- `cases` — весь новый файл, 11 имён. SS-00, SS-01, SS-02, SS-03, SS-04, SS-05, SS-06, SS-07, SS-08, SS-09, SS-10.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/application/simulation.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только SS-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
