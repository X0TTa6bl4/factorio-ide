---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/ui, ui/index.html, ui/README.md, ui/components, ui/scripts, ui/styles, index.html, pages
tests: test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/e2e/ui/layout.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-ui.md
predecessor: ../0006-task-_-routes/0000-routes.md
created: 2026-12-26
updated: 2026-12-26
---

# 0038/0007. Сохранить доступ к панелям и фокус при смене ширины

## Контракт

По [UI-003,006,007](../../../docs/v2/modules/ui/editor.md#ui-003) сохранить управление с клавиатуры и касанием. За основу взять [компактный вид](../../../../ui/components/compact-workbench.html) и Git `2dea0f6` — `pages/configure/editor-markup.js`, `test/browser/editor-panels.test.mjs`, `screen-layout.test.mjs`, `mobile-keyboard-layout.test.mjs`, `mobile-settings-acceptance.test.mjs`. Закрепить переход по границе 900 CSS px. По обе стороны доступны дерево, рабочий текст, состояние анализа, сети и пульт.

В группе «Рабочие панели» в порядке «Код», «Сети», «События» использовать действующие кнопки со значками, доступными именами, состоянием и связью с областью. На узком экране показывать одно основное содержимое. Дерево открывается отдельно и имеет собственное «Закрыть дерево». Обеспечить возврат к прежней области. Не дублировать экземпляры и не менять активный документ ради просмотра сетей.

## Критерии приёмки

- [ ] C1. UL-01–04 подтверждают ширину, обе панели и доступность действием. Шаг 0200.
- [ ] C2. UL-05–08 проверяют клавиатуру, касание, композицию и сохранение фокуса. Шаг 0200.
- [ ] C3. UL-09–10 подтверждают только актуальную раскладку и переходы. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Проверить раскладку и возврат фокуса](./0200-layout.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
