---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ../0000-engine-devices.md
predecessor: ../0002-task-_-arithmetic/0000-arithmetic.md
created: 2026-12-26
updated: 2026-12-26
---

# 0030/0003. Условия Decider и обе ветви выходов

[Границы эпика](../0000-engine-devices.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

После [0002](../0002-task-_-arithmetic/0000-arithmetic.md) на проверенной версии. [Decider](../../../docs/v2/factorio/decider.md) · [метасигналы](../../../docs/v2/factorio/meta-signals.md)

Исполнить сравнения, группы AND/OR и варианты выхода по одному принятому срезу. Обеспечить общую схему и диагностику до запуска. На этом рубеже пользователю доступны три типа, включая Decider. Граница набора расширяется у владельца следующей формы.

## Критерии приёмки

- [ ] C1. Шесть сравнений и группировка. DC-01, DC-02.
- [ ] C2. Конкретные и множественные выходы. DC-03, DC-04, DC-05.
- [ ] C3. Валидация и единая схема. DC-06, DC-07, DC-08.

## План

- [ ] [0100. TESTS — Decider](./0100-tests.md)
- [ ] [0200. Условия Decider и обе ветви выходов](./0200-decider.md)

## Проверка

Написать и запустить [кейсы](./0100-tests.md#проверки) до изменения продукта. Все критерии подтверждает шаг 0200 на [итоговой выборке](./0100-tests.md#итоговый-green). На корне сверить фактическое покрытие и результат с принятой версией. Артефакты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства).
