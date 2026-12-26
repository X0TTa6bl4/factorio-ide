---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/local.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ./0000-local.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Подтвердить локальную запись и повторное открытие

[Контракт и критерии](./0000-local.md) · [Входы и регрессия](../0000-application.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/application/local.test.mjs` (integration, default, Chromium).

Использовать два настоящих контекста страницы в одном профиле Chromium на одном origin с разными writer и общей изолированной базой испытания. Подтверждать фактическую запись IndexedDB отдельным читателем в другой вкладке, не результатом save. Открывать настоящий DocumentFile с незавершёнными configuration и events. Проверять поля и точные байты UTF-8 по независимому эталону. Срыв транзакции проводить до её завершения с фиксацией события abort. Технический сценарий отказа quota различать с фактическим исчерпанием хранилища. Не изменять пользовательские данные.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `SL-01` | Подать корректный V2 с обоими незавершёнными текстами, сохранить, экспортировать и открыть повторно | Реально прочитаны все байты двух текстов, первая версия слота v=1. В документе нет sessionId, D, истории, учётных данных и настроек. В новой сессии r=0 с исходной v. |
| C1 | `SL-02` | При работающем F передать неверный UTF-8, заголовок, неизвестную версию и дерево. Отдельно отклонить корректную замену с несохранённым вводом | Отличить invalid-file, unsupported-version и конкретный отказ Project. Действующие текст, прогон и права целы после каждого отказа и отмены. |
| C1 | `SL-03` | Ввод в 0 и 200 мс, проверить соседние точки для 500,600,1200. До commit удержать ответ. Повторить на реальных часах | Сразу pending. На 500 локальная проверка, с 600 одна запись, на 1200 один полный анализ. До завершения транзакции нет saved. Сроки от последнего ввода сохранены. |
| C1 | `SL-04` | Удержать подтверждение базы до 1500 при последнем вводе в 0. Пока идёт сохранение R7, принять R8 | При готовности один запуск каждой просроченной операции. Успех для R7 обновляет v и confirmed, R8 остаётся pending до собственного решения. Повтор не создаёт вторую запись R7. |
| C1 | `SL-05` | Отдельно при удержанном prepared вызвать save, export и close, после вызова продолжить набор. Отказаться от закрытия с новым остатком | Предшествующая правка входит в целевую R. Экспорт отдаёт точные байты, поздняя правка не исчезает и не считается сохранённой старым решением. Отмена закрытия сохраняет продолжение. |
| C1 | `SL-06` | Сохранить View и настройки, повторить после отказа записи предпочтений. Очистить слот с подтверждением и открыть заново | Положение хранится отдельно. Ошибка предпочтений не меняет документ и v. После clear метка пустого слота с v+1, отсутствует удаление данных других областей. |
| C2 | `SL-07` | Прервать транзакцию и отдельно получить quota либо unavailable. При каждом отказе открыть текущую запись другим читателем. Вызвать export из памяти | На носителе предыдущие полные байты и v. Одна неблокирующая ошибка, нет бесконечной автозаписи. Экспорт содержит свежий текст. Новая правка и явная команда допускают следующую попытку. |
| C2 | `SL-08` | В обеих вкладках исходная v=9. Соревнующиеся записи с разными телами. Удержать уведомление, восстановить видимость. Повторить со своим и старым уведомлением | Ровно одна v=10, проигравший получает conflict и сохраняет свой ввод. При возврате версия перепроверена без уведомления. Старые и свои события игнорируются. |
| C2 | `SL-09` | При v=10 выбрать по одному keep, take и download. Для каждого отдельно создать третье решение v=11 до выбора | Без новой записи keep делает проверяемую v=11, take открывает проверенный кандидат, download отдаёт местные байты, не снимая конфликт. При изменении v не применять устаревший выбор замены. |
| C2 | `SL-10` | Вызвать pagehide до готовности снимка, после подготовки и после commit. Открыть в другой вкладке | На main нет сборки или ожидания. Доступен только последний завершённый документ либо пустой старт. Уход сам по себе не даёт подтверждения. |
| C2 | `SL-11` | C09. Во время активной транзакции отменить расчёт и править текст после начала commit шага | У принятого тика одна фиксация, транзакция подтверждена ровно за свою R, следующая правка не исчезла, отменённый анализ не опубликован. |
| C2 | `SL-12` | Потерять ProjectWorker после отправки записи до подтверждения, повторить с известным abort | При потере исход неизвестен до отдельного чтения, нет автоматической повторной записи. Известный abort не переводит старое содержимое в текущий успех. |

При переносе проверить [K11 и K12](../../../docs/v2/testing/cases.md). Сохранить действия конфликта по [STO-005](../../../docs/v2/modules/storage/README.md#sto-005). Физическое скачивание, действия виджета и оба адреса проверяются дальше у потребителя.

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-application.md#версии-и-проверки). `test-controls` — только SL-00. На принятом API Storage записать и независимо прочитать сигнальный текст, затем отклонить преждевременное подтверждение, прежние bytes с новой v и устаревший выбор диалога в копии наблюдений.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/application/local.test.mjs --name SL-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 выполнить локальные cases, а также полные regression, architecture и registry. В 0300 и на корне выполнить все пять проверок, включая carrier на завершённом файле.

```sh
./dev/f-logic --timeout 900 test:select --file test/integration/application/local.test.mjs --name SL-00 --name SL-01 --name SL-02 --name SL-03 --name SL-04 --name SL-05 --name SL-06
```

- `cases` — весь новый файл, 13 имён. SL-00, SL-01, SL-02, SL-03, SL-04, SL-05, SL-06, SL-07, SL-08, SL-09, SL-10, SL-11, SL-12.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `carrier` — все уже принятые случаи производителя в test:full. Проверить [порядок передачи](../0000-application.md#допуск-потребителей).

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/application/local.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
./dev/f-logic --timeout 3600 test:full
```

## Критерии приёмки

- [ ] `test-controls` выполняет только SL-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
