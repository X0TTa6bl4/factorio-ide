---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs
parent: ../0000-engine-history.md
created: 2026-12-26
updated: 2026-12-26
---

# 0033/0001. Обратимые тики, Back и ветвление истории

[Границы эпика](../0000-engine-history.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

Требуется архитектурный допуск [0032](../../0032-epic-_-engine-events/0000-engine-events.md) к потребляемой версии. [ENG-011](../../../docs/v2/modules/engine/simulation.md#eng-011) · [EF-01](../../0032-epic-_-engine-events/0004-task-_-event-faults/0100-tests.md#guard-scenario)

История принадлежит конкретному Simulation. Сохранять одну обратимую запись на завершённый тик. Реализовать historyTicks, historySnapshot, back и recall с полной заменой состояния EventWorker через restore. Восстанавливать будущие активации, удержание, таймеры и почту вместе. Не повторять constructor или выполненные отправки. Пока перенос между экземплярами относится к 0002.

## Критерии приёмки

- [ ] C1. Глубина истории и обратимые состояния. HB-01, HB-02, HB-03.
- [ ] C2. Ветка и выдача снимка. HB-04, HB-05.
- [ ] C3. Ошибка, почта и события. HB-06, HB-07, HB-08.

## План

- [ ] [0100. TESTS — История](./0100-tests.md)
- [ ] [0200. Обратимые тики, Back и ветвление истории](./0200-history.md)

## Проверка

Написать и запустить [кейсы](./0100-tests.md#проверки) до изменения продукта. Все критерии подтверждает шаг 0200 на [итоговой выборке](./0100-tests.md#итоговый-green). На корне сверить фактическое покрытие и результат с принятой версией. Артефакты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства).
