---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs
tests: test/integration/engine/event-faults.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs
parent: ../0000-engine-events.md
predecessor: ../0003-task-_-event-turns/0000-event-turns.md
created: 2026-12-26
updated: 2026-12-26
---

# 0032/0004. Доказать атомарность при отмене, ошибке и потере исполнителя

## Контракт

Начать после [принятия 0003](../0003-task-_-event-turns/0000-event-turns.md). Завершить [двухфазный шаг](../0000-engine-events.md#порядок-шага) в src/engine/simulation.js и принять его в src/application/simulation-worker.js и src/application/event-port.js. Разделить обычный отказ после начала шага, отказ до принятия команды, отмену и lost. [Simulation](../../../docs/v2/modules/engine/simulation.md) возвращает успешный Result со stop=error, completed и fault только при подтверждённом отказе шага. В потерянном прогоне вернуть Fault с retryable=false и не выдавать успешный шаг. TIMEOUT всего теста не подтверждает timeout исполнителя.

До commit принять Cancel с полным Header текущей команды step через канал SimulationWorker. Он сигнализирует об отмене, не замещает шаг, не создаёт вторую команду и не стирает ответ. Передать состояние отмены действующему исполнению Engine внутри адаптера шага. После отправки commit дождаться результата. При успешной фиксации остановить пакет перед следующим переходом. На EventPort не добавлять седьмую операцию. Для проверки отмены фиксировать факт доставки сигнала до снятия задержки.

При обрыве commit или discard с неизвестным исходом использовать outcome-unknown. Для внешнего тайм-аута evaluate применять timeout, для потери исполнителя вне ожидаемого подтверждения worker-lost. После lost нужен reset. Если потерян сам SimulationWorker, новый экземпляр требует загрузки по правилам 0031. Механика Back/restore и снятие обычной ERR в [0033](../../0033-epic-_-engine-history/0000-engine-history.md).

## Критерии приёмки

- [ ] C1. Никакой частичной публикации и точная диагностика тика 75. EF-01–EF-02. Шаг 0200.
- [ ] C2. Валидация каждого ответа, бюджет и отмена по обе стороны commit. EF-03–EF-08. Шаг 0200.
- [ ] C3. Повторы, потеря ответа и потеря исполнителя. EF-09–EF-14. Шаг 0200.

## План

- [ ] [0100. TESTS — сценарии и контроль стенда](./0100-tests.md)
- [ ] [0200. Доказать атомарность при отмене, ошибке и потере исполнителя](./0200-event-faults.md)

## Проверка

До реализации написать и запустить [кейсы](./0100-tests.md#тест-кейсы). На итоговой версии выполнить [все четыре выборки](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить имена и фактические завершения по каждому варианту. Для корня сохранить подтверждения шагов и свои результаты в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).

## Наследуемый контекст

- [Контракт](#контракт)
- [Критерии приёмки](#критерии-приёмки)
- [Проверка](#проверка)
- [ENG-004](../../../docs/v2/modules/engine/README.md#eng-004)
- [Шаг и ошибка](../../../docs/v2/modules/engine/simulation.md#шаг-и-ошибка)
- [ENG-010](../../../docs/v2/modules/engine/simulation.md#eng-010)
- [История, seed и восстановление](../../../docs/v2/modules/engine/simulation.md#история-seed-и-восстановление)
- [EventPort: согласование шага](../../../docs/v2/modules/engine/events.md#eventport-согласование-шага)
- [Граница доверия](../../../docs/v2/modules/engine/events.md#граница-доверия)
- [0031/0004. Операции SimulationWorker](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md#операции-simulationworker)
- [0031/0005. Передача операций](../../0031-epic-_-workers/0005-task-_-event-port/0000-event-port.md#передача-операций)
- [WRK-007](../../../docs/v2/modules/workers/protocol.md#wrk-007)
- [WRK-008](../../../docs/v2/modules/workers/protocol.md#wrk-008)
- [ARCH-009](../../../docs/v2/architecture/terminology.md#arch-009)
- [0032/0001/0100. Станция для положительного контроля](../0001-task-_-event-program/0100-tests.md#станция-для-положительного-контроля)
- [0032/0003/0100. Общий стенд событий](../0003-task-_-event-turns/0100-tests.md#общий-стенд-событий)
- [0032/0003/0100. Два маршрута](../0003-task-_-event-turns/0100-tests.md#два-маршрута)
- [Program v1. Подготовленный модуль](../../../docs/v2/modules/engine/events.md#подготовленный-модуль-program-v1)
- [0031/0004. Подтверждение анализа и сброс потерянной роли](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md#подтверждение-анализа-и-сброс-потерянной-роли)
- [0032/0002. Вход EW-01 и границы EW-05](../0002-task-_-event-runtime/0100-tests.md#вход-и-наблюдение)
- [0032/0002. Завершение канала EW-04](../0002-task-_-event-runtime/0100-tests.md#завершение-канала-ew-04)
