---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-event-port.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-27
---

# 0200. Проверить вход и обеспечить отзыв выделенного порта

[Контракт](./0000-event-port.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS и [0004](../0004-task-_-simulation/0000-simulation.md). В `src/application/event-port.js` подключить доверенные стороны к [шести операциям](./0000-event-port.md#передача-операций) и ограничить импорты в `dev/architecture-import-boundaries.mjs`. Обеспечить отдельный внешний таймер. Удерживать недостоверный исход до явного Reset без повторения команды. Рабочее исполнение программы остаётся в 0032. Проверить соответствие Turn до применения или Ack. Для этого допустима проверка у доверенного адаптера либо у операции в `src/workers/protocol.js` без добавления знаний о Turn в общий транспорт. Внешнее наблюдение охватывает доставку решения до принимающей стороны.

## Критерии приёмки

- [ ] C1. WE-01, 04–06 и WA-03 подтверждают права, происхождение и отказ до доставки.
- [ ] C2. WE-02–03, 07 подтверждают позиционные аргументы и метки.
- [ ] C3. WE-08–10 различают потерю решения, потерю Ack и завершение исполнителя.

## Проверка

Выполнить cases, regression, architecture и registry. Отдельно зафиксировать предел доказательства K16. [Команды и состав](./0100-tests.md#обязательные-проверки-для-итогового-green). Приложить фактические наблюдения по каждому ID в `media/0200/`.
