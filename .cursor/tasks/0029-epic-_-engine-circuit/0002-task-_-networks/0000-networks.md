---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, src/engine/circuit.js, src/engine/networks.js, dev/architecture-import-boundaries.mjs
tests: test/module/engine/networks.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-engine-circuit.md
predecessor: ../0001-task-_-circuit/0000-circuit.md
created: 2026-12-26
updated: 2026-12-26
---

# 0029/0002. Вычислить границу 0 и разнести вклады по сетям

## Контракт

Требуется [результат предыдущей задачи](../0001-task-_-circuit/0000-circuit.md) на принятой версии. [ENG-007](../../../docs/v2/modules/engine/circuit.md#eng-007), [ENG-009](../../../docs/v2/modules/engine/simulation.md#eng-009) и [семантика сетей](../../../docs/v2/factorio/networks.md). В `src/engine/networks.js` реализовать создание начального состояния из проверенного Circuit через синхронный именованный экспорт `initialize(circuit) → Result`. На успешном результате доступны read, getSignals, getContributions и getDeviceState с теми же Result, которые будет использовать Simulation в 0003. Вход обязан пройти 0001.

Вычислить только начальную границу. Не создавать второй алгоритм для первых тиков. Данные подготовки принадлежат Circuit, меняющиеся выходы и вклады — конкретному прогону. Применять правила [0029](../0000-engine-circuit.md#наблюдаемый-результат).

## Критерии приёмки

- [x] C1. Начальная публикация и изоляция источников. Проверки EN-01–EN-03, шаг 0200.
- [x] C2. Раздельные сумма, отсутствие значения и вклады. Проверки EN-04–EN-06, шаг 0200.
- [x] C3. Идентичность каналов и защищённость чтения. Проверки EN-07–EN-09, шаг 0200.

## План

- [x] [0100. TESTS — проверки и контроль входов](./0100-tests.md)
- [x] [0200. Вычислить границу 0 и разнести вклады по сетям](./0200-networks.md)

## Проверка

Написать и запустить все [кейсы этой задачи](./0100-tests.md#тест-кейсы) до реализации. Принять результат только на [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить каждый ID с фактическим результатом. Для корня использовать материалы `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
