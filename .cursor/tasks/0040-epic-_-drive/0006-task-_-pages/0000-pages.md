---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/drive, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles, index.html, pages
tests: test/integration/drive/access.test.mjs, test/integration/drive/open.test.mjs, test/contract/drive/upload.test.mjs, test/integration/drive/cloud.test.mjs, test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/storage/conflict.test.mjs, test/e2e/storage/files.test.mjs, test/e2e/storage/tabs.test.mjs, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/e2e/ui/drive.test.mjs, test/integration/application/cloud.test.mjs, test/e2e/drive/pages.test.mjs, test/fixtures/storage, test/fixtures/drive, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ../0000-drive.md
predecessor: ../0005-task-_-api/0000-api.md
created: 2026-12-26
updated: 2026-12-26
---

# 0040/0006. Пройти K13 и K16 на рабочих страницах

## Контракт

После [0005](../0005-task-_-api/0000-api.md), [0037/0009](../../0037-epic-_-application/0009-task-_-cloud/0000-cloud.md) и [0038/0010](../../0038-epic-_-ui/0010-task-_-drive/0000-drive.md) подтвердить живые K13 и K16 на рабочем сайте. Обе страницы используют один путь команд. У двух независимых браузерных клиентов общие внешние данные управляемого сервиса, но раздельные локальные хранилища. Для одного варианта специально открыть вторую вкладку того же локального контекста, чтобы отличить K12 от K13.

Автоматический сервер и подмена внешнего провайдера ограничены [правилами испытания](../0000-drive.md#версии-и-проверки). Сохранять действующие привилегии [изолированного исполнения](../../0035-epic-_-analyzer/0006-task-_-execution/0000-execution.md#происхождение-program). Отдельная внешняя проверка требуется после этой задачи.

## Критерии приёмки

- [ ] C1. DP-01–04 подтверждают подключение и раздельный результат записи. Шаг 0200.
- [ ] C2. DP-05–09 подтверждают K13 в обеих гонках, выбор, копию и повтор. Шаг 0200.
- [ ] C3. DP-10–12 и DG-02 подтверждают K16 с настоящими изолированными ролями. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Пройти сценарии с двумя клиентами и настоящими Worker](./0200-pages.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
