---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/unit/smoke.test.mjs, test/contract/storage/codec.test.mjs, test/fixtures/storage, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-codec.md
predecessor: ./0200-codec.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Принять кандидата через bootstrap

[Контракт](./0000-codec.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Уточнить [протокол](../../../docs/v2/modules/workers/protocol.md#wrk-005), точные формы [Storage](../../../docs/v2/modules/storage/README.md#sto-002), вход [Project](../../../docs/v2/modules/project/contract.md) и оба конца передачи в рамках [согласованного изменения](./0000-codec.md#передача-до-scope). Сохранить WP, WL и PW. Включить граф Storage и сборки ProjectWorker в архитектурную проверку. Кандидат подготавливается в отдельном экземпляре и ждёт решения клиента. Снять подписки и одноразовый порт при любом завершении.

Предусмотреть в TESTS точные новые пути [стенда](../../0031-epic-_-workers/0000-workers.md#браузерный-стенд) без расширения доступа на весь src. После подключения повторить старые маршруты и проверить отказ загрузки неразрешённого файла. Файлы станций передать для действий [0038/0009](../../0038-epic-_-ui/0009-task-_-local/0100-tests.md#тест-кейсы) с версией и независимой ведомостью входов.

## Критерии приёмки

- [ ] C2. LC-07–10 и LG-01–02 проверяют узкое изменение протокола и владение.
- [ ] C3. LC-11–12 подтверждают выбор, сохранность действующей S и смену прав.

## Проверка

Выполнить cases, regression, architecture, registry. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0300/`.
