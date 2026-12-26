---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/drive, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles, index.html, pages
tests: test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/storage/conflict.test.mjs, test/e2e/storage/files.test.mjs, test/e2e/storage/tabs.test.mjs, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/integration/drive/access.test.mjs, test/fixtures/storage, test/fixtures/drive, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-drive.md
created: 2026-12-26
updated: 2026-12-26
---

# 0040/0001. Подключить аккаунт и выбрать доступные файлы

## Контракт

Применить [Q51,52,55](../../0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу), [границы OAuth](../0000-drive.md#разрешения-и-границы) и [DRV-001–002](../../../docs/v2/modules/drive/README.md#drv-001). Предоставить connect, reconnect, disconnect, selectFolder и постраничный list. Отделить действующее подключение от ещё не подтверждённого выбора. При отмене не терять прежнее решение. Старый ответ не заменяет авторизацию, папку или список нового поколения.

Проверить подтверждённый permissionId и набор полномочий до использования. Для выбора папки проверять её ID, тип, корзину и право добавлять файлы. Отдельный выбор существующего документа через Picker не даёт автоматически всех полномочий на него. Сопоставить ID и фактического родителя, сохранить возможность выбрать другую папку явно. Состояние входа в аккаунт отдельно от привязки файла конкретного проекта.

На автоматической проверке использовать только [управляемый источник](../0000-drive.md#версии-и-проверки). Реальные настройки доступа, разрешённые origin и совместимость со службой проверяются в 0007.

## Критерии приёмки

- [ ] C1. DA-01–06 подтверждают доступ по действию, личность, отзыв и изоляцию. Шаг 0200.
- [ ] C2. DA-07–11 проверяют выбор, доступ и завершённость выдачи. Шаг 0300.
- [ ] C3. DA-12–14, DG-01–02 проверяют отзыв, каналы и границы. Шаг 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Изолировать доступ и смену аккаунта](./0200-access.md)
- [ ] [0300. Проверить выбор папки и видимый состав](./0300-picker.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
