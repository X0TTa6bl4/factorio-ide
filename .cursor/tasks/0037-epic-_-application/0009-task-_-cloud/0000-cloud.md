---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, carrier
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/application, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/drive
tests: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/integration/application/local.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/cloud.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ../0000-application.md
predecessor: ../0008-task-_-local/0000-local.md
created: 2026-12-26
updated: 2026-12-26
---

# 0037/0009. Разделить подтверждения Drive и локального слота

## Контракт

После [0008](../0008-task-_-local/0000-local.md), 0039 и [принятого API Drive](../0000-application.md#допуск-потребителей) подключить через Application [команды DRV-002](../../../docs/v2/modules/drive/README.md#drv-002). У Drive остаются полномочия, Binding и удалённая база, у Storage локальная версия и подготовка. Workspace, Local и Cloud подтверждаются раздельно. Результат прежних Scope, accountId, folderId, bindingId, fileId или поколения не меняет нового владельца. При отключении отзываются действующие разрешения. Не передавать токены в клиентские DTO, документ или журнал.

На одной содержательной правке ровно один срок 400 мс и один Prepared для обоих носителей. Последняя доступная копия байтов не должна быть передана без сохранённого источника. Ошибка только Local не блокирует применимую облачную запись. Ошибка подготовки или неразрешённый конфликт слота останавливают спорную отправку. Для актуальной привязки одна активная загрузка и последняя ожидающая R. Ручные syncNow, retry, clear и close проходят согласованный барьер. Не подтверждать неизвестный результат как успех. При повторе сначала чтение по тем же данным.

Проверить рабочие команды вместе с принятым адаптером Drive и управляемой внешней границей. Не расширять полномочия проверки, не обращаться к пользовательскому хранилищу. Полная проверка в разрешённой реальной среде и действия обоих диалогов относятся к 0040 после 0038. В этой задаче отсутствие реального внешнего подтверждения обязательно отметить отдельно.

## Критерии приёмки

- [ ] C1. SC-01–06 подтверждают применимость ответа, очереди и независимость локальной записи. Шаг 0200.
- [ ] C2. SC-07–13 подтверждают неизвестный исход, повтор, конфликт, очистку и смену сессии. Шаг 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Проверить полномочия и подтверждения](./0200-binding.md)
- [ ] [0300. Согласовать конфликт, повтор и закрытие](./0300-conflict.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
