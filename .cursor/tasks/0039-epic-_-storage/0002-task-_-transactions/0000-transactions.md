---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/contract/storage/codec.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/unit/smoke.test.mjs, test/integration/storage/transactions.test.mjs, test/fixtures/storage, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-storage.md
predecessor: ../0001-task-_-codec/0000-codec.md
created: 2026-12-26
updated: 2026-12-26
---

# 0039/0002. Записать версию слота одной транзакцией

## Контракт

Реализовать [STO-001,003](../../../docs/v2/modules/storage/README.md#sto-003) на настоящем IndexedDB в ProjectWorker. Использовать действующий контекст writer. В `read(slot) → {v,record}` отсутствие записи означает {v:0,record:null}. При очистке сохранять пустую отметку новой версии. Внешний ответ {v,record:null} при v>0 отличен от отсутствия. Хранить ровно достаточно внутренних меток последнего действия для сверки writer, operationId, исходной базы и вида действия, в том числе у пустой отметки. Не вводить второй журнал.

`write({slot,expectedV,writer,operationId,snapshot:Prepared}) → {v,confirmed:R}` и `clear(slot,expectedV,operationId) → {v}` работают в одной транзакции каждое. Прочитать актуальный слот, проверить повтор последней операции до сравнения expectedV, затем для новой операции сравнить базу и заменить запись целиком. У повтора должны совпасть исходный expectedV, writer, вид команды, а у записи также R и байты. Подмена того же ID даёт invalid-input. У другой операции при устаревшей базе conflict. Только событие complete транзакции подтверждает эффект. Не выполнять долгую подготовку между чтением и заменой в ней.

Подключить настоящий слот к [decode](../0001-task-_-codec/0000-codec.md#передача-до-scope) до Scope. Прочитать и проверить файл и соответствие происхождения, не отправлять Record на страницу. Для View и предпочтений использовать отдельное хранение. Ключ положения учитывает projectId и Doc. Применимость проверять с текущим содержимым у владельца. Ошибка положения не отменяет открытие документа.

## Критерии приёмки

- [ ] C1. LT-01–04 подтверждают транзакционность и границы слота. Шаг 0200.
- [ ] C2. LT-05–09 проверяют потерянный ответ, повтор, очистку и реальное открытие. Шаг 0200.
- [ ] C3. LT-10–13 проверяют предпочтения, повторное открытие и граф LG-02. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Связать слот с IndexedDB](./0200-transactions.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
