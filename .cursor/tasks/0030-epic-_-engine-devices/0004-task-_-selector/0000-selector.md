---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ../0000-engine-devices.md
predecessor: ../0003-task-_-decider/0000-decider.md
created: 2026-12-26
updated: 2026-12-26
---

# 0030/0004. Selector — ранги, количество, свойства и качества

[Границы эпика](../0000-engine-devices.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

После [0003](../0003-task-_-decider/0000-decider.md) на проверенной версии. [Режимы Selector](../../../docs/v2/modules/engine/circuit.md#eng-016) · [Ограничения](../../../docs/v2/factorio/selector.md)

Добавить selector в общий справочник устройств и в DC-08. Первые семь операций описывать и исполнять через те же формы, что принимает Circuit. Окончательный состав девяти операций проверяет 0005. Суммировать цвета по полному ключу. Отдельно учитывать смысл свойств и уровня качества.

## Критерии приёмки

- [ ] C1. Ранги и количество. KS-01, KS-02, KS-03.
- [ ] C2. Значения из Facts. KS-04, KS-05.
- [ ] C3. Фильтрация и перенос качества. KS-06, KS-07, KS-08.
- [ ] C4. Отказы и доступные формы. KS-09, KS-10.

## План

- [ ] [0100. TESTS — Selector](./0100-tests.md)
- [ ] [0200. Selector — ранги, количество, свойства и качества](./0200-selector.md)

## Проверка

Написать и запустить [кейсы](./0100-tests.md#проверки) до изменения продукта. Все критерии подтверждает шаг 0200 на [итоговой выборке](./0100-tests.md#итоговый-green). На корне сверить фактическое покрытие и результат с принятой версией. Артефакты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства).
