---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, src/engine/circuit.js, src/engine/networks.js, src/engine/index.js, src/engine/simulation.js, dev/architecture-import-boundaries.mjs
tests: test/contract/engine/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-engine-circuit.md
predecessor: ../0002-task-_-networks/0000-networks.md
created: 2026-12-26
updated: 2026-12-26
---

# 0029/0003. Провести атомарные тики через публичный JS API

## Контракт

Требуется [результат предыдущей задачи](../0002-task-_-networks/0000-networks.md) на принятой версии. [ENG-004](../../../docs/v2/modules/engine/README.md#eng-004), [ENG-009–010](../../../docs/v2/modules/engine/simulation.md#eng-009). Из `src/engine/index.js` экспортировать Engine с createCircuit. Подключить 0001 и 0002 и реализовать механизм шага в `src/engine/simulation.js`. Два прогона на одном Circuit независимы. Каждое устройство читает завершённый срез, новые выходы становятся видны вместе. Пока доступны только две согласованные формы. Реальный отказ внутри исполнения события проверяется в 0032.

[Входы и ожидаемые границы](../0000-engine-circuit.md#контрольная-схема) доступны через публичный API без редактирования внутренних структур. Подготовка через Catalog → Facts обязательна. После каждой команды сверять фактическое состояние, включая тик и вклады, отдельно от её ответа.

## Критерии приёмки

- [x] C1. Рабочий маршрут Catalog → Circuit → Simulation, задержка и порядок. Проверки ET-01–ET-04, шаг 0200.
- [x] C2. Состояние прогона, версии и отказ до начала. Проверки ET-05–ET-08, шаг 0200.
- [x] C3. Изменение вкладов и диагностика потерянной базы. Проверки ET-09–ET-12, шаг 0200.

## План

- [x] [0100. TESTS — проверки и контроль входов](./0100-tests.md)
- [x] [0200. Провести атомарные тики через публичный JS API](./0200-simulation.md)

## Проверка

Написать и запустить все [кейсы этой задачи](./0100-tests.md#тест-кейсы) до реализации. Принять результат только на [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить каждый ID с фактическим результатом. Для корня использовать материалы `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
