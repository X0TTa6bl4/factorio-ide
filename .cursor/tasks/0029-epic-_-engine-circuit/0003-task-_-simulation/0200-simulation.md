---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, src/engine/circuit.js, src/engine/networks.js, src/engine/index.js, src/engine/simulation.js, test/contract/engine/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/architecture-import-boundaries.mjs
parent: ./0000-simulation.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Провести атомарные тики через публичный JS API

[Контракт](./0000-simulation.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Требуется [результат предыдущей задачи](../0002-task-_-networks/0000-networks.md) на принятой версии. После приёмки TESTS реализовать `src/engine/index.js, src/engine/simulation.js`. Провести через настоящий публичный вход загрузку, сборку, начальную границу и шаги. Зафиксировать публикацию после подготовки всех вкладов. Избегать полного пересчёта каждой сети, повторного вычисления устройства и потери изменений частей при неизменной сумме.

## Критерии приёмки

- [x] C1. ET-01–ET-04 — рабочий маршрут Catalog → Circuit → Simulation, задержка и порядок.
- [x] C2. ET-05–ET-08 — состояние прогона, версии и отказ до начала.
- [x] C3. ET-09–ET-12 — изменение вкладов и диагностика потерянной базы.

## Проверка

Выполнить [полную выборку шага](./0100-tests.md#обязательные-проверки-для-итогового-green) на итоговом коде. Сверить все варианты, отчёты и независимые наблюдения по ID в `media/0200/`. Если требуется изменить принятые проверки, сначала повторить их приёмку.
