---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, measurement
files: src, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, test/fixtures/engine-history
parent: ./0000-scheduler.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Выборочная активация и адресная передача изменений

[Контракт](./0000-scheduler.md) · [План тестов](./0100-tests.md#проверки)

## Результат и границы

После [0003](../0003-task-_-baseline/0000-baseline.md) на проверенной версии. Требуется PASS этапа TESTS задачи. Измерить реальные затраты пути от выбора устройств до принятого ответа, устранить выявленные лишние вычисления. Сравнить с принятым входом A по [методике 0003](../0003-task-_-baseline/0100-tests.md#измерения). Повторить полный корпус. В продакшене остаётся один алгоритм. Счётчики и эталон используются только для проверки.

## Критерии приёмки

- [ ] C1. Активации по данным и топологии. HS-01, HS-02, HS-03.
- [ ] C2. Время, события и полное будущее после восстановления. HS-04, HS-05.
- [ ] C3. Объём дельт и сопоставление с версией A. HS-06, HS-07, HS-08.

## Проверка

Выполнить [итоговую выборку](./0100-tests.md#итоговый-green) на конечной версии. Проверить отчёты по каждому ID, исключить потери тестов и ложный успех до наблюдаемого результата. Результаты в `media/0200/`.

## Контекст шага

- [Проверки](./0100-tests.md#проверки)
- [До реализации](./0100-tests.md#до-реализации)
- [Итоговый GREEN](./0100-tests.md#итоговый-green)
