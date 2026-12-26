---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, carrier
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/application, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles, .cursor/docs/v2/modules/storage
tests: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/local.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ../0000-application.md
predecessor: ../0007-task-_-memory/0000-memory.md
created: 2026-12-26
updated: 2026-12-26
---

# 0037/0008. Подтвердить локальную запись и повторное открытие

## Контракт

После [0007](../0007-task-_-memory/0000-memory.md) и [допуска API Storage](../0000-application.md#допуск-потребителей) связать open(slot), import(file), save(), export(), clear(), close() с действующим [Storage](../../../docs/v2/modules/storage/README.md#sto-001). Подтвердить конкретные ID задач кодека, Prepared, транзакции и чтения слота. До готовности действий на рабочей странице передавать из управляемого обработчика решение пользователя и проверять его у реального владельца записи. Окончательное подключение действий диалога и файлового выбора в 0038 и приёмка 0039 идут после данной задачи.

Один стабильный slot на рабочую область установки, свой writer каждой вкладке. Local публиковать отдельно от Workspace, не менять семантику последнего при ошибке носителя. Полный снимок, кодек и транзакция принадлежат ProjectWorker. Сохранять и экспортировать ошибочный текст. Перед ручной командой выполнить [барьер APP-006](../../../docs/v2/modules/application/session.md#app-006) правок, принятых до неё. Закрепить их точную R, отличить последующий ввод. Не подтверждать запись по началу транзакции. Не считать готовность снимка подтверждением.

В едином расписании добавить 400 мс от последнего изменения. Не переназначать 300 и 1000 мс. Если нужная база ещё не подтверждена, дождаться её без второго интервала. Не дублировать активную транзакцию. Восстанавливать View независимо от состояния проекта. Скрытие и уход допускают досрочную отправку уже подготовленного варианта без ожидания Worker на main. При конфликте остановить спорную запись до решения текущей версии. Новый пользовательский ввод доступен при ошибке и конфликте.

## Критерии приёмки

- [ ] C1. SL-01–06 подтверждают реальное чтение, барьер, таймеры и метки. Шаг 0200.
- [ ] C2. SL-07–12 различают несохранённый ввод, конфликт, уход и неизвестное решение. Шаг 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Связать команды с Local и Prepared](./0200-local.md)
- [ ] [0300. Разрешить сбой и конфликт вкладок](./0300-recovery.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
