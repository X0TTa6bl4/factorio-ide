---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/project/contract.md, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles, ui/README.md
tests: test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/editor/browser.test.mjs, test/fixtures/editor, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-editor.md
predecessor: ../0004-task-_-assistance/0000-assistance.md
created: 2026-12-26
updated: 2026-12-26
---

# 0036/0005. Пройти рабочие сценарии в браузере

## Контракт

После [0004](../0004-task-_-assistance/0000-assistance.md) проверить на настоящем поле путь от события браузера до принятой версии и обратного обновления актуального представления. Сборка стенда импортирует рабочие модули, передаёт контейнер и обработчики. Управление приложением подменять стендовыми результатами нельзя. Использовать тот же код монтирования и принятия ввода, который получат [0037](../../0037-epic-_-application/0000-application.md) и [0038](../../0038-epic-_-ui/0000-ui.md). Рабочие страницы здесь не создавать.

Отдельно от настоящего Project и Analyzer передать только отсутствующих внешних владельцев, в том числе обработчик чтения и сохранения View по проекту, разделу и виду. На reload открыть полученный от владельца Content через новое окружение. Полный текст страницы не использовать в качестве файла для переоткрытия. Проверить независимость состояния с двумя отдельными экземплярами представления по [правилам компонента](../0002-task-_-window/0000-window.md#окно) без второго активного ProjectWorker.

## Критерии приёмки

- [ ] C1. Нативные операции, IME и управление историей дошли до принятого состояния. EB-01–06 в 0200.
- [ ] C2. Актуальность фокуса, View и подключений в настоящем браузере. EB-07–11 в 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Проверить настоящее подключение и повторный монтаж](./0200-browser.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
