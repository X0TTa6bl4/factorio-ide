---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/analyzer/workers.test.mjs, test/fixtures/analyzer, test/fixtures/engine-events, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-workers.md
predecessor: ./0200-workers.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Проверить расписание и согласованность публикации

[Контракт](./0000-workers.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Подключить [расписание](./0000-workers.md#расписание) к обработчикам 0200 с настоящими часами и контролируемым источником времени в тесте. Сразу закрывать доступ к требующим подтверждения прежним результатам. Отличать отсутствие принятой базы от ошибки синтаксиса. Восстанавливать только потерянный канал в рамках 0031, сверять базу и поколение до применения результата.

## Критерии приёмки

- [ ] C2. Пройдены AW-06–10 с удержанием ответов на каждом адресате, подтверждён реальный таймер. Сохранены AW-01–05.

## Проверка

Выполнить вторую локальную cases, regression, architecture и registry. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0300/`.
