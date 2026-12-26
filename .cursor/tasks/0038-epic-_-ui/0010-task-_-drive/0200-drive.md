---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog, carrier
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/ui, ui/index.html, ui/README.md, ui/components, ui/scripts, ui/styles, index.html, pages, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/integration/application/cloud.test.mjs, test/e2e/ui/drive.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ./0000-drive.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Подключить команды, конфликты и статусы Drive

[Контракт](./0000-drive.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

На прежнем общем диалоге представить действия подключения, выбора, разрешения конфликта и проверенного повтора. Добавить соответствующие именованные состояния в каталог. Продемонстрировать клавиатурой выбор и возврат фокуса после отмены, отказа и смены версии. Устаревший ответ не должен менять ни статус, ни активный диалог.

Расширить UG-03 до реальной сборки с Drive. Проверить в копии прямую и транзитивную связь виджета с облачным адаптером. Убедиться отдельным перехватом реальных вызовов стенда, что все эффекты идут через подтверждённые команды. Передать рабочие действия для последующей проверки открытия в 0040.

## Критерии приёмки

- [ ] C1. UC-01–05 подтверждают выбор по ID и независимость Local и Cloud.
- [ ] C2. UC-06–10 и UG-03 проверяют границы повторов, конфликты и отсутствие запрещённого удаления.

## Проверка

Выполнить cases, regression, architecture, registry, catalog, carrier. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.
