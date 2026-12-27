---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: .cursor/docs/v2/modules/engine/simulation.md, .cursor/docs/v2/modules/engine/events.md, src
tests: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs
parent: ../0000-engine-history.md
predecessor: ../0001-task-_-history/0000-history.md
created: 2026-12-26
updated: 2026-12-26
---

# 0033/0002. Перенос checkpoint, восстановление и Reset

[Границы эпика](../0000-engine-history.md) · [Матрица V2](../../../docs/v2/testing/cases.md) · [Команды](../../../../dev/README.md#выборочный-запуск)

## Контракт

После [0001](../0001-task-_-history/0000-history.md) на проверенной версии. [Снимки и seed](../../../docs/v2/modules/engine/simulation.md#eng-011) · [EventPort](../../../docs/v2/modules/engine/events.md#eng-014)

Реализовать capture, restore и reset через тот же механизм состояния. Проверить совместимость и полноту до изменения любого владельца. Восстанавливать в готовый Circuit без повторной инициализации событий. Старый транспорт не применяет результат к новой версии. Восстановление из lost посредством checkpoint не заменяет Reset.

## Владение восстановлением

Уточнить контракты [Simulation](../../../docs/v2/modules/engine/simulation.md#eng-011) и [EventPort](../../../docs/v2/modules/engine/events.md#eng-014) в документации и реализовать согласованно. sim.restore принимает только свой runId с его исходным seed. Перенос на готовый Circuit выполняет circuit.restoreSimulation(checkpoint, {historyLimit?,executor?}) через общий код валидации и загрузки, возвращая Result с новым Simulation и историей с перенесённой границы. Избежать создания стартового прогона ради восстановления.

Для свежего EventWorker первая операция после установки транспорта — [restore с init](../../0031-epic-_-workers/0005-task-_-event-port/0000-event-port.md). Программу даёт проверенный Circuit, seed берётся из проверенного снимка. Рабочий порт того же прогона принимает restore без init. Загрузить состояния и почту целиком, инвалидировать зеркало. Нельзя повторно вызвать prepare, constructor или отправить прежнюю почту. Неизвестный исход при потере доменного ответа после отправки restore — outcome-unknown и lost, до Reset продолжение невозможно. При отказе проверки до изменения рабочий экземпляр остаётся доступным.

При первой restore с init действуют те же [условия допуска](../../0032-epic-_-engine-events/0002-task-_-event-runtime/0000-event-runtime.md#допуск-и-загрузка), что для prepare. Сравнить init.program с независимой доверенной публикацией текущей сессии целиком до импорта, проверить происхождение, актуальность R, analysisId и schemeId. Успешная проверка формы Circuit и checkpoint не даёт транспортной копии права на загрузку. После допуска установить поля и последнюю почту без init-функций модуля. При отказе не публиковать прогон или замену состояния и освободить ресурсы кандидата. Внести эти требования в контракт модуля вместе с 0200.

## Критерии приёмки

- [ ] C1. Версия и ветвление снимка. HC-01, HC-02.
- [ ] C2. Проверка целостности и отсутствие побочных эффектов. HC-03, HC-04.
- [ ] C3. Детерминизм и новый запуск. HC-05, HC-06, HC-07, HC-08.

## План

- [ ] [0100. TESTS — Снимки](./0100-tests.md)
- [ ] [0200. Перенос checkpoint, восстановление и Reset](./0200-checkpoint.md)

## Проверка

Написать и запустить [кейсы](./0100-tests.md#проверки) до изменения продукта. Все критерии подтверждает шаг 0200 на [итоговой выборке](./0100-tests.md#итоговый-green). На корне сверить фактическое покрытие и результат с принятой версией. Артефакты в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства).

## Наследуемый контекст

- [Контракт](#контракт)
- [Владение восстановлением](#владение-восстановлением)
- [Критерии приёмки](#критерии-приёмки)
- [Проверка](#проверка)
- [Создание и чтение](../../../docs/v2/modules/engine/simulation.md#создание-и-чтение)
- [Шаг и ошибка](../../../docs/v2/modules/engine/simulation.md#шаг-и-ошибка)
- [EventPort: согласование шага](../../../docs/v2/modules/engine/events.md#eventport-согласование-шага)
- [ENG-014](../../../docs/v2/modules/engine/events.md#eng-014)
- [0031/0004. Операции SimulationWorker](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md#операции-simulationworker)
- [0031/0005. Передача операций](../../0031-epic-_-workers/0005-task-_-event-port/0000-event-port.md#передача-операций)
- [0033/0001. Контракт](../0001-task-_-history/0000-history.md#контракт)
- [0032/0004/0100. Границы 73–75](../../0032-epic-_-engine-events/0004-task-_-event-faults/0100-tests.md#границы-7375)
- [0032. Закреплённые входы и порядок шага](../../0032-epic-_-engine-events/0000-engine-events.md#порядок-шага)
- [0031/0004. Приём анализа и сброс роли](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md#подтверждение-анализа-и-сброс-потерянной-роли)
- [Этап 6. Карта переноса проверок V1](../../../docs/v2/stage-6-review.md#614-переход-от-проверок-v1)
- [0032. Источник доверенной публикации](../../0032-epic-_-engine-events/0000-engine-events.md#граница-исполнения)
- [0032/0002. Допуск и загрузка](../../0032-epic-_-engine-events/0002-task-_-event-runtime/0000-event-runtime.md#допуск-и-загрузка)
- [Program v1. Загрузка без init при восстановлении](../../../docs/v2/modules/engine/events.md#подготовленный-модуль-program-v1)
- [0033/0001. Перенос HIST и наблюдения HB](../0001-task-_-history/0100-tests.md#проверки)
