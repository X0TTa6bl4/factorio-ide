---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-workers.md
predecessor: ../0003-task-_-cancellation/0000-cancellation.md
created: 2026-12-26
updated: 2026-12-27
---

# 0031/0004. Выполнить схему через SimulationWorker

## Контракт

После [0003](../0003-task-_-cancellation/0000-cancellation.md) на принятой версии. До начала сверить реальные входы [0029](../../0029-epic-_-engine-circuit/0003-task-_-simulation/0000-simulation.md) и [0030](../../0030-epic-_-engine-devices/0000-engine-devices.md) по WS-00. При расхождении сигнатуры или значений вернуть проблему владельцу. В модульном `src/application/simulation-worker.js` связать только публичные `src/workers/index.js`, `src/catalog/index.js` и `src/engine/index.js`. Рабочая точка загружается по URL относительно модуля. В политике разрешить эти связи именно этому файлу. У библиотеки отсутствуют браузерные зависимости и импорты транспорта.

## Операции SimulationWorker

Для [WRK-011–012](../../../docs/v2/modules/workers/roles.md#wrk-011) использовать канал 0001. Ниже указаны op, закрытый payload и успешное значение внутри Result. У изменяющих команд обязателен operationId. Подлинность роли определяется подтверждённым портом. Клиент страницы не отправляет load или данные исполнения событий.

| op | От кого и с чем | Эффект и выход |
|---|---|---|
| load | Только AnalysisWorker, `R & {analysisId:uuid,schemeId:uuid,definition:Definition}` | Проверить Scope и совпадение schemeId. В фоне вызвать Catalog.open(profile,load), getEngineData и Engine.createCircuit. Ответ `R & {analysisId,schemeId}` после готовности всей схемы. На страницу нет Facts, Definition или зеркала |
| createSimulation | Клиент, `{analysisId}` | `await circuit.createSimulation()` создаёт независимую границу 0. Успех null. Схеме без событий EventWorker не нужен |
| step | Клиент, `{analysisId,count?:pos}` | `await sim.step(count)`, по умолчанию 1. Вернуть исходное решение с runId, completed, tick, version и stop |
| reset | Клиент, `{analysisId}` | Освободить прогон, отозвать старое поколение, оставить исправный Circuit. Успех null. Это освобождение экземпляра в адаптере, API истории и reset движка появятся в 0033 |
| read, getContributions | Клиент, `{analysisId,networkId,channel}` | Соответствующее [чтение Engine](../../../docs/v2/modules/engine/simulation.md), i32 и упорядоченные вклады |
| getDeviceState, getChanges | Клиент, `{analysisId,id}` и `{analysisId,base}` соответственно | Прямой результат getDeviceState(id) либо getChanges(base) |

После приёма load повтор такого же schemeId для эквивалентной схемы сохраняет прогон при новом analysisId. При ином schemeId старый прогон закрыть после успешной сборки. Ошибка сборки не заменяет последнюю исправную схему. Чужой или старый контекст — stale, несовпадение вложенных полей — invalid-input, чтение и шаг до запуска — not-ready. Изменения последовательно, конкурентная команда до решения — busy. Ни один шаг не заменяется вводом.

Потеря исполнителя — worker-lost через onFault и недоступный прогон (lost). На клиентской стороне подключения запретить шаг и чтение до явного reset по последнему принятому analysisId. При гибели Worker reset освобождает остатки привязки на живой стороне. После него нужны новый acquire, новые порты, подлинный load и новый запуск. Поздний ответ не отдавать в apply. Передачу состояния в Workspace и выбор видимости показаний выполняет 0037. Сигнал отмены до commit при исполнении события и неподтверждённый откат — 0032.

Сброс потерянной Simulation выполняется в том же Scope на живом менеджере. Клиент сверяет analysisId, менеджер сверяет Scope и потерянную epoch. Только после этого можно снова запросить роль Simulation. Повтор старого сброса не затрагивает новую привязку. Соседние роли продолжают работу. Освобождение всего проекта через release остаётся окончательным.

## Критерии приёмки

- [ ] C1. Настоящий процесс, контролируемые импорты и прямая загрузка с версией. WS-01, 05–06 и WA-02 в 0200.
- [ ] C2. Сопоставимые границы шага, вклады и отказы. WS-02–04, 07 в 0200.
- [ ] C3. Согласование сессии, одновременная отмена чтения, потеря исполнителя и Reset. WS-08–11 в 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Загрузить Circuit и подтвердить шаг через рабочий Worker](./0200-simulation.md)

## Проверка

Подготовить и запустить [все кейсы](./0100-tests.md#тест-кейсы) до изменения продукта. Принимать корень по [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить наблюдения каждого варианта с фактическим завершением. Доказательства корня в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
