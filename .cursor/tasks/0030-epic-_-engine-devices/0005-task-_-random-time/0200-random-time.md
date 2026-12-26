---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ./0000-random-time.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Selector — RANDOM, TIME и повторяемая случайность

[Контракт](./0000-random-time.md) · [План тестов](./0100-tests.md#проверки)

## Результат и границы

После [0004](../0004-task-_-selector/0000-selector.md) на проверенной версии. Требуется PASS этапа TESTS задачи. Реализовать согласованное поведение в существующем Engine с одним путём проверки и исполнения. Сохранить ранее принятые формы.

## Критерии приёмки

- [ ] C1. Ожидание выбора и удержание. KT-01, KT-02, KT-03.
- [ ] C2. Детерминизм и смена интервала. KT-04, KT-05.
- [ ] C3. Время симуляции и границы форм. KT-06, KT-07, KT-08.

## Проверка

Выполнить [итоговую выборку](./0100-tests.md#итоговый-green) на конечной версии. Проверить отчёты по каждому ID, исключить потери тестов и ложный успех до наблюдаемого результата. Результаты в `media/0200/`.
