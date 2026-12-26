---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/analysis.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-analysis.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Принять актуальный анализ на всех выходах

[Контракт и критерии](./0000-analysis.md) · [Входы и регрессия](../0000-application.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/application/analysis.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

В F подставить r.alpha в обоих портах. Для B заменить сеть и источник на g.beta и [вариант AW-07](../../0035-epic-_-analyzer/0005-task-_-workers/0100-tests.md#тест-кейсы). Проверять вывод расписания и каждую фактическую публикацию Workspace, состояние редактора, ответы запросов подсказок, диагностики, доступность адресов и готовность Circuit. Синхронизировать часы от реального ввода либо провести те же маршруты отдельно с управляемым временем.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `SA-01` | Открыть F без ввода. Затем открыть сразу незавершённую строку | Один немедленный расчёт при каждом открытии. Первая готова без запуска, во второй invalid, текущий Source и явно пустая топология. |
| C1 | `SA-02` | Ввод на 0 и 200 мс, проверить по ±1 мс вокруг 300,500,1000 и 1200. Повторить с немедленным завершением значения | Показ и подсказки без паузы, validate только на 500 либо при завершении. Один полный анализ на 1200. Статус pending с первого изменения. |
| C1 | `SA-03` | Окончить ввод в 0. Удержать подтверждение базы до 1500, нажать Step и запросить помощь | До подтверждения нет полного анализа прежней базы и запуска, местная помощь доступна. При готовности один запуск без ожидания до 2500. |
| C1 | `SA-04` | Повторить последовательность реальными часами. Сохранить момент каждого ввода и запуска. Принять структурную команду после тишины | Срок не приближен, записаны реальные задержки. Структурная команда без остатка требует расчёта при принятии без дополнительной секунды. |
| C1 | `SA-05` | Добавить и удалить букву одной тождественной группой. Отдельно сменить Scope с прежним P и r | При принятом тождестве и сверке прежняя выдача снова применима. При новой сессии старое сообщение не даёт готовности. |
| C2 | `SA-06` | Задержать у B по очереди Editor index, Simulation load и подготовку связанного с S события. Доставить A до, во время и после B | Нулевая частичная готовность. Только после всех подтверждений принимается B. Проверить по отдельности координату g.beta, цвет, варианты без alpha и новое предупреждение. Для S нет раннего конструктора. |
| C2 | `SA-07` | Принять A, затем B, ввести C с g. и дождаться результата. Вернуть старые сообщения A и B | При pending и invalid видна только ранее подтверждённая структура с объяснением. Нет разрешённых старых переходов или значений. Текущая ошибка принадлежит C. |
| C2 | `SA-08` | Подменить R, sessionId, analysisId и generation по одному в подтверждении. Отдельно оборвать принятие load и провести восстановление | Не применять подмены и частичное решение. После сверки возвращаются только данные одной актуальной версии. |
| C2 | `SA-09` | Выполнить TIME по KT-06 с origin=5 и dayLength=4 от хоста. Повторить без параметра. Изменить внешний объект после создания | С указанным world допустим проверенный вход. Внешняя мутация не меняет его. Без world диагностика до запуска. Параметры хоста не добавлены в документ. |
| C2 | `SA-10` | Во время чтения сменить документ и затем дважды потерять AnalysisWorker до успешного восстановления | Новый вид не перехватывается. При первом сбое одна актуальная попытка с новой базой и портами. При повторном один окончательный отказ, нет переноса расчёта в UI. |

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-application.md#версии-и-проверки). `test-controls` — только SA-00. На принятом AW-07 сверить реальные A и B. На копиях подменить только координату, индекс либо применённое поколение, сохранив итоговый статус ready. Проверка каждой поверхности выявляет ошибку.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/application/analysis.test.mjs --name SA-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 и на корне выполнить все команды. Каждый вариант подтвердить отдельно по фактическим сообщениям и состоянию у владельца.

- `cases` — весь новый файл, 11 имён. SA-00, SA-01, SA-02, SA-03, SA-04, SA-05, SA-06, SA-07, SA-08, SA-09, SA-10.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/application/analysis.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только SA-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
