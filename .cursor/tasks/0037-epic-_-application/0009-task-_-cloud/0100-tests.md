---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/integration/application/local.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/cloud.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ./0000-cloud.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Разделить подтверждения Drive и локального слота

[Контракт и критерии](./0000-cloud.md) · [Входы и регрессия](../0000-application.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/application/cloud.test.mjs` (integration, default, Chromium).

Подключить настоящий Storage и принятые API Drive. Управляемый внешний получатель хранит отдельный каталог, версии, права, метаданные и байты для двух клиентов. Удерживать ответы только после наблюдаемого действия, отличать чтение и запись. Перед опытом проверить независимый список и повторное чтение байтов. Зафиксировать число фактических подготовок, не вычислять ожидаемую выдачу из статуса Application. Область опыта ограничена тестовыми данными.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `SC-01` | Подключить A, выбрать папку с двумя страницами списка. Переключить папку и аккаунт, вернуть ответы старой выборки, отменить подключение и отключиться | Только актуальные элементы и полномочия. Отмена не меняет прежнюю действующую привязку. После отключения прежний результат не принят. В журнале нет секретов. |
| C1 | `SC-02` | Открыть linked, detached, copy на разрешённом файле. Затем запретить изменение и проверить read-only, удаление и повреждённый документ | Linked с реальной проверкой кандидата. Без права записи допустимы detached и копия отдельно от исходника. Нет изменения исходного файла и его подмены пустым проектом. |
| C1 | `SC-03` | При включённом sync подготовить R7. Удержать Local до отказа, принять удалённые байты. В отдельном опыте обратить исходы | Один Prepared от 400 мс, оба потребителя получили те же байты без нового интервала. В первом случае ошибка Local и Cloud.confirmed=R7. Во втором локальный успех сохранён при облачной ошибке. |
| C1 | `SC-04` | Удержать загрузку R7, принять R8, R9 и R10. После ответа повторить его при новой привязке и при новой сессии | В работе одна R7 и одно последнее ожидание R10. Успех 7 не снимает pending 10. Старая привязка не меняет ни один статус. |
| C1 | `SC-05` | Отключить автосинхронизацию, затем вызвать явный syncNow с ожидающей правкой при доступной записи. Повторить для ошибки подготовки и конфликта Local | Нет фоновой передачи при выключенном sync. Ручной запрос принимает только допустимую последнюю R. При повреждённой подготовке или нерешённом споре 0 отправок. |
| C1 | `SC-06` | Потерять сеть, запретить запись и вернуть удалённый отказ после подтверждения Local. Переподключить и перечитать полномочия | Редактирование и подтверждённая Local доступны. Облако показывает исход отдельно. Переподключение проверяет текущий аккаунт и файл, не повторяет запись вслепую. |
| C2 | `SC-07` | Потерять ответ нового файла после создания. При retry проверить тот же заранее выделенный ID, затем повторить при недоступности чтения | Один файл, тот же operationId и неизменные байты. Сначала чтение и сравнение. Если сверка невозможна, unknown без второй копии. |
| C2 | `SC-08` | После утраты ответа update задать по отдельности целевые байты, прежнюю базу и третье тело. Убрать контрольную сумму | Первая ситуация подтверждается чтением. При доказанной прежней базе возможен повтор, третья версия даёт conflict. Без суммы сравнить содержимое либо сохранить конфликт. |
| C2 | `SC-09` | Клиент B меняет тело до сверки A. Отдельно после сверки до PATCH. Повторить изменение только версии при доказанно том же содержимом | В первом опыте PATCH отсутствует. Во втором известна точная граница, записаны фактическое последнее тело и обнаружимые расхождения. Нет обещания атомарности. Изменение только версии требует проверки прав и имени. |
| C2 | `SC-10` | Для конкретного конфликта выбрать dismiss, open-cloud и повторить при третьем изменении до подтверждения | Dismiss сохраняет ввод и спор, очередной таймер не перезаписывает файл. Открытие перепроверяет именно показанную версию, новая не принимается без свежего решения. |
| C2 | `SC-11` | Выбрать save-copy при занятом «Имя (2).json». До ответа дописать текст, отдельно вызвать отказ | У подтверждённой копии следующий свободный суффикс, новые UUID и fileId, прежние байты не изменены. Ввод после запроса не теряется. При отказе прежняя привязка и конфликт. |
| C2 | `SC-12` | Запросить clear при активной синхронизации. Проверить успех, отказ с отменой и явное решение без сохранения | Перед решением дождаться эффекта. При отмене документ остаётся. При явной очистке меняется только местный слот. Удалений на удалённой стороне нет. |
| C2 | `SC-13` | Вызвать close при неподтверждённом вводе и затем открыть другую сессию с тем же P. Вернуть старый ответ и старое решение диалога | У старой сессии завершены или явно разрешены прежние эффекты. После закрытия ни один старый ответ, подписка и таймер не меняют новую модель. |

К сценариям [DRV-006](../../../docs/v2/modules/drive/README.md#drv-006) приложить наблюдения последнего чтения и точного порядка запросов, в том числе для гонки. Для сравнения поведения V1 использовать `2dea0f6:test/unit/drive-project-sync.test.mjs` и `2dea0f6:test/browser/drive-clear-sync.test.mjs` без переноса старого формата.

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-application.md#версии-и-проверки). `test-controls` — только SC-00. Через принятый адаптер на двух клиентах сверить отличимые версии, права и байты. Отклонить подмену Binding, преждевременный успех и два файла за один запрос в копиях наблюдений.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/application/cloud.test.mjs --name SC-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 выполнить локальные cases, а также полные regression, architecture и registry. В 0300 и на корне выполнить все пять проверок, включая carrier на завершённом файле.

```sh
./dev/f-logic --timeout 900 test:select --file test/integration/application/cloud.test.mjs --name SC-00 --name SC-01 --name SC-02 --name SC-03 --name SC-04 --name SC-05 --name SC-06
```

- `cases` — весь новый файл, 14 имён. SC-00, SC-01, SC-02, SC-03, SC-04, SC-05, SC-06, SC-07, SC-08, SC-09, SC-10, SC-11, SC-12, SC-13.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `carrier` — все уже принятые случаи производителя в test:full. Проверить [порядок передачи](../0000-application.md#допуск-потребителей).

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/application/cloud.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/integration/application/local.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
./dev/f-logic --timeout 3600 test:full
```

## Критерии приёмки

- [ ] `test-controls` выполняет только SC-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
