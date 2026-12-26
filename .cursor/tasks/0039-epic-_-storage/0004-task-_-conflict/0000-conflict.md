---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/unit/smoke.test.mjs, test/integration/storage/conflict.test.mjs, test/fixtures/storage, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-storage.md
predecessor: ../0003-task-_-local/0000-local.md
created: 2026-12-26
updated: 2026-12-26
---

# 0039/0004. Проверить конфликт и восстановление до подключения страниц

## Контракт

На двух независимых соединениях через [STO-005](../../../docs/v2/modules/storage/README.md#sto-005) проверить получение внешней версии, исходы выбора и переоткрытие до интеграции пользовательских страниц. Только после commit передавать остальным вкладкам {slot,v,writer}. Уведомление побуждает перечитать настоящий слот. Оно не даёт права заменить действующую сессию. При возвращении проверить текущую v независимо от доставки уведомления.

Новая v при тождественном текущей принятой R содержимом после фактической сверки позволяет принять новую базу без дополнительного write, спора или вызова Drive из-за уведомления. Сравнивать весь Content, включая ID, профиль, factorioVersion, порядок дерева, оба точных текста. Порядок ключей объекта незначим. Не принимать чужую R за местную. При неподтверждённом хвосте оставить pending. Если совпадение только с прежней принятой версией, а текущая уже отличается, требуется выбор.

Отличающаяся запись либо пустая отметка против открытого документа останавливает спорную запись и выдачу спорной версии для синхронизации. Эффекты порождает явное текущее решение Application. Реальный Drive будет подключаться в 0040. У keep сверять expectedV внутри транзакции. Для take перечитать слот, проверить кандидата и повторно подтвердить применимость как можно позже до переключения. При утрате актуальности или новом вводе после решения не заменять прежнюю S. Если принятие кандидата не состоялось, освободить именно его через `decide(false)`.

## Критерии приёмки

- [ ] C1. LR-01–04 проверяют доставку, потерю и полное совпадение данных. Шаг 0200.
- [ ] C2. LR-05–08 подтверждают каждый выбор, перепроверку и освобождение кандидата. Шаг 0200.
- [ ] C3. LR-09–10 подтверждают границу пустой отметки и защиту действующего проекта. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Перепроверить слот до применения выбора](./0200-conflict.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
