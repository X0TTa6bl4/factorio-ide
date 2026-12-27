---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs, test/integration/engine/event-turns.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs
parent: ./0000-event-turns.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Связать состояние, сигналы и почту с общим тиком

[Контракт](./0000-event-turns.md) · [Сценарии](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS и подтверждения входа задачи подключить подготовку, оценку и фиксацию [общего тика](../0000-engine-events.md#порядок-шага). Использовать существующий планировщик. Хранить данные только у владельцев и отправлять изменения закреплённых сетей. В dev/architecture-import-boundaries.mjs разрешить подключение адаптера строго по [EA-02](./0100-tests.md#политика-графа-ea-02). Отдельный путь исполнения для прямого JS или в тестах не создавать.

## Критерии приёмки

- [ ] C1. EV-01–EV-03, EV-13 и EA-02 подтверждают единый срез, порядок и единственный main.
- [ ] C2. EV-04–EV-06, EV-11–EV-12 подтверждают операции двух цветов, сроки и отказ недопустимых значений.
- [ ] C3. EV-07–EV-10 показывают доставку, копирование и смену зеркала.
- [ ] C4. EV-14 подтверждает границы randomInt и аргументы общего генератора.

## Проверка

Выполнить [cases, regression, architecture, registry](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить положительные и отрицательные варианты по фактическим завершениям. Пропуск обязательного результата не допускается. Материалы шага — `media/0200/`.

## Контекст шага

- [Тест-кейсы](./0100-tests.md#тест-кейсы)
- [Общий стенд событий](./0100-tests.md#общий-стенд-событий)
- [Два маршрута](./0100-tests.md#два-маршрута)
- [Сценарии EV-01–EV-14](./0100-tests.md#сценарии-ev-01ev-14)
- [Контроль случайности EV-14](./0100-tests.md#контроль-случайности-ev-14)
- [Перенос из V1](./0100-tests.md#перенос-из-v1)
- [Политика графа EA-02](./0100-tests.md#политика-графа-ea-02)
- [До реализации](./0100-tests.md#до-реализации)
- [Обязательные проверки для итогового GREEN](./0100-tests.md#обязательные-проверки-для-итогового-green)
