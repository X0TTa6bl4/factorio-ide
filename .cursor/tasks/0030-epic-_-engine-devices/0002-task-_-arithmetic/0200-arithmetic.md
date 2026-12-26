---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ./0000-arithmetic.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Все одиннадцать операций Arithmetic и маски цветов

[Контракт](./0000-arithmetic.md) · [План тестов](./0100-tests.md#проверки)

## Результат и границы

После [0001](../0001-task-_-constant/0000-constant.md) на проверенной версии. Требуется PASS этапа TESTS задачи. Реализовать согласованное поведение в существующем Engine с одним путём проверки и исполнения. Сохранить ранее принятые формы.

## Критерии приёмки

- [ ] C1. Точные числовые операции и справка. KA-01, KA-02, KA-03.
- [ ] C2. Маски, порядок и Each. KA-04, KA-05, KA-06.
- [ ] C3. Отказ без частичной публикации. KA-07, KA-08, KA-09.

## Проверка

Выполнить [итоговую выборку](./0100-tests.md#итоговый-green) на конечной версии. Проверить отчёты по каждому ID, исключить потери тестов и ложный успех до наблюдаемого результата. Результаты в `media/0200/`.
