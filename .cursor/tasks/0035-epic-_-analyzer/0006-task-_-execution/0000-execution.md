---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/integration/analyzer/execution.test.mjs, test/fixtures/analyzer, test/fixtures/engine-events, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/engine-history, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-analyzer.md
predecessor: ../0005-task-_-workers/0000-workers.md
created: 2026-12-26
updated: 2026-12-26
---

# 0035/0006. Исполнить результат анализа через изолированный порт

## Контракт

После [0032](../../0032-epic-_-engine-events/0000-engine-events.md) и [0033](../../0033-epic-_-engine-history/0000-engine-history.md) проверить полные тексты через оба [маршрута](../../0032-epic-_-engine-events/0003-task-_-event-turns/0100-tests.md#два-маршрута). Один в доверенном Worker с прямым Engine, другой через действующие каналы [0005](../0005-task-_-workers/0000-workers.md). На обоих получать Definition от настоящего Analyzer. Для событий обязателен настоящий изолированный EventWorker. Не ждать Editor, пользовательскую страницу, чтение файла или Storage. Не вводить новый язык, второй исполнитель и прямой импорт тестовых данных в продукт.

### Происхождение Program

Применить [Q28](../../0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу) и единственный [допуск 0032](../../0032-epic-_-engine-events/0002-task-_-event-runtime/0000-event-runtime.md#допуск-и-загрузка). В прикладном пути доверенную подготовку теперь даёт AnalysisWorker. Фиксированная выдача для EW остаётся в отдельном тестовом окружении, недоступна прикладному пути. Не менять EventPort, права гостя, правила [WE](../../0031-epic-_-workers/0005-task-_-event-port/0000-event-port.md#граница-посредника) и ограничения политики импорта.

- В момент подтверждённого подключения выделить прямой канал от роли Analysis к доверенному посреднику, отдельно от prepare и load. По нему только поставка проверенного `R & {analysisId,schemeId,program}` со своим operationId и ответ о принятии с null. Не пересылать команды из гостя. Доверие определяется подключённым источником и контекстом, флаг, строка кода и адрес из документа не принимаются. Не передавать полную программу через main. Перезапуск и смена сессии отзывают старую привязку.
- Перед готовностью схемы с событиями дополнительно дождаться этого подтверждения. Использовать проверенный Program соответствующей публикации. Сопоставить весь Program из prepare, не только код и schemeId. Следовать действующим правилам сборки байтов, проверки политики Worker, отзыва URL и отказов 0032. Разрыв до согласования не даёт частичной готовности.
- При эквивалентной правке не вызывать prepare, constructor либо повторный запуск. Связать новую карту с теми же исполняемыми операциями и их проверенным контекстом до выдачи адресов и ошибок. Если соответствие не доказано, запрещено сохранить тот же schemeId. При новом старте использовать доверенную версию целиком. Карты не продлевают права просроченной публикации. Значимая правка завершает старый прогон только после успешного load новой схемы. Ошибка ввода не сбрасывает последнюю исправную историю.

## Критерии приёмки

- [ ] C1. Единственный проверенный маршрут исполнения, подмены, запрет AST и честный отказ при недоступности. AX-01–05, AA-03 в 0200.
- [ ] C2. Маршруты E01–E10 из текстов с независимыми значениями и наблюдением состояния. AX-06–12 в 0300.
- [ ] C3. E11, E12, смена привязки и отказ на реальном шаге. AX-13–16 в 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Проверить происхождение и изоляцию](./0200-admission.md)
- [ ] [0300. Получить одинаковое поведение через два входа](./0300-execution.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
