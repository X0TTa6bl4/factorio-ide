---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ../0000-engine-devices.md
created: 2026-12-26
updated: 2026-12-26
---

# 0030/0001. Секции Constant и общий справочник форм

[Границы эпика](../0000-engine-devices.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

Требуется архитектурный допуск [0029](../../0029-epic-_-engine-circuit/0000-engine-circuit.md) к потребляемой версии. [E04](../../../docs/v2/factorio/constant.md) · [ENG-008 и ENG-016](../../../docs/v2/modules/engine/circuit.md#eng-016)

Сохранить рабочий вход 0029. Добавить секции в то же определение Constant, которое используется для проверки Definition, расчёта t0 и справки. Не размножать записи при каждом тике. Состояние секции и групп принадлежит схеме.

## Критерии приёмки

- [ ] C1. Секция и границы количеств. KC-01, KC-02, KC-03.
- [ ] C2. Регистрация, группы и отсутствие накопления. KC-04, KC-05.
- [ ] C3. Единая схема и отклонение повреждений. KC-06, KC-07, KC-08.

## План

- [ ] [0100. TESTS — Constant](./0100-tests.md)
- [ ] [0200. Секции Constant и общий справочник форм](./0200-constant.md)

## Проверка

Написать и запустить [кейсы](./0100-tests.md#проверки) до изменения продукта. Все критерии подтверждает шаг 0200 на [итоговой выборке](./0100-tests.md#итоговый-green). На корне сверить фактическое покрытие и результат с принятой версией. Артефакты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства).
