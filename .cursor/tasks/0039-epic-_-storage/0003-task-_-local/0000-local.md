---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, timing
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/unit/smoke.test.mjs, test/integration/storage/local.test.mjs, test/fixtures/storage, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-storage.md
predecessor: ../0002-task-_-transactions/0000-transactions.md
created: 2026-12-26
updated: 2026-12-26
---

# 0039/0003. Подтвердить локальную запись нужной ревизии

## Контракт

По [STO-003–004](../../../docs/v2/modules/storage/README.md#sto-004) связать Local с принятыми версиями Project, Prepared и транзакцией. Срок один, от последней содержательной правки. Через [действующий клиент Project](../../0034-epic-_-project/0004-task-_-worker/0000-worker.md#кандидат-и-клиент) владелец расписания даёт разрешение на конкретную запись по достижении срока и подтверждении соответствующего префикса. До 0037/0008 тестовый клиент воспроизводит границу будущей команды. Второго таймера в Storage нет. Выдачу и применение Local после подключения проверять по [SL-03–07](../../0037-epic-_-application/0008-task-_-local/0100-tests.md#тест-кейсы).

Согласовать компактные операции подготовки, записи, чтения Local и экспорта с обеими сторонами. R и Scope должны совпасть с принятыми входами. Отсутствующий устаревший снимок даёт stale. Контрольный снимок и стабильные байты принадлежат фоновому владельцу. Автоматическая запись заменяет только ещё не начатую работу. Активная транзакция, ручное сохранение и подтверждения не пропускаются. После ошибки сохранить одну причину и возможность повторить по новой правке либо явному решению. При недоступном носителе `export(R)` возвращает точный файл нужной ревизии из памяти.

## Критерии приёмки

- [ ] C1. LS-01–04 подтверждают один срок и порядок работы. Шаг 0200.
- [ ] C2. LS-05–08 подтверждают владение, точный экспорт и обработку отказов. Шаг 0200.
- [ ] C3. LS-09–11 и LZ-01 различают потерю решения и подтверждённый эффект. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Установить границу сохранения и экспорта](./0200-local.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
