---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/application, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/analysis.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-application.md
predecessor: ../0002-task-_-documents/0000-documents.md
created: 2026-12-26
updated: 2026-12-26
---

# 0037/0003. Принять актуальный анализ на всех выходах

## Контракт

После [0002](../0002-task-_-documents/0000-documents.md) связать действующий [планировщик](../../0035-epic-_-analyzer/0005-task-_-workers/0000-workers.md#расписание) с единственным применением результата по [APP-005](../../../docs/v2/modules/application/session.md#app-005), [APP-008 и APP-009](../../../docs/v2/modules/application/runtime.md#app-008). Внутренний accept получает подлинный завершённый анализ. Полный Analysis остаётся у фонового владельца, клиент проверяет компактное решение, источник и подтверждения. Подмена из произвольного сообщения или вызова UI не даёт права на активацию.

С открытия анализ сразу, после ввода немедленно pending, допуск к шагам закрыт, прежнее движение остановить. На 300 мс либо сразу по завершению значения локальная диагностика, на 1000 мс общий расчёт. Поздняя база не прибавляет новый интервал. На 400 мс в отсутствие носителя не имитировать запись. Дополнить в 0008. При invalid публиковать только текущую ошибку и доказуемые старые связи с пометкой stale, без значений и переходов. Если предшествующей схемы нет, передать явное пустое состояние вне потока Full/Delta. Для ready дождаться одной версии входа, индекса, принятого Circuit, адресов и при наличии событий доверенной подготовки. Новые данные одной поверхности не выдают готовность всей схемы. Дальнейшие команды к прогону проверить в 0004–0005, адреса и поток панели в 0006.

## Критерии приёмки

- [ ] C1. SA-01–05 подтверждают сроки, смену сеанса и тождественный ввод. Шаг 0200.
- [ ] C2. SA-06–10 подтверждают согласованную готовность и отказы. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Согласовать состояние, расписание и выпуск](./0200-analysis.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
