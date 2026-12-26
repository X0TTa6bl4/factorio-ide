---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/application, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/workspace.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-application.md
created: 2026-12-26
updated: 2026-12-26
---

# 0037/0001. Принять кандидата и открыть единую сессию

## Контракт

Подключить [действующие входы](../0000-application.md#действующие-входы). Через `src/application/index.js` предоставить `createApplication({workers,world?,confirm,readView,writeView,publish})` с переданными клиентом обработчиками подтверждения замены, чтения и сохранения View и приёма малых публикаций. Возврат фабрики — Result экземпляра. Закрепить фактическую закрытую форму при реализации. Вызовы create(name), open(source), close() по [APP-003](../../../docs/v2/modules/application/session.md#app-003). В этом шаге только новая сессия и пример из памяти на проверенном Content, без выдачи пользователю файловых команд. Представление получает [малый Workspace](../../../docs/v2/modules/application/README.md#app-001). Отдельное чтение текущей модели, подписка с отпиской. Вне сессии возвращать not-ready при команде, требующей открытого проекта. Подтверждение close относится к последней принятой модели завершаемой сессии. После успешного закрытия нет активной модели.

- Сохранить [кандидата 0034](../../0034-epic-_-project/0004-task-_-worker/0000-worker.md#кандидат-и-клиент). Пример загружать и проверять в фоне. Не отправлять целое дерево или личное состояние Worker клиенту. До явного решения о замене и проверки актуальности не выдавать кандидату права действующей сессии. Повторно проверить несохранённый ввод, появившийся во время выбора. После подтверждения заменить Scope целиком. Один активный ProjectWorker. Отказ и отмена оставляют текст, положение и прогон.
- Первая вкладка — прежняя доступная либо первый раздел в порядке обхода, configuration. Все разделы принадлежат одному проекту и прогону. Открытие вызывает существующую немедленную проверку Analyzer. Поддержать открытие текста с ошибками без выполнения пользовательского кода. В 0003 закрепить смену состояний анализа. Параметр world при наличии неизменяемый и явный по [0035](../../0035-epic-_-analyzer/0001-task-_-configuration/0000-configuration.md#контракт).
- При закрытии дождаться принятия предыдущих правок или явно обработать нерешённый исход. Закрытие без потери ввода и полномочий других сессий проверить через release. Правила владельцев сохранения добавляются только на следующих границах.

## Критерии приёмки

- [ ] C1. SW-01–04 проверяют начальное состояние, отказ и ошибочный текст. Шаг 0200.
- [ ] C2. SW-05–09 проверяют передачу прав, подписки и завершение. Шаг 0200.
- [ ] C3. GX-01 отличает допустимый путь от прямых и транзитивных нарушений. Шаг 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Переключить проверенного кандидата](./0200-workspace.md)
- [ ] [0300. Проверить политику входов](./0300-policy.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
