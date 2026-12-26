---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/drive/access.test.mjs, test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/storage/conflict.test.mjs, test/e2e/storage/files.test.mjs, test/e2e/storage/tabs.test.mjs, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/integration/drive/open.test.mjs, test/fixtures/storage, test/fixtures/drive, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-open.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Проверить удалённый документ до замены сессии

[Контракт и критерии](./0000-open.md) · [Входы и регрессия](../0000-drive.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/drive/open.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Использовать три действительных [файла 0039](../../0039-epic-_-storage/0001-task-_-codec/0100-tests.md#тест-кейсы) и минимальный V2 с двумя незавершёнными текстами. Начинать с открытого локального документа F. Изменять доступ и данные на сервере, читать байты до обработки отдельным наблюдателем, проверять активную S и результат фактического открытия.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `DO-01` | Получить действительные метаданные с version за пределами безопасного целого, одинаковыми именами и разными ID. Отдельно убрать md5Checksum | Remote имеет ровно поля DRV-001. version сохранена строкой, отсутствие контрольной суммы отражено null. ID не заменён именем, время не решает приоритет. |
| C1 | `DO-02` | Запретить canDownload, поместить файл в корзину, затем удалить из доступного набора. При каждом отказе наблюдать обращения за телом | Нет получения запрещённого содержимого и открытия пустого проекта. Прежняя сессия и привязка сохранены. Отказ отличим от отмены пользователя. |
| C1 | `DO-03` | Скачать разрешённый файл, подменить тело между метаданными и получением, изменить версию после чтения. Повторить без контрольной суммы | Проверенные Remote и bytes согласованы с актуальными данными. Смешанное тело либо неизвестное соответствие не дают кандидату прав. Нет молчаливого доверия дате. |
| C1 | `DO-04` | Во время скачивания сменить папку и в отдельной пробе аккаунт. После этого вернуть прежний ответ и ошибку | Ноль переходов и смены состояния нового подключения. Передача точной длины в актуальном варианте без полного дерева на main. |
| C2 | `DO-05` | Открыть linked на разрешённом JSON. Затем повторить с тем же projectId и другим fileId | В обеих успешных пробах projectId файла сохранён, новые sessionId и bindingId. Старая привязка не определяет новый fileId. Прочитаны точные тексты. |
| C2 | `DO-06` | Запросить linked при canEdit=false и отдельно при canEdit=true, canModifyContent=false. Отозвать право до принятия | Исходник не связан как доступный для изменения, запрет повторно проверен. Нет PATCH или самовольного изменения исходного файла. |
| C2 | `DO-07` | Открыть тот же доступный только на чтение файл в detached. Затем изменить текст и подготовить локальный снимок | Новый UUID и независимая Local, fileId не присвоен, автоматическая отправка выключена. Правка не меняет источник. |
| C2 | `DO-08` | Для copy подтвердить право копирования и папку назначения, затем по очереди запретить их. Проверить содержимое приготовленной копии | У разрешённого кандидата другой UUID и точные тексты. Исходный файл цел. До подтверждения создания нет новой привязки или заявления об облачном успехе. При запрете нет создания. |
| C3 | `DO-09` | Подать неверную кодировку, формат, версию, дерево и недоступный профиль. Затем принять валидный файл с незавершёнными текстами | Точные отказы владельцев по LC. Ни один не заменяет F. Ошибочные тексты открываются с диагностикой для редактирования. |
| C3 | `DO-10` | Задержать готового кандидата, затем отменить замену или ввести новый текст до ответа. Открыть повторно с актуальным решением | До принятия прежние документ и прогон. Клиент не потерял ввод, кандидат освобождён. У следующего запроса нет унаследованной занятости. |
| C3 | `DO-11` | Для всех трёх файлов станций снять обращения EventWorker при открытии. У принятого документа вызвать действительный запуск, затем закрыть | При чтении и проверке 0 конструкторов. После запуска используются реальные проверенные события, режим и исходные роли. Порты предыдущей сессии отозваны. |

## До реализации

Внести путь тестового файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-drive.md#версии-и-проверки). `test-controls` — только DO-00. Различить перестановку двух одинаково названных файлов, подмену тела при той же длине, принятие без решения и ложное сохранение нового bindingId. Проверять через самостоятельное чтение, включая неизменность старого проекта.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/drive/open.test.mjs --name DO-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Сопоставить все варианты с независимым наблюдением по действующей ревизии.

- `cases` — весь новый файл, 12 имён. DO-00, DO-01, DO-02, DO-03, DO-04, DO-05, DO-06, DO-07, DO-08, DO-09, DO-10, DO-11.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/drive/open.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/drive/access.test.mjs --file test/contract/storage/codec.test.mjs --file test/integration/storage/transactions.test.mjs --file test/integration/storage/local.test.mjs --file test/integration/storage/conflict.test.mjs --file test/e2e/storage/files.test.mjs --file test/e2e/storage/tabs.test.mjs --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/e2e/ui/pages.test.mjs --file test/e2e/ui/routes.test.mjs --file test/e2e/ui/layout.test.mjs --file test/performance/ui/performance.test.mjs --file test/e2e/ui/local.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs --file test/integration/application/local.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только DO-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
