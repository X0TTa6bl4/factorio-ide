---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, measurement
files: src
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, test/fixtures/engine-history
parent: ../0000-engine-history.md
predecessor: ../0003-task-_-baseline/0000-baseline.md
created: 2026-12-26
updated: 2026-12-26
---

# 0033/0004. Выборочная активация и адресная передача изменений

[Границы эпика](../0000-engine-history.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

После [0003](../0003-task-_-baseline/0000-baseline.md) на проверенной версии. [Шаг](../../../docs/v2/modules/engine/simulation.md) · [Условия измерения](../0003-task-_-baseline/0100-tests.md#измерения).

Проверить и довести существующий единственный расчёт. Выбирать читателей отдельных каналов и всей сети по изменению суммы, учитывать события, таймеры, удержание, истечение импульса и начальную публикацию. Отдельно учитывать изменившиеся вклады при прежней сумме. Работать на срезе t и публиковать только завершённый t+1. Сохранить историю и корректность Back. Если требуемая граница уже выдержана, зафиксировать измерения без искусственного переписывания алгоритма.

## Критерии приёмки

- [ ] C1. Активации по данным и топологии. HS-01, HS-02, HS-03.
- [ ] C2. Время, события и полное будущее после восстановления. HS-04, HS-05.
- [ ] C3. Объём дельт и сопоставление с версией A. HS-06, HS-07, HS-08.

## План

- [ ] [0100. TESTS — Планировщик и стоимость шага](./0100-tests.md)
- [ ] [0200. Выборочная активация и адресная передача изменений](./0200-scheduler.md)

## Проверка

Написать и запустить [кейсы](./0100-tests.md#проверки) до изменения продукта. Все критерии подтверждает шаг 0200 на [итоговой выборке](./0100-tests.md#итоговый-green). На корне сверить фактическое покрытие и результат с принятой версией. Артефакты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства).

## Наследуемый контекст

- [Контракт](#контракт)
- [Критерии приёмки](#критерии-приёмки)
- [Проверка](#проверка)
- [Шаг и ошибка](../../../docs/v2/modules/engine/simulation.md#шаг-и-ошибка)
- [ENG-007](../../../docs/v2/modules/engine/circuit.md#eng-007)
- [0033/0003. Независимый эталон HR](../0003-task-_-baseline/0100-tests.md#проверки)
- [0033/0003/0100. Измерения](../0003-task-_-baseline/0100-tests.md#измерения)
- [0033/0003/0100. Состав](../0003-task-_-baseline/0100-tests.md#состав)
- [0033/0003/0100. Версии и протокол](../0003-task-_-baseline/0100-tests.md#версии-и-протокол)
- [Обязательные структурные бюджеты](../../../docs/v2/testing/performance.md#обязательные-структурные-бюджеты)
- [Методика сравнения](../../../docs/v2/testing/performance.md#методика-сравнения)
- [0030/0005. Время и параметры KT-06](../../0030-epic-_-engine-devices/0005-task-_-random-time/0100-tests.md#проверки)
