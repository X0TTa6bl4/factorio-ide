---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ../0000-engine-devices.md
predecessor: ../0001-task-_-constant/0000-constant.md
created: 2026-12-26
updated: 2026-12-26
---

# 0030/0002. Все одиннадцать операций Arithmetic и маски цветов

[Границы эпика](../0000-engine-devices.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

После [0001](../0001-task-_-constant/0000-constant.md) на проверенной версии. [Arithmetic](../../../docs/v2/factorio/arithmetic.md) · [EC-08](../../0029-epic-_-engine-circuit/0001-task-_-circuit/0100-tests.md#тест-кейсы)

Расширить существующий арифметический вычислитель. Для каждого режима общая валидация и справка. При включении SUB обновить в тесте EC-08 только временный отказ на корректной форме SUB. Эта проверка теперь принимает конфигурацию. Раннее ожидание ADD и все остальные отрицательные контроли остаются.

Для MUL после выбора обоих операндов и до приведения результата к i32 проверить диапазон произведения. Включить поэлементный расчёт Each. Пока [переполнение произведения](../../../docs/v2/factorio/arithmetic.md#неподтверждённые-крайние-случаи) не сверено в игре, выход за любую границу i32 даёт unsupported-case при выполнении шага. Никакая часть этого тика не публикуется. Правило суммирования вкладов сети сохраняется.

## Критерии приёмки

- [ ] C1. Точные числовые операции и справка. KA-01, KA-02, KA-03.
- [ ] C2. Маски, порядок и Each. KA-04, KA-05, KA-06.
- [ ] C3. Отказ без частичной публикации. KA-07, KA-08, KA-09.

## План

- [ ] [0100. TESTS — Arithmetic](./0100-tests.md)
- [ ] [0200. Все одиннадцать операций Arithmetic и маски цветов](./0200-arithmetic.md)

## Проверка

Написать и запустить [кейсы](./0100-tests.md#проверки) до изменения продукта. Все критерии подтверждает шаг 0200 на [итоговой выборке](./0100-tests.md#итоговый-green). На корне сверить фактическое покрытие и результат с принятой версией. Артефакты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства).
