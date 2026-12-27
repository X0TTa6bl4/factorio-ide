---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs, test/integration/engine/event-faults.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs
parent: ./0000-event-faults.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-27
---

# 0200. Доказать атомарность при отмене, ошибке и потере исполнителя

[Контракт](./0000-event-faults.md) · [Сценарии](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS и подтверждения входа задачи подключить у владельцев проверку полного результата и поведение по [порядку шага](../0000-engine-events.md#порядок-шага). Решение о публикации принимает Simulation. Неверный или неизвестный исход не должен открывать новый шаг. Обеспечить общий сброс ресурсов без автоматического повтора. В 0033 остаются история и восстановление. Для EF-08 провести отмену конкретного шага через действующий канал. При необходимости доработать `src/workers/protocol.js` на обоих концах и подключение SimulationWorker. По совпадающему Header доставить один сигнал отмены. Шаг остаётся занятым изменением до решения и Ack. Не заменять его новым запросом, не отменять подтверждение и не менять прямой API sim.step(count).

## Критерии приёмки

- [ ] C1. EF-01–EF-02 различают полный отказ 75 и успешный соседний переход.
- [ ] C2. EF-03–EF-08 подтверждают откат всех эффектов и согласованную позднюю отмену.
- [ ] C3. EF-09–EF-14 различают дубли транспорта, неизвестное решение и потерю исполнителя.

## Проверка

Выполнить [cases, regression, architecture, registry](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить положительные и отрицательные варианты по фактическим завершениям. Пропуск обязательного результата не допускается. Материалы шага — `media/0200/`.

## Контекст шага

- [Тест-кейсы](./0100-tests.md#тест-кейсы)
- [Подключение к общему стенду](./0100-tests.md#подключение-к-общему-стенду)
- [Границы 73–75](./0100-tests.md#границы-7375)
- [Матрица проверок](./0100-tests.md#матрица-проверок)
- [До реализации](./0100-tests.md#до-реализации)
- [Обязательные проверки для итогового GREEN](./0100-tests.md#обязательные-проверки-для-итогового-green)
