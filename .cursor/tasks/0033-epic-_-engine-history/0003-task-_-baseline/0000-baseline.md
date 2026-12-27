---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, measurement
files: src
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, test/fixtures/engine-history
parent: ../0000-engine-history.md
predecessor: ../0002-task-_-checkpoint/0000-checkpoint.md
created: 2026-12-26
updated: 2026-12-26
---

# 0033/0003. Независимый расчёт и исходные измерения

[Границы эпика](../0000-engine-history.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

После [0002](../0002-task-_-checkpoint/0000-checkpoint.md) на проверенной версии. [Эталон E08–E12](../../../docs/v2/testing/cases.md) · [Измерения](../../../docs/v2/testing/performance.md#tst-005).

Подготовить только тестовый эталон и измерить принятую версию после 0002 до изменения планировщика. Эталон получает те же Definition и начальные данные, на каждом шаге независимо обходит все устройства и строит новую таблицу вкладов и сумм. Не использовать производственные активации, кеши, дельты, откат или результаты проверяемого шага для ожидаемой выдачи. В src ничего не менять. Дефект вернуть владельцу до фиксации базы.

## Критерии приёмки

- [ ] C1. Изолированный эталон и отрицательный контроль. HR-01, HR-02.
- [ ] C2. Постоянный корпус, повтор и перенос. HR-03, HR-04, HR-05.
- [ ] C3. Воспроизводимые входы измерений и исходная серия A. HR-06.

## План

- [ ] [0100. TESTS — Эталон и версия A](./0100-tests.md)
- [ ] [0200. Независимый расчёт и исходные измерения](./0200-baseline.md)

## Проверка

Написать и запустить [кейсы](./0100-tests.md#проверки) до изменения продукта. Все критерии подтверждает шаг 0200 на [итоговой выборке](./0100-tests.md#итоговый-green). На корне сверить фактическое покрытие и результат с принятой версией. Артефакты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства).

## Наследуемый контекст

- [Контракт](#контракт)
- [Критерии приёмки](#критерии-приёмки)
- [Проверка](#проверка)
- [Шаг и ошибка](../../../docs/v2/modules/engine/simulation.md#шаг-и-ошибка)
- [Engine и события](../../../docs/v2/testing/cases.md#engine-и-события)
- [TST-005](../../../docs/v2/testing/performance.md#tst-005)
- [Обязательные структурные бюджеты](../../../docs/v2/testing/performance.md#обязательные-структурные-бюджеты)
- [Методика сравнения](../../../docs/v2/testing/performance.md#методика-сравнения)
- [0030/0005. Время и параметры KT-06](../../0030-epic-_-engine-devices/0005-task-_-random-time/0100-tests.md#проверки)
