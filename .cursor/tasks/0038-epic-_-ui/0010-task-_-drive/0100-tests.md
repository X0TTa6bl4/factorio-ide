---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/integration/application/cloud.test.mjs, test/e2e/ui/drive.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ./0000-drive.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Разделить действия Drive и локальной записи

[Контракт и критерии](./0000-drive.md) · [Входы и регрессия](../0000-ui.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/e2e/ui/drive.test.mjs` (e2e, default, Chromium). Все строки таблицы нужны в 0200.

Выполнить K13 по [SC-01–13](../../0037-epic-_-application/0009-task-_-cloud/0100-tests.md#тест-кейсы) на обоих адресах с настоящим локальным слотом. Проверять фактические ID, права, тела файлов, запросы и состояние удалённой стороны испытания отдельно от отображаемых сообщений. Не записывать в доказательства секреты, токены и данные личных аккаунтов.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `UC-01` | Открыть настройки, подключить, отменить другой выбор, повторно подключить и отключить. Пройти страницы двух папок, задержав первую | Доступны реальные состояния соединения, выбор по ID. Отмена оставляет привязку. Чужой список и старый успех не заменяют новую папку. |
| C1 | `UC-02` | Открыть linked, detached, copy. Повторить с запретом записи, удалённым файлом и повреждённым документом | Единственный путь проверки кандидата. При отказе старый проект цел. Без права записи доступны только независимые варианты, нет создания пустого проекта и изменения оригинала. |
| C1 | `UC-03` | При включённом sync после паузы 400 мс получить успех Cloud и отказ Local на R7. Затем поменять исходы местами | Один Prepared и два независимых статуса. Подтверждение Local не скрывает отказ Cloud и наоборот. Показана точная ожидающая или подтверждённая версия. |
| C1 | `UC-04` | При удержанной отправке R7 ввести R8–R10, переключить sync. Затем выключить автосинхронизацию и вызвать ручную команду по SC-05 | Во время ожидания одна активная отправка и одна последняя работа. Подтверждение 7 не снимает ожидание 10. При нерешённом конфликте Local передачи нет. |
| C1 | `UC-05` | Во время операции потерять сеть или право записи, переподключиться другим аккаунтом. Повторить со сменой bindingId, проекта и сессии прежнего UUID | Редактирование и локальная запись доступны. Старые подтверждения, отказы и повторные запросы не меняют новую сессию. До отправки проверены актуальные права. |
| C2 | `UC-06` | Потерять ответ создания и нажать retry. Для update по очереди вернуть ожидаемые байты, прежнюю базу, иное тело и недоступность проверки | Сначала чтение. Нет второй копии. Случаи SC-07,08 различены. Неизвестная запись не повторяется вслепую, показана неопределённость. |
| C2 | `UC-07` | Второй клиент меняет файл до проверки первого и отдельно между проверкой и PATCH. Открыть окно спора, отложить и дождаться нового таймера | В первом случае нет PATCH. Во втором известны фактические байты и граница обнаружения без обещания атомарности. Dismiss сохраняет ввод и конфликт, автоматическая передача не возобновляется. |
| C2 | `UC-08` | Нажать open-cloud, затем отдельно подменить версию до решения или отменить подтверждение | Открытие только по свежей проверке показанного. При третьем изменении требуется новое решение. Отмена и повреждённый ответ не заменяют текущий проект. |
| C2 | `UC-09` | Вызвать save-copy при занятом «Имя (2).json». Набрать ещё символ в ожидании. Повторить с отказом | После подтверждения свободное имя «Имя (3).json», другие UUID и fileId, sync включён. Прежний файл цел, следующий ввод pending. При отказе сохранены привязка и спор. |
| C2 | `UC-10` | Очистить при активном sync. Повторить с отказом, отменой и явной очисткой без записи. Закрыть и передать позднее решение прежнего диалога | До выбора дождаться результата. После отмены сохранён ввод. При очистке меняется только локальный слот. Удалений на Drive нет. Старое решение не действует в новой сессии. |

## До реализации

Внести путь тестового файла в `EXPECTED_E2E_TESTS` по [правилу RUN-F4](../0000-ui.md#версии-и-проверки). `test-controls` — только UC-00. В журнале контрольной стороны различить успешные байты и ложный успех окна. Отдельно вставить повтор создания, запрещённую запись, удаление и подтверждение чужой сессии. Должны различаться все пять причин.

```sh
./dev/f-logic --timeout 300 test:select --file test/e2e/ui/drive.test.mjs --name UC-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Отдельно зафиксировать прежние проверки каталога. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Каждый вариант подтвердить отдельно по действиям, состоянию владельца и наблюдаемому результату.

- `cases` — весь новый файл, 11 имён. UC-00, UC-01, UC-02, UC-03, UC-04, UC-05, UC-06, UC-07, UC-08, UC-09, UC-10.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [обязательная проверка каталога](../0000-ui.md#проверка-каталога).
- `carrier` — все уже принятые случаи производителя в test:full. Проверить [порядок передачи](../0000-ui.md#допуск-потребителей).

```sh
./dev/f-logic --timeout 1800 test:select --file test/e2e/ui/drive.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/e2e/ui/pages.test.mjs --file test/e2e/ui/routes.test.mjs --file test/e2e/ui/layout.test.mjs --file test/performance/ui/performance.test.mjs --file test/e2e/ui/local.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs --file test/integration/application/local.test.mjs --file test/integration/application/cloud.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
./dev/f-logic --timeout 3600 test:full
```

## Критерии приёмки

- [ ] `test-controls` выполняет только UC-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
