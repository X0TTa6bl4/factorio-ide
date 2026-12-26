---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ./0000-selector.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Selector — ранги, количество, свойства и качества

[Контракт](./0000-selector.md) · [План тестов](./0100-tests.md#проверки)

## Результат и границы

После [0003](../0003-task-_-decider/0000-decider.md) на проверенной версии. Требуется PASS этапа TESTS задачи. Реализовать согласованное поведение в существующем Engine с одним путём проверки и исполнения. Сохранить ранее принятые формы.

## Критерии приёмки

- [ ] C1. Ранги и количество. KS-01, KS-02, KS-03.
- [ ] C2. Значения из Facts. KS-04, KS-05.
- [ ] C3. Фильтрация и перенос качества. KS-06, KS-07, KS-08.
- [ ] C4. Отказы и доступные формы. KS-09, KS-10.

## Проверка

Выполнить [итоговую выборку](./0100-tests.md#итоговый-green) на конечной версии. Проверить отчёты по каждому ID, исключить потери тестов и ложный успех до наблюдаемого результата. Результаты в `media/0200/`.
