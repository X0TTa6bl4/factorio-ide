---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ../0000-engine-devices.md
predecessor: ../0004-task-_-selector/0000-selector.md
created: 2026-12-26
updated: 2026-12-26
---

# 0030/0005. Selector — RANDOM, TIME и повторяемая случайность

[Границы эпика](../0000-engine-devices.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

После [0004](../0004-task-_-selector/0000-selector.md) на проверенной версии. [ENG-012](../../../docs/v2/modules/engine/simulation.md#eng-012) · [Selector](../../../docs/v2/factorio/selector.md)

Добавить в тот же Selector оставшиеся режимы. Общая детерминированная функция в src/engine/random.js получает seed, phase, читаемый tick, deviceId и index. Для каждого нового прогона собственный seed. Не вводить параметр задания seed в API. В 0032 этим же механизмом пользуются события, а 0033 отвечает за повтор после отката.

## Критерии приёмки

- [ ] C1. Ожидание выбора и удержание. KT-01, KT-02, KT-03.
- [ ] C2. Детерминизм и смена интервала. KT-04, KT-05.
- [ ] C3. Время симуляции и границы форм. KT-06, KT-07, KT-08.

## План

- [ ] [0100. TESTS — RANDOM и TIME](./0100-tests.md)
- [ ] [0200. Selector — RANDOM, TIME и повторяемая случайность](./0200-random-time.md)

## Проверка

Написать и запустить [кейсы](./0100-tests.md#проверки) до изменения продукта. Все критерии подтверждает шаг 0200 на [итоговой выборке](./0100-tests.md#итоговый-green). На корне сверить фактическое покрытие и результат с принятой версией. Артефакты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства).
