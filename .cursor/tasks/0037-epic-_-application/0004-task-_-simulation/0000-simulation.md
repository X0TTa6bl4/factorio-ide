---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/application, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/simulation.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-application.md
predecessor: ../0003-task-_-analysis/0000-analysis.md
created: 2026-12-26
updated: 2026-12-26
---

# 0037/0004. Управлять ручными шагами и восстановлением

## Контракт

После [0003](../0003-task-_-analysis/0000-analysis.md) подключить step(count=1), back() и reset() по [APP-010–013](../../../docs/v2/modules/application/runtime.md#app-010). Создать один прогон при первом принятом Step. При повторном Step использовать тот же runId. Step принимает положительное целое число. От клиента передавать актуальный analysisId, контролировать Scope, epoch, schemeId и runId. В режиме UI кнопка делает один шаг. При отсутствии готовности не запускать. Подключить back на действующем клиентском канале SimulationWorker с ответом реального Simulation.back(). Публичный Workspace отражает только принятый переход. Служебное решение Engine содержит completed, tick, version, stop и при ошибке fault.

Для шага в работе следовать [порядку 0032](../../0032-epic-_-engine-events/0004-task-_-event-faults/0000-event-faults.md#контракт). При обычном ERR failedTick отличается от последнего успешного tick, значения последнего тика доступны только для текущего контекста. Первый Back снимает ERR, второй откатывает. При смерти исполнителя lost, дальнейшие шаги и чтения недоступны до явного Reset и новой подготовки. Reset удаляет экземпляр, историю и значения, не снимая ошибку анализа. После сброса следующему старту назначаются новые runId и seed. Пользователь seed не задаёт.

## Критерии приёмки

- [ ] C1. SS-01–05 проверяют один прогон, шаги и обратимость. Шаг 0200.
- [ ] C2. SS-06–10 подтверждают границу ERR, потерю исполнителя и новый запуск. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Дойти до шага, Back, ERR и явного Reset](./0200-simulation.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
