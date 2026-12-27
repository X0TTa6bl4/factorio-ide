---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs
tests: test/integration/engine/event-runtime.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs
parent: ../0000-engine-events.md
predecessor: ../0001-task-_-event-program/0000-event-program.md
created: 2026-12-26
updated: 2026-12-26
---

# 0032/0002. Запустить подготовленный модуль в изолированном EventWorker

## Контракт

Начать после [принятия 0001](../0001-task-_-event-program/0000-event-program.md). На [порту 0031](../../0031-epic-_-workers/0005-task-_-event-port/0000-event-port.md) подключить настоящий обработчик подготовленного модуля. Доверенный посредник запускает EventWorker на отдельном origin. Привязка к изолированной среде остаётся в src/application/event-port.js и src/application/event-worker.js. Чистая логика контекста и проверки полей принадлежит Engine и доступна адаптеру только через публичный вход. Правила и типы берутся из [events.md](../../../docs/v2/modules/engine/events.md). Соблюдать [границу исполнения](../0000-engine-events.md#граница-исполнения).

Через createEventPort({scope,channel,executionProfile}) подготовить настоящий порт в SimulationWorker. Проверять prepare, evaluate, commit, discard, close с согласованными payload из 0031. Доменная реализация restore и её проверка относятся к 0033. На этом шаге вызовы из SimulationWorker инициирует тестовый клиент EventPort. Реальный инициатор Simulation подключается в 0003. Внешний watchdog принадлежит доверенной стороне и охватывает весь запрос с момента отправки после готовности канала.

По [решению архитектурного ревью 0031](../../0031-epic-_-workers/media/architecture/decision.json) закрытие и потеря канала должны иметь конечный срок даже при отказе или зависании подтверждения отзыва доступа. Доверенная сторона прекращает работу конкретного EventWorker и закрывает его порт. Успешно принятое решение сохраняет силу. Задержка очистки не должна вызывать повторное исполнение. Проверить на EW-04 и повторить на [EF-12](../0004-task-_-event-faults/0100-tests.md#матрица-проверок) при подключении Simulation.

### Ресурсы второго origin

Для WE-00–WE-10 и EW-00 сохранить [инертный обработчик 0031](../../0031-epic-_-workers/0005-task-_-event-port/0000-event-port.md#граница-посредника) и его исходный список разрешённых файлов. Для EW-01–EW-14 и следующих задач отдельно настраивать тестовый сервер перед созданием контекста. Помимо доверенного frame и скрипта посредника разрешить только src/application/event-worker.js, требуемые по EA-01 публичные входы Engine и Workers с их фактическими зависимостями и одну фиксированную подготовку данного опыта как данные доверенного поставщика. Список точных путей задаёт доверенная сторона до запуска. Целиком каталоги, страницы и данные приложения, другие программы и внешние URL недоступны. Выбор окружения выполняет стенд, из Program его задать нельзя.

### Допуск и загрузка

До [0035](../../0035-epic-_-analyzer/0000-analyzer.md) тестовый сервер даёт доверенному посреднику одну фиксированную подготовку для текущего опыта при настройке окружения. Форма доверенной выдачи — `R & {analysisId:uuid,schemeId:uuid,program:Program}`. В 0035 тот же вход заполняет только AnalysisWorker по выделенному каналу происхождения. Эта выдача независима от prepare и недоступна коду событий. Не добавлять операции EventPort, флаг доверия или URL в Program. Сверять права источника, актуальные метки и весь Program из prepare с отдельно принятой доверенной копией до исполнения.

Загружать штатный скрипт DedicatedWorker с изолированного origin. Только его закрытый загрузчик в `src/application/event-worker.js` после допуска может однократно импортировать нативный модуль. Его байты — UTF-8 из проверенных фрагментов code в порядке modules, между соседними фрагментами один LF, без подстановок из транспортной копии. Поставщик готовит их как единый модуль без выполнения пользовательских тел на верхнем уровне. Сверять загружаемые байты с доверенным эталоном. Создавать одноразовый локальный URL только для этой загрузки в гостевом окружении, отзывать при успехе и при сбое. Произвольный адрес, строка из документа и сам запрос prepare не предоставляют прав. Второго пути прямой загрузки образца нет. Поставщик и загрузчик используют [таблицу events и закрытый контекст](../../../docs/v2/modules/engine/events.md#подготовленный-модуль-program-v1). Проверить форму экспорта и соответствие каждой записи до первого init, при отказе закрыть канал и отозвать URL.

Отдельно проверить [источник Worker](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/worker-src) и [собственную политику скрипта Worker](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers#content_security_policy). Допуск локального модуля ограничить этим окружением. Не ослаблять политику страницы, frame или инертного WE. Не разрешать внешние соединения и произвольное исполнение строк. Без подтверждённого источника или изоляции, в том числе при срыве загрузки, — event-isolation-unavailable. Несовпадение с доверенной подготовкой — forbidden-operation до конструктора.

## Критерии приёмки

- [ ] C1. Подготовка, черновик, фиксация, повтор после discard и очистка. EW-01–EW-04. Шаг 0200.
- [ ] C2. Контролируемая стоимость нативного исполнения, контекст и допустимое состояние. EW-05–EW-10. Шаг 0200.
- [ ] C3. Одна точка загрузки, проверка происхождения, отзыв адреса и реальная изоляция. EW-11–EW-14, EA-01. Шаг 0200.

## План

- [ ] [0100. TESTS — сценарии и контроль стенда](./0100-tests.md)
- [ ] [0200. Запустить подготовленный модуль в изолированном EventWorker](./0200-event-runtime.md)

## Проверка

До реализации написать и запустить [кейсы](./0100-tests.md#тест-кейсы). На итоговой версии выполнить [все четыре выборки](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить имена и фактические завершения по каждому варианту. Для корня сохранить подтверждения шагов и свои результаты в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
