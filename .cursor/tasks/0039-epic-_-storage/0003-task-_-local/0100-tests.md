---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/unit/smoke.test.mjs, test/integration/storage/local.test.mjs, test/fixtures/storage, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-local.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Подтвердить локальную запись нужной ревизии

[Контракт и критерии](./0000-local.md) · [Входы и регрессия](../0000-storage.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/storage/local.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Установить два независимых наблюдения. Одно фиксирует ввод, разрешение клиента, принятие префикса и сообщения, другое регистрирует начало подготовки, транзакции, complete или отказ и независимое повторное чтение. Управляемый клиент не подменяет Project, кодек или носитель. Отдельно провести [LZ-01](../0000-storage.md#измерения-p03).

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `LS-01` | Ввести правки в 0 и 200 мс. Проверить 399,400,401,599,600,601. На 600 при подтверждённой базе дать разрешение | Первое ожидание заменено вторым. Сразу pending. Разрешение на 600 начинает ровно одну запись. Нет ожидания до 1000. До complete фаза saving без нового saved. |
| C1 | `LS-02` | Повторить с ранней подготовкой и отдельно с задержкой базы до 1500 при вводе в 0. Внести правку до готовности устаревшей подготовки | Ранняя подготовка не разрешает запись. После срока готовая база запускается один раз без новой паузы. Просроченная подготовка не выдаёт актуального успеха. |
| C1 | `LS-03` | Выполнить тождественное изменение changed=false. Отдельно сдвинуть только каретку или раскрытие дерева при ранее ожидающей содержательной правке | Изменения представления и тождество не создают новой R и записи, не переносят исходный срок. У тождественного ввода без других правок нет вечного pending. |
| C1 | `LS-04` | При активной записи R7 продолжить набор до будущей R8 и задержать ответ. В отдельном опыте завершить запись и Ack, отложить показ результата 7 и принять следующую правку в Project до показа | Нет второй меняющей команды в занятом канале. Ввод доступен. Завершение 7 продвигает только подтверждённую R и базу v. Ввод сверх неё остаётся pending до своего решения. |
| C2 | `LS-05` | На R7 подготовить снимок. Дать подготовленные данные локальной записи, команде скачивания и контрольному получателю готового документа в разном порядке | Одна стабильная подготовка этой R. Данные каждого назначения побайтно совпадают. Transfer экспортного ArrayBuffer отсоединяет только передаваемый буфер. Источник пригоден для оставшихся получателей. |
| C2 | `LS-06` | Получить abort, quota и unavailable по LT-02,03. Дождаться нескольких прошедших сроков, затем отдельно ввести новый текст или вызвать ручное сохранение | Один отказ Local, последняя успешная v и текст целы, нет бесконечных повторов. Следующая попытка только по новому основанию с текущей базой. |
| C2 | `LS-07` | Запросить export во время отказа Local с обоими незавершёнными текстами. Ввести следующий символ за барьером. Отдельно привести к отказу подготовку именно целевой R | Готовы имя и точные байты до команды. Продолжение сохранено отдельно. Подготовка с ошибкой не отдаёт предыдущий файл. Экспорт не снимает ошибку записи. |
| C2 | `LS-08` | Запросить отсутствующую прежнюю R, чужой Scope и подготовку при неподтверждённом префиксе. Отдельно подменить заголовок принятой операции | Старая R без доступного снимка даёт stale. Прежняя сессия, подмена и неподтверждённые данные не начинают запись и не получают чужое подтверждение. |
| C3 | `LS-09` | При живом владельце потерять ответ write или clear после commit и прочитать решение. Повторить при недоступности чтения и после более новой чужой версии | Сначала сверка последнего ID, writer, v и операции, для write также R и байтов. Совпадение подтверждает без второй записи. Без сверки outcome-unknown. Иное чужое содержимое требует разрешения. |
| C3 | `LS-10` | Потерять ProjectWorker после отправки до ответа. В отдельных опытах добиться commit и abort на носителе. Затем прочитать последнюю запись независимо | Старые подтверждения и синхронизация остановлены. Неизвестный исход явно отличен от известного abort. Состояние не подменено по чтению. Открыть проверенную версию можно после явного решения. |
| C3 | `LS-11` | Измерить выдачу разрешения после 400 мс и реальный commit на всех входах LZ-01. В копии исказить время и выдать успех до complete | Собраны отдельные моменты срока, подготовки, начала, решения и чтения. Преждевременный успех выявлен даже с правильным последующим содержимым. |

В 0100 создать `test/fixtures/storage/p03-worker.mjs` с отдельным статическим тестом LZ-01. Выполнить исходный контроль на подтверждённом входе, после подключения использовать реальный клиентский канал. Для LS-04 при одном занятом канале различить ещё не доставленный локальный ввод и уже принятую R. Вариант задержки применения решения клиентом после завершения записи не даёт права обойти порядок 0031.

## До реализации

Внести путь тестового файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-storage.md#версии-и-проверки). `test-controls` — только LS-00. На готовом канале и реальном соединении различить разрешение, начало транзакции и подтверждение. В копии пропустить complete и выдать старую R за новую, отдельно повторить 400 мс. Нужны независимые причины каждого отказа.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/storage/local.test.mjs --name LS-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Сопоставить все варианты с независимым наблюдением по действующей ревизии.

- `cases` — весь новый файл, 12 имён. LS-00, LS-01, LS-02, LS-03, LS-04, LS-05, LS-06, LS-07, LS-08, LS-09, LS-10, LS-11.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `timing` — отдельно [фоновая часть P03](../0000-storage.md#измерения-p03), LZ-01.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/storage/local.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/storage/codec.test.mjs --file test/integration/storage/transactions.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/ui-component/ui/shell.test.mjs --file test/unit/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только LS-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
