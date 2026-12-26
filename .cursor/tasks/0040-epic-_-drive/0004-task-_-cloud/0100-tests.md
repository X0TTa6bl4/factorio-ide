---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/drive/access.test.mjs, test/integration/drive/open.test.mjs, test/contract/drive/upload.test.mjs, test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/storage/conflict.test.mjs, test/e2e/storage/files.test.mjs, test/e2e/storage/tabs.test.mjs, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/integration/drive/cloud.test.mjs, test/fixtures/storage, test/fixtures/drive, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-cloud.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Согласовать Cloud, копию и конфликт

[Контракт и критерии](./0000-cloud.md) · [Входы и регрессия](../0000-drive.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/drive/cloud.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Работать с реальными клиентом ProjectWorker, Storage, Prepared и адаптером. Контролировать момент разрешения от будущего клиента Application, исходы внешней стороны, точный документ на обоих носителях и последовательности Cloud. Варианты с принятым вводом и ещё ожидающим местным остатком выполнять отдельно.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `DB-01` | После правки и единого срока 400 мс дать Prepared R7 на оба носителя. Прервать Local, завершить Cloud. Затем поменять исходы | Байты обеих сторон согласованы с одним снимком. При сбое Local облако может подтвердить 7. При ошибке облака подтверждение Local не теряется. Нет второго срока. |
| C1 | `DB-02` | Удержать отправку R7 и принять R8, R9, R10. Доставить подтверждение 7 | Одна активная и одна последняя ожидающая передача. Успех 7 изменяет только её подтверждение и базу. R10 остаётся pending и передаётся следующей на свежей базе. |
| C1 | `DB-03` | Снять автоматический sync, выполнить ручной syncNow с ожидающим вводом. Повторить при ошибке подготовки и при спорной Local | Нет автоматической передачи после отключения. По ручной команде готовится актуальная R. При неподготовленном или спорном документе отправки нет. |
| C1 | `DB-04` | Потерять сеть, получить отказ доступа и отказ квоты. Ввести следующий символ, восстановить соединение и отдельно сменить аккаунт | Успех Local сохранён. Доступны актуальное ожидание и причина. Retry требует проверки, новая личность не получает старый результат. Нет бесконечной очереди. |
| C1 | `DB-05` | Изменить содержимое удалённого файла, выбрать dismiss и дождаться таймера. Затем явно выбрать open-cloud | После dismiss ввод и конфликт остаются, отправка остановлена. При открытии заново сверены показанная версия и право, кандидат проверен, старые ответы отозваны. |
| C2 | `DB-06` | После выбора open-cloud изменить файл ещё раз. В отдельной пробе испортить его содержимое или ввести следующий символ во время выбора | Нет открытия версии, не подтверждённой пользователем. Личный текст сохранён. Устаревший кандидат освобождён, доступно новое решение. |
| C2 | `DB-07` | Выполнить настоящий copy после DO-08 и save-copy при конфликте. Занять «Имя (2).json» до выбора | У каждой копии новый UUID в самих байтах и другой fileId. Имя (3) свободно по завершённой проверке. Только после подтверждения новая привязка, sync включён, прежний файл цел. |
| C2 | `DB-08` | Во время создания копии дописать текст и принять его до ответа. Отдельно сохранить неподтверждённый хвост с тем же видимым вводом | Файл равен отправленной версии. В живом проекте ровно один экземпляр каждого символа. Более новая работа pending с тем же новым UUID. Начальная r=0 не скрывает расхождение. |
| C2 | `DB-09` | Вызвать отказ до создания копии. Отдельно отменить принятие, когда сервер уже создал файл. Передать поздний успех | При отказе исходная привязка и конфликт. При позднем успехе не переключаться самовольно, проверить существующий ID и не создавать либо удалять файл повторно. |
| C2 | `DB-10` | При создании потерять ответ, попытаться повторить после отмены и в отдельной пробе после reload. Не дать прочитать цель, затем восстановить доступ | До подтверждения unknown без новой записи и ложной привязки. После явного действия проверен именно прежний ID, подлинные байты и согласие на переключение. Файл один. |
| C3 | `DB-11` | С активным sync запросить clear, удержать ответ, отдельно вернуть успех и отказ с отменой | До решения нет очистки. После успеха только локальная отметка. При отказе и отмене остались документ, доступный ввод и привязка. Удаления на Диске нет. |
| C3 | `DB-12` | После отказа явно выбрать очистку без сохранения. Затем сменить Scope и вернуть прежнее решение | Пустая локальная отметка с увеличением v. Старый файл и другая область неизменны. Запоздалое решение не меняет новый проект. |
| C3 | `DB-13` | При закрытии и переподключении сохранить ту же пару projectId и r. Доставить старые подтверждения, ошибку и уведомление | Применимость по сессии, аккаунту, folderId, fileId, bindingId и поколению проверена. Нет ложного подтверждения и повторного внешнего эффекта. |

## До реализации

Внести путь тестового файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-drive.md#версии-и-проверки). `test-controls` — только DB-00. На независимом чтении подменить UUID в файле копии, принять решение до результата, потерять хвост и ошибочно отметить r=0 сохранённой. Проверить каждую причину отдельно, даже если fileId различны.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/drive/cloud.test.mjs --name DB-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Сопоставить все варианты с независимым наблюдением по действующей ревизии.

- `cases` — весь новый файл, 14 имён. DB-00, DB-01, DB-02, DB-03, DB-04, DB-05, DB-06, DB-07, DB-08, DB-09, DB-10, DB-11, DB-12, DB-13.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/drive/cloud.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/drive/access.test.mjs --file test/integration/drive/open.test.mjs --file test/contract/drive/upload.test.mjs --file test/contract/storage/codec.test.mjs --file test/integration/storage/transactions.test.mjs --file test/integration/storage/local.test.mjs --file test/integration/storage/conflict.test.mjs --file test/e2e/storage/files.test.mjs --file test/e2e/storage/tabs.test.mjs --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/e2e/ui/pages.test.mjs --file test/e2e/ui/routes.test.mjs --file test/e2e/ui/layout.test.mjs --file test/performance/ui/performance.test.mjs --file test/e2e/ui/local.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs --file test/integration/application/local.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только DB-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
