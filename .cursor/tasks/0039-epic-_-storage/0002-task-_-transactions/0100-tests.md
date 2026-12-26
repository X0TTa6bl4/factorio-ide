---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/storage/codec.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/unit/smoke.test.mjs, test/integration/storage/transactions.test.mjs, test/fixtures/storage, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-transactions.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Записать версию слота одной транзакцией

[Контракт и критерии](./0000-transactions.md) · [Входы и регрессия](../0000-storage.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/storage/transactions.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Провести опыты на двух независимых соединениях одного origin и контекста Chromium. Фиксировать фактические object store, транзакции, события request и transaction, прочитанные v, ID, все байты, доступность чужой области. Для тестового writer A, B взять разные UUID. До опыта открыть и прочитать прежнее состояние независимым клиентом. Временные барьеры не должны менять жизненный цикл транзакции.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `LT-01` | Открыть новый слот V2 и создать записи другой области и контрольного ключа V1. Записать A с expectedV=0, прочитать через второе соединение | Изначально v=0 и record=null. После complete первая запись v=1 и точная R. В другой вкладке того же проекта доступен тот же слот. Другие области не изменены. |
| C1 | `LT-02` | Успешно выполнить put. В обработчике его success прервать реальную активную транзакцию до complete. Отдельно позволить ей завершиться | При abort нет успеха и уведомления о commit. Другой клиент читает полную предыдущую v и байты. При завершении ровно одна новая версия. |
| C1 | `LT-03` | По отдельности получить quota и unavailable. После каждого открыть слот заново доступным соединением | Различимые отказы, нет повышения v. Предыдущая запись цела. Для моделируемого исключения указан источник и отдельно доказан реальный откат транзакции. |
| C1 | `LT-04` | У двух соединений общая прочитанная v=9. Одновременно записать два разных проекта с expectedV=9. Поменять порядок выдачи доступа и повторить | Одно complete с записью 10, другая команда получает conflict. Ровно один полный снимок без смешения полей и байтов. Это верно и для первой записи нового projectId. |
| C2 | `LT-05` | Потерять подтверждение записи 9→10, закрыть соединение, повторить с тем же ID, writer, исходной v, R и байтами на новом соединении | Вернулись v=10 и прежняя confirmed. Ни второй замены, ни v=11, ни повторного уведомления об изменении. |
| C2 | `LT-06` | С тем же ID по отдельности изменить expectedV, writer, projectId, sessionId, r, один байт либо заменить write на clear | Каждый случай invalid-input. Точная исходная запись цела. Положительный повтор ещё даёт прежний ответ. |
| C2 | `LT-07` | Записать с другим ID версию 11. Вернуть пакет, ранее записавший 10, и отдельно другую операцию с expectedV=10 | Обе команды со старой базой дают conflict. Версия и содержимое 11 не изменены, старое решение не выдано вместо текущего. |
| C2 | `LT-08` | Очистить полную v=10. После повторного соединения подать тот же clear с ожидаемой 10, затем изменить writer. Попробовать write с v=0 и с v=11 | Пустая отметка v=11. Повтор вернул 11 без эффекта, подмена отклонена. Начальная база конфликтует, с верной базой получена 12. Соседний слот цел. |
| C2 | `LT-09` | Прочитать действующие слоты через bootstrap для отсутствия, пустой отметки и записи. Подменить expectedV и отдельно испортить документ | Реальные варианты LC-10. На несовпадении conflict без кандидата, повреждение не открывает проект. Прежняя S остаётся, повтор bootstrap доступен. |
| C3 | `LT-10` | Записать View для двух проектов с теми же ID разделов, двух разделов одного проекта и обоих видов документов, включая обратное выделение. Перезагрузить клиент | По каждому ключу читаются точные anchor, head, scrollTop и scrollLeft. Смена sessionId не теряет положение. История Undo не сохраняется. |
| C3 | `LT-11` | Сохранить выбранный Doc, размеры и перенос, формат, открытые группы и папки. Снять прежний раздел из актуального проекта | Читаются применимые настройки. Удалённый Doc не стал другим документом по имени. Записи предпочтений не изменили v, R и байты документа. |
| C3 | `LT-12` | Получить повреждённое положение, включая границу внутри 😀, либо отказать чтению и записи предпочтения. Повторить открытие, выбор и сохранение документа | Неверная позиция не применяется. Без пригодного положения используются штатные значения Editor. Сам документ открывается и сохраняется независимо. |
| C3 | `LT-13` | Разорвать соединение после фактического commit. Прочитать слот независимым клиентом, сверить поля с Prepared и открыть его снова | Проверена последняя целая запись. В новом проекте r=0 при сохранённой базе v. Записанная R описывает происхождение и не даёт прав в новой сессии. |

Для quota при недоступности управления квотой стенда воспроизвести подаваемый адаптеру QuotaExceededError на точной стадии запроса с обязательным abort настоящей транзакции и проверкой старой записи. Отметить отдельно, проверялось ли естественное исчерпание носителя. При проверке гонки запускать обе команды после совместного чтения v до создания пишущих транзакций. Не ожидать, что две пишущие транзакции одновременно прочитают одну базу в одном хранилище.

## До реализации

Внести путь тестового файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-storage.md#версии-и-проверки). `test-controls` — только LT-00. В настоящем IndexedDB доказать success запроса перед abort транзакции. Проверить, что наблюдатель отличает complete от преждевременного успеха, видит одно изменение байта и различает v=0 и пустую v=11.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/storage/transactions.test.mjs --name LT-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Сопоставить все варианты с независимым наблюдением по действующей ревизии.

- `cases` — весь новый файл, 14 имён. LT-00, LT-01, LT-02, LT-03, LT-04, LT-05, LT-06, LT-07, LT-08, LT-09, LT-10, LT-11, LT-12, LT-13.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/storage/transactions.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/storage/codec.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/ui-component/ui/shell.test.mjs --file test/unit/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только LT-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
