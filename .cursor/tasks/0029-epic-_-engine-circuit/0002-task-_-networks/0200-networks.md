---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, src/engine/circuit.js, src/engine/networks.js, test/module/engine/networks.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/architecture-import-boundaries.mjs
parent: ./0000-networks.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Вычислить границу 0 и разнести вклады по сетям

[Контракт](./0000-networks.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Требуется [результат предыдущей задачи](../0001-task-_-circuit/0000-circuit.md) на принятой версии. После приёмки TESTS реализовать `src/engine/networks.js`. Сформировать состояние t=0 с вкладом на каждой выходной сети и независимыми чтениями. Отделить пустую таблицу от двух взаимно компенсирующих источников. Дальнейшее продвижение выполняет 0003.

## Критерии приёмки

- [x] C1. EN-01–EN-03 — начальная публикация и изоляция источников.
- [x] C2. EN-04–EN-06 — раздельные сумма, отсутствие значения и вклады.
- [x] C3. EN-07–EN-09 — идентичность каналов и защищённость чтения.

## Проверка

Выполнить [полную выборку шага](./0100-tests.md#обязательные-проверки-для-итогового-green) на итоговом коде. Сверить все варианты, отчёты и независимые наблюдения по ID в `media/0200/`. Если требуется изменить принятые проверки, сначала повторить их приёмку.
