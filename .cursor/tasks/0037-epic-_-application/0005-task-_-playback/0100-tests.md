---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/playback.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-playback.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Согласовать Play и Pause с ручными командами

[Контракт и критерии](./0000-playback.md) · [Входы и регрессия](../0000-application.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/application/playback.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Через Application управлять настоящим SimulationWorker. Использовать X=X+1, S с очередью почты и двумя random на тик и AX-14. Для состояния до и после каждой команды сопоставить Workspace с реальным runId, seed, тиком, версией, historyTicks и результатом чтения владельца. Сравнить их с независимо рассчитанным рядом. Учёт constructor и main вести отдельно. При проверке расписания использовать управляемый источник времени для точных точек и независимый реальный прогон. Не управлять вычислением через тестовую имитацию шагов.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `SY-01` | Шаг ×3, Back, Шаг, Запустить, Пауза, Шаг, Запустить. Остановить первый цикл после двух завершённых тиков, второй после ещё двух | У X границы 1,2,3,2,3,4,5,6,7,8, показания равны номеру тика. Одна идентичность, один seed, сохранённая история до каждой границы. У S один constructor на экземпляр, шаг после Back воспроизводит почту и обе дроби. |
| C1 | `SY-02` | На конце SY-01 выполнить Reset, затем Запустить и остановить после первого полного тика | Старое чтение недоступно. До старта пустая история и нет значений, затем другой runId и seed, t1 и только новая история. |
| C1 | `SY-03` | Проверить 1,2,4,10 тиков/с отдельно. Между первыми двумя принятыми переходами проверить границу периода на управляемом времени. Для реального повтора записать моменты выдачи и commit | Периоды 1000,500,250,100 мс. Два шага одновременно не вычисляются. Реальные отклонения зафиксированы, отсутствует зависимость от выдачи следующего кадра. |
| C1 | `SY-04` | Удержать отображение и старый запрос чтения, на фоне получить ещё два тика. Подать pause, не отпуская чтение. Доставить отменённое чтение после паузы | Pause принята свободным каналом изменения. До снятия тестовой задержки чтения подтверждено отсутствие новых шагов. Старое поколение не включает Play и не откатывает tick. Новый запрос доступен. |
| C1 | `SY-05` | Выдать повторный Play, ручной Step и Back во время движения. Повторить тот же транспортный запрос старта. Приостановить и вручную выполнить один шаг | Нет второго цикла, второго прогона, продвижения от дубликата либо ручной команды во время Play. После паузы ровно один новый переход. |
| C2 | `SY-06` | Задержать обычный внутренний шаг и нажать Pause. Затем при тех же условиях вместо Pause ввести символ до commit | По пользовательской паузе начатый шаг завершён один раз, следующий не назначен. По вводу до commit весь текущий переход отменён, никакого частичного состояния или истории. |
| C2 | `SY-07` | Удержать commit, ввести комментарий и дождаться pending. Завершить commit, принять эквивалентную B. Повторить с новым числом C | Завершён один тик старой схемы. В B он сохранён без самовозобновления. В C нет старых значений и старого runId. Прежнее чтение после B и C не применяется. |
| C2 | `SY-08` | В step(100) перед переходом 75 отдельно подать отмену до commit и после его начала. Сравнить фактический Header Cancel и число завершений | При исправном Guard принято 74 либо 75 завершённых шагов соответственно. Нет последующих переходов. Решение команды получено и не заменено ответом об отправке отмены. |
| C2 | `SY-09` | Запустить отказ Guard при невидимом кадре. После ERR добавить комментарий с новой координатой, затем провести Back | Цикл остановлен на 74. У B сохраняются ERR 75, seed, history и новый точный Source. Первый Back снимает только ошибку. Повторного конструктора нет. |
| C2 | `SY-10` | Удержать выполнение при Reset и закрытии. Немедленно открыть прежний P в новой сессии и доставить старые чтения | Старое расписание и ожидания отозваны, не изменяют новый Scope. После Reset первый новый шаг использует новую идентичность. |
| C2 | `SY-11` | Потерять EventWorker и SimulationWorker при Play порознь. Повторить режим с оборванным commit | Состояние lost, нет скрытого перезапуска. Только явный Reset и восстановленная готовность позволяют старт. |

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-application.md#версии-и-проверки). `test-controls` — только SY-00. По работающему SS-04 проверить ряд 3,2,3 и историю. При верном X заменить середину новым runId, удалить одну запись истории и повторно принять отменённое чтение. Все дефекты обнаруживаются раздельно.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/application/playback.test.mjs --name SY-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 и на корне выполнить все команды. Каждый вариант подтвердить отдельно по фактическим сообщениям и состоянию у владельца.

- `cases` — весь новый файл, 12 имён. SY-00, SY-01, SY-02, SY-03, SY-04, SY-05, SY-06, SY-07, SY-08, SY-09, SY-10, SY-11.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/application/playback.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только SY-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
