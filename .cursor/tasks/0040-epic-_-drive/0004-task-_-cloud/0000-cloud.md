---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/drive, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles, index.html, pages
tests: test/integration/drive/access.test.mjs, test/integration/drive/open.test.mjs, test/contract/drive/upload.test.mjs, test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/storage/conflict.test.mjs, test/e2e/storage/files.test.mjs, test/e2e/storage/tabs.test.mjs, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/integration/drive/cloud.test.mjs, test/fixtures/storage, test/fixtures/drive, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-drive.md
predecessor: ../0003-task-_-upload/0000-upload.md
created: 2026-12-26
updated: 2026-12-26
---

# 0040/0004. Согласовать Cloud, копию и конфликт

## Контракт

Согласовать [Cloud](../../../docs/v2/modules/drive/README.md#drv-001), setSync, syncNow, retry и resolve по [DRV-003–005](../../../docs/v2/modules/drive/README.md#drv-003). До [0037/0009](../../0037-epic-_-application/0009-task-_-cloud/0000-cloud.md) проверить контролируемым вызывающим те же решения в действующей сборке. Application сохраняет единый срок 400 мс. Подготовленная текущая R применима к обоим носителям, у каждого свой исход. Локальная ошибка носителя не запрещает передачу годных данных. Сбой подготовки, неподходящие полномочия или нерешённый спор Local блокируют спорную отправку.

### Независимая копия

Для copy и save-copy получить от ProjectWorker независимый проверенный кандидат с новым projectId до кодирования через Storage. Зафиксировать его UUID, точную версию содержимого и выделенный fileId до отправки. Переключить на новый bindingId с включённым sync только после проверки файла и актуального решения Application. При ошибке сохранить исходные привязку и ввод. При отмене во время создания не считать отмену доказательством отсутствия эффекта. Потребовать сверки [прежней операции](../0003-task-_-upload/0000-upload.md). Не удалять уже созданный файл и не создавать второй.

При правке за барьером отправки перед переключением согласовать новый кандидат с последним принятым текстом и тем же новым UUID. Непринятый остаток сохранить у владельца ввода. Не заменять его телом отправленной версии. Если эту связь нельзя подтвердить, явно удержать переключение до разрешения. Новая S с r=0 не получает автоматический статус saved. Проверять соответствие фактическим удалённым байтам. Вне переданного содержания остаётся pending.

## Критерии приёмки

- [ ] C1. DB-01–05 подтверждают независимость носителей, очередь и конфликт. Шаг 0200.
- [ ] C2. DB-06–10 подтверждают выбор версии, копию, позднее решение и сохранение ввода. Шаг 0200.
- [ ] C3. DB-11–13 и DG-02 подтверждают границы очистки и закрытия. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Подтвердить эффекты и разрешить конфликт](./0200-cloud.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
