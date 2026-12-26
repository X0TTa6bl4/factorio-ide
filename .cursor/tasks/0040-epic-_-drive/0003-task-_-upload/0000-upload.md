---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/drive, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles, index.html, pages
tests: test/integration/drive/access.test.mjs, test/integration/drive/open.test.mjs, test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/storage/conflict.test.mjs, test/e2e/storage/files.test.mjs, test/e2e/storage/tabs.test.mjs, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/contract/drive/upload.test.mjs, test/fixtures/storage, test/fixtures/drive, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-drive.md
predecessor: ../0002-task-_-open/0000-open.md
created: 2026-12-26
updated: 2026-12-26
---

# 0040/0003. Создать и обновить файл с проверяемым результатом

## Контракт

Реализовать [upload](../../../docs/v2/modules/drive/README.md#drv-002) для реального Prepared. Успех — {operationId,confirmed:R,remote:Remote} после сверки эффекта. Создание и PATCH требуют действующих полномочий и отдельного решения меняющей команды. Сверять до отправки и при выдаче результата. Не удерживать очередь Project во время внешнего запроса и не посылать второй изменяющий эффект для той же привязки до решения первого.

Для создания обычного JSON по [Q54](../../0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу) получить один fileId через [files.generateIds](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/generateIds). Закрепить за операцией неизменные ID, назначение, имя и исходные байты. Подтвердить фактический файл чтением. При потере ответа сначала чтение того же ID, при 404 только один повтор с тем же ID после доказанной применимости и прав. При 409 обязательно прочитать снова. Если доказательств нет, unknown и остановка автоматической записи. Не создавать новую копию в обход неопределённого исхода.

Для обновления выполнить [DRV-003–004](../../../docs/v2/modules/drive/README.md#drv-003). Перед PATCH проверить текущую удалённую базу, после него проверить тело и метаданные снова. Если доступной контрольной суммы нет, сравнить прочитанные байты с известным содержимым. При невозможности подтвердить исход явно остановить запись. Не использовать время или порядок строковых версий как разрешение.

## Критерии приёмки

- [ ] C1. DU-01–05 подтверждают создание, видимое имя, потерю ответа и единственность файла. Шаг 0200.
- [ ] C2. DU-06–10 проверяют обновление и реальную границу гонки. Шаг 0200.
- [ ] C3. DU-11–13 подтверждают привязку результата, ограничения восстановления и повтора. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Сверить удалённую базу и границы повторов](./0200-upload.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
