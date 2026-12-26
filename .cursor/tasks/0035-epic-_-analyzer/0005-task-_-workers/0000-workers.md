---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, timing
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/analyzer/workers.test.mjs, test/fixtures/analyzer, test/fixtures/engine-events, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-analyzer.md
predecessor: ../0004-task-_-assistance/0000-assistance.md
created: 2026-12-26
updated: 2026-12-26
---

# 0035/0005. Доставить актуальный анализ и прервать заменённый расчёт

## Контракт

По [согласованным входам](../0000-analyzer.md#входы-и-исполнители) подключить `src/application/analysis-worker.js`, `src/application/editor-worker.js` и `src/application/analysis-schedule.js`. Первый и второй собирают свои экземпляры [Analyzer](../0001-task-_-configuration/0000-configuration.md) и [Assistant](../0004-task-_-assistance/0000-assistance.md) с реальным Catalog. Третий координирует команды и применяет только текущие результаты. Точка подключения для [0036](../../0036-epic-_-editor/0000-editor.md) и [0037](../../0037-epic-_-application/0000-application.md) без зависимости от страницы. В этой задаче до шага симуляции доводить схемы без событий. Поставка Program и запуск в 0006.

Использовать [жизненный цикл 0031](../../0031-epic-_-workers/0002-task-_-lifecycle/0000-lifecycle.md#контракт). Подтвердить по принятой ревизии сигнатуры createWorkers, acquire, connect, client, release и bindWorker. start получает role, scope, epoch и mode, до bootstrap Project scope=null. Через manager.client открыть клиентские каналы, через manager.connect оба конца каждой прямой пары. В bindWorker.connect создать канал с epoch получателя to. Сверить типы операций, проверку входа, аргументы handle и уступку управления с принятой [отменой 0031](../../0031-epic-_-workers/0003-task-_-cancellation/0000-cancellation.md#контракт). Отделять отказ onFault от неизвестного исхода незавершённой записи. При recover дождаться переустановки портов и базы. Не заменять менеджер вторым транспортом.

### Направления и готовность

Использовать [конверт 0031](../../0031-epic-_-workers/0001-task-_-protocol/0000-protocol.md), проверить направление в момент подключения и форму каждого payload, включая совпадение дублированных меток. При изменяющей операции обязателен operationId, при повторе той же передачи сохраняются все исходные поля. Вложенный requestId в Cursor равен requestId запроса. Точное успешное значение оборачивается один раз в Result.

| Отправитель → получатель | Операции и ответы |
|---|---|
| Project → Editor, Analysis | [snapshot и change](../../0034-epic-_-project/0004-task-_-worker/0000-worker.md#прямые-получатели) по отдельному порту на каждую роль. Успех null. При base-mismatch один свежий snapshot от Project только на пострадавший порт. При gap сверка и новый канал |
| Клиент → Editor | input, pending, settle с [привязкой префикса](../0004-task-_-assistance/0000-assistance.md#подтверждение-префикса). Для pending и settle передавать projectOperationId пакета в payload. При вызове Assistant передать его как operationId. У каждой служебной команды собственный транспортный operationId. У вложенного результата Project сверить метку именно с projectOperationId. Чтения highlight, complete, validate, format передают именованные аргументы методов в записи. Возвращать их результаты. Команда проверки видимого диапазона не содержит текст документа |
| Клиент → Analysis | analyze с R, profile и version. Полный Analysis остаётся в Worker. Клиенту возвращать только R, analysisId, status, diagnosticsCount и при успехе schemeId. diagnostics с {analysisId,offset:nat,limit:pos} возвращает {total:nat,items:Diagnostic[]} по порядку полного Analysis. resolve с analysisId и target возвращает Source. Ответ другой публикации — stale |
| Analysis → Editor | index с R и согласованным набором символов либо отзыв индекса по 0004. Успех null. Не передавать Definition, источники всего проекта и Program |
| Analysis → Simulation | Только valid через [load](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md#контракт). Подтверждение по R, analysisId и schemeId. Сохранение прогона только при доказанной эквивалентности |

До **обоих подтверждений** не отдавать клиенту готовность, адреса, сетевые подсказки, диагностику либо чтение новой публикации. Если зеркало отстаёт, ждать подтверждения той же R перед установкой, не терять принятое изменение. При ошибке анализа отозвать индекс, показать только актуальную диагностику invalid, не загружать частичную Definition. Старый прогон не становится доступным по старому analysisId. Обновлять потребителей согласованно. При срыве одной доставки запретить частичную готовность до общей сверки. Не вызывать параллельный analyze для другой поверхности.

### Расписание

Сроки [ANL-001](../../../docs/v2/modules/analyzer/README.md#anl-001) считать от последней местной правки. Подсказки и подсветка без задержки. Локальная проверка через 300 мс либо сразу по завершению значения, один вызов. Ввод сразу закрывает допуск к шагу и отзывает устаревшие чтения. Для полного анализа дождаться 1000 мс и подтверждения всех нужных пакетов и баз. При позднем подтверждении не добавлять вторую задержку. При тождественном итоговом тексте без смены R и D восстановить применимость прежней успешной публикации после сверки. Сохранение не меняет срок, структурная команда при чистом вводе требует немедленного анализа принятой R. Отменять по [WRK-007](../../../docs/v2/modules/workers/protocol.md#wrk-007) внутри вычисления, до кеша и до доставки. Отдельно перепроверять актуальность в месте применения.

## Критерии приёмки

- [ ] C1. Реальные роли, таблица направлений, префикс и объём обмена. AW-01–05 и AA-02 в 0200.
- [ ] C2. Часы от ввода, публикация и восстановление. AW-06–10 в 0300.
- [ ] C3. Ограничение работы и очереди в обоих режимах. AW-11–14 и AM-01 в 0400.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Подключить настоящие фоновые роли](./0200-workers.md)
- [ ] [0300. Проверить расписание и согласованность публикации](./0300-schedule.md)
- [ ] [0400. Остановить заменённый анализ внутри работы](./0400-cancellation.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
