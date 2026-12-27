---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: .cursor/docs/v2/modules/engine/simulation.md, .cursor/docs/v2/modules/engine/events.md, src, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs
parent: ./0000-checkpoint.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Перенос checkpoint, восстановление и Reset

[Контракт](./0000-checkpoint.md) · [План тестов](./0100-tests.md#проверки)

## Результат и границы

После [0001](../0001-task-_-history/0000-history.md) на проверенной версии. Требуется PASS этапа TESTS задачи. Реализовать согласованное поведение в существующем Engine с одним путём проверки и исполнения. Сохранить ранее принятые формы.

## Критерии приёмки

- [ ] C1. Версия и ветвление снимка. HC-01, HC-02.
- [ ] C2. Проверка целостности и отсутствие побочных эффектов. HC-03, HC-04.
- [ ] C3. Детерминизм и новый запуск. HC-05, HC-06, HC-07, HC-08.

## Проверка

Выполнить [итоговую выборку](./0100-tests.md#итоговый-green) на конечной версии. Проверить отчёты по каждому ID, исключить потери тестов и ложный успех до наблюдаемого результата. Результаты в `media/0200/`.

## Контекст шага

- [Проверки](./0100-tests.md#проверки)
- [До реализации](./0100-tests.md#до-реализации)
- [Итоговый GREEN](./0100-tests.md#итоговый-green)
