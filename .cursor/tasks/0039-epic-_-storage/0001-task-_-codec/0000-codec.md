---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/storage, .cursor/docs/v2/modules/workers/protocol.md, .cursor/docs/v2/modules/project, .cursor/docs/v2/modules/application, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/unit/smoke.test.mjs, test/contract/storage/codec.test.mjs, test/fixtures/storage, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-storage.md
created: 2026-12-26
updated: 2026-12-26
---

# 0039/0001. Подготовить документ и проверить кандидата

## Контракт

По [STO-001–002](../../../docs/v2/modules/storage/README.md#sto-001) реализовать `encode(Snapshot) → Prepared`, `decode(bytes) → Content` с [правилами ответа](../0000-storage.md#владельцы). Единственный внешний документ — DocumentFile. Внутренняя R принадлежит Prepared. Для фактического открытия использовать существующие [Project.open и Catalog](../../0034-epic-_-project/0004-task-_-worker/0000-worker.md#кандидат-и-клиент). Весь путь проверки и подготовка выполняются в фоне. При первом чтении не выполнять код событий.

### Передача до Scope

На действующей версии разрешена согласованная правка обеих сторон [0031/0001](../../0031-epic-_-workers/0001-task-_-protocol/0000-protocol.md) и [0031/0002](../../0031-epic-_-workers/0002-task-_-lifecycle/0000-lifecycle.md). В `src/workers/protocol.js` сверить data и отправку одноразового bootstrap. В `src/workers/lifecycle.js` сверить извлечение кандидата на клиенте и в bindWorker. Зафиксировать фактические функции принятой версии. Сохранить protocol=1, прежние envelope и ответ Result с исходным requestId. Не добавлять параметров к open и create, у них прежний результат R ровно из трёх полей.

- Только для op=decode принять на предметной границе закрытый payload `{bytes:ArrayBuffer}` либо `{slot:id,expectedV?:nat}`. Вторая форма подключается к настоящему носителю в 0002. В 0001 проверить допустимость обмена в обе стороны с контролируемым получателем, без выдачи фиктивного слота в продукте. Сторона отправки передаёт владение отдельным массивом байтов точной длины через transfer. Кодек внутри ProjectWorker получает Uint8Array. Не разрешать произвольные объекты или перенос портов. Общий транспорт не проверяет предметные имена полей. Условный payload WP-01 остаётся допустимым только как транспортный пример.
- Только в жизненном цикле decode успешная нагрузка `{candidate:R|null,v:nat|null}`. Для байтов — проверенный кандидат и v=null. Для слота — считанная v и проверенный кандидат либо null у пустого слота. Запись с кандидатом требует v>0. У пустого слота не вызывать decide и не менять текущую сессию. Обязательно снять занятость и освободить одноразовый обмен. У непустого действуют прежние решение клиента, проверка идентичности, переключение полномочий и release. Устаревшие или несовместимые ответы не принимаются даже при совпавшем requestId.
- Сохранить единственного ProjectWorker. Не возвращать полной структуры, текстов и Record клиенту. Для выдачи готовых байтов проверять назначенную операцию с binary и передачу отдельного ArrayBuffer в Reply. Не терять источник для повторного экспорта, записи и будущего потребителя Drive. В 0003 доказать рабочий путь export(R).

## Критерии приёмки

- [ ] C1. LC-01–06 подтверждают единую структуру, точные тексты, файлы станций и независимую чувствительность. Шаг 0200.
- [ ] C2. LC-07–10 и LG-01–02 проверяют узкое изменение протокола и владение. Шаг 0300.
- [ ] C3. LC-11–12 подтверждают выбор, сохранность действующей S и смену прав. Шаг 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Проверить кодек и владение данными](./0200-codec.md)
- [ ] [0300. Принять кандидата через bootstrap](./0300-bootstrap.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
