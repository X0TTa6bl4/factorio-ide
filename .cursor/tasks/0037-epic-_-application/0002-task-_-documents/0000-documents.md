---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/application, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/integration/application/workspace.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/documents.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-application.md
predecessor: ../0001-task-_-workspace/0000-workspace.md
created: 2026-12-26
updated: 2026-12-26
---

# 0037/0002. Выбрать документ и принять правку

## Контракт

После [0001](../0001-task-_-workspace/0000-workspace.md) подключить select(Doc), navigate(analysisId,Target) и edit(Change) по [APP-004–005](../../../docs/v2/modules/application/session.md#app-004). Мгновенный ввод идёт через [Editor](../../0036-epic-_-editor/0003-task-_-sync/0000-sync.md#подтверждение-пакета). Не отправлять его второй раз через обычный apply. Структурная команда вызывает Project.apply с действующей базой. Не публиковать новый r или D до решения Project. Возвращать активный Doc и малый Workspace, выдачу дерева читать окнами по children.

Дождаться принятия локальных правок, сохранить View, проверить и разрешить цель, открыть документ, затем установить позицию. При устаревании любой метки отказаться от перехода. Отдельно обрабатывать выбор без навигации. При удалении активного раздела использовать следующий уцелевший в прежнем порядке обхода, иначе предыдущий. Не пытаться найти его полным обходом дерева на странице. Включить полную проверку с уже работающим прогоном в 0004.

## Критерии приёмки

- [ ] C1. SD-01–05 подтверждают вид, ввод и разрешение цели. Шаг 0200.
- [ ] C2. SD-06–10 подтверждают структуру, отказ и повтор. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Связать редактор с командами сессии](./0200-documents.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
