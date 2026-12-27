---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs
tests: test/integration/engine/event-turns.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs
parent: ../0000-engine-events.md
predecessor: ../0002-task-_-event-runtime/0000-event-runtime.md
created: 2026-12-26
updated: 2026-12-26
---

# 0032/0003. Связать состояние, сигналы и почту с общим тиком

## Контракт

Начать после [принятия 0002](../0002-task-_-event-runtime/0000-event-runtime.md). Связать принятые [Simulation](../../../docs/v2/modules/engine/simulation.md), [EventPort](../../../docs/v2/modules/engine/events.md) и [операции фонового прогона](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md). В src/engine/simulation.js и src/engine/networks.js подключить события к существующему единственному алгоритму шага. В src/application/simulation-worker.js при наличии Event передать executor после подтверждения изоляции. Сохранить поведение четырёх стандартных устройств, не выдавать фиктивные каналы, не рассчитывать события на странице.

В этой задаче провести успешный тик целиком и подтвердить базовые отказы запуска. Сохранять черновик отдельно от границы, публиковать после ответа commit. В 0004 провести отказ последнего устройства, повреждение и гонки. Для событий использовать общий генератор src/engine/random.js из [0030](../../0030-epic-_-engine-devices/0005-task-_-random-time/0000-random-time.md), фазы constructor и step. У каждого экземпляра своя позиция от нуля на читаемом тике. Инициализация seed принадлежит Engine.

## Критерии приёмки

- [ ] C1. Согласованная граница, наследование, контекст, перенос контроля V1. EV-01–EV-03, EV-13, EA-02. Шаг 0200.
- [ ] C2. Удержание, импульс, clear и независимость сетей. EV-04–EV-06, EV-11–EV-12. Шаг 0200.
- [ ] C3. Сообщения, ответ, порядок и дельты входов. EV-07–EV-10. Шаг 0200.
- [ ] C4. Случайность и числовые ограничения в двух фазах. EV-14. Шаг 0200.

## План

- [ ] [0100. TESTS — сценарии и контроль стенда](./0100-tests.md)
- [ ] [0200. Связать состояние, сигналы и почту с общим тиком](./0200-event-turns.md)

## Проверка

До реализации написать и запустить [кейсы](./0100-tests.md#тест-кейсы). На итоговой версии выполнить [все четыре выборки](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить имена и фактические завершения по каждому варианту. Для корня сохранить подтверждения шагов и свои результаты в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).

## Наследуемый контекст

- [Контракт](#контракт)
- [Критерии приёмки](#критерии-приёмки)
- [Проверка](#проверка)
- [ENG-004](../../../docs/v2/modules/engine/README.md#eng-004)
- [Создание и чтение](../../../docs/v2/modules/engine/simulation.md#создание-и-чтение)
- [ENG-009](../../../docs/v2/modules/engine/simulation.md#eng-009)
- [Шаг и ошибка](../../../docs/v2/modules/engine/simulation.md#шаг-и-ошибка)
- [ENG-010](../../../docs/v2/modules/engine/simulation.md#eng-010)
- [ENG-012](../../../docs/v2/modules/engine/simulation.md#eng-012)
- [API события](../../../docs/v2/modules/engine/events.md#api-события)
- [EventPort: согласование шага](../../../docs/v2/modules/engine/events.md#eventport-согласование-шага)
- [0031/0004. Операции SimulationWorker](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md#операции-simulationworker)
- [0031/0005. Передача операций](../../0031-epic-_-workers/0005-task-_-event-port/0000-event-port.md#передача-операций)
- [0030/0005. Контракт](../../0030-epic-_-engine-devices/0005-task-_-random-time/0000-random-time.md#контракт)
- [0032/0001/0100. Станция для положительного контроля](../0001-task-_-event-program/0100-tests.md#станция-для-положительного-контроля)
- [Program v1. Подготовленный модуль](../../../docs/v2/modules/engine/events.md#подготовленный-модуль-program-v1)
- [0031/0004. Подтверждение анализа и сброс потерянной роли](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md#подтверждение-анализа-и-сброс-потерянной-роли)
- [0032/0002. Вход EW-01 и границы EW-05](../0002-task-_-event-runtime/0100-tests.md#вход-и-наблюдение)
- [0032/0001. Матрица EP, включая подмену EP-10](../0001-task-_-event-program/0100-tests.md#матрица-проверок)
- [0032/0002. Дополнительный образец EW-01](../0002-task-_-event-runtime/0100-tests.md#проверка-подготовленной-программы-ew-01)
