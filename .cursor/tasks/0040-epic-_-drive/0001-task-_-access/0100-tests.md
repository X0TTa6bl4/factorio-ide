---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/storage/codec.test.mjs, test/integration/storage/transactions.test.mjs, test/integration/storage/local.test.mjs, test/integration/storage/conflict.test.mjs, test/e2e/storage/files.test.mjs, test/e2e/storage/tabs.test.mjs, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/e2e/ui/local.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/integration/drive/access.test.mjs, test/fixtures/storage, test/fixtures/drive, test/fixtures/application, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-access.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Подключить аккаунт и выбрать доступные файлы

[Контракт и критерии](./0000-access.md) · [Входы и регрессия](../0000-drive.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/drive/access.test.mjs` (integration, default, Chromium). В 0200 нужны DA-01–06, в 0300 весь файл.

Две вымышленные личности A и B, разные permissionId при одинаковой подписи, папки F и G с одинаковыми отображаемыми именами. Закрытый имитатор провайдера фиксирует только безопасные признаки вызова и принадлежность к вымышленному аккаунту. Проверить отсутствие нежелательных обращений с момента до загрузки. Сопоставить выдачу с независимым состоянием сервера по ID.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `DA-01` | Открыть локальную сессию без настроенного подключения, создать, изменить и сохранить проект. Отдельно нажать подключение при недоступной конфигурации | Ноль обращений к провайдеру и загрузок его средств при открытии страницы. Нет требования аккаунта для Local и файла. Проблема конфигурации показана только для Drive. |
| C1 | `DA-02` | Вызвать connect явным действием. Затем отдельно вернуть отказ, закрытие окна, неполный набор полномочий и лишнее чтение всего Drive | Запрошен только drive.file с include_granted_scopes=false. Успех лишь при точном фактическом наборе и подтверждённой личности. Неудача не даёт доступа к файлам. |
| C1 | `DA-03` | Получить about.get для A. Затем убрать permissionId, заменить его при прежней подписи и задержать старый ответ A до подключения B | Личность устанавливается по проверенному permissionId. Нет переноса старой привязки, подтверждения, статуса файла или выдачи A новой личности. |
| C1 | `DA-04` | Дождаться истечения срока доступа, перезагрузить, затем явно переподключиться. При повторной проверке отозвать разрешение на файл | До нового жеста 0 новых авторизаций и обращений к файлу. Повторная проверка аккаунта и прав обязательна. Старые полномочия не восстановлены по настройке. |
| C1 | `DA-05` | Закрыть неподтверждённый выбор, затем отдельно отключиться во время запроса. Вернуть поздний успех | Отмена не меняет действительную привязку. Отключение отзывает полномочия, старый запрос их не возвращает. Локальный проект остаётся доступным, записи V1 целы. |
| C1 | `DA-06` | Пронаблюдать каналы, ошибки, хранилища, журналы и клиентские представления с вымышленной меткой доступа. Подать запрос на неподдерживаемую операцию, чужой адрес и произвольный заголовок | Метка только внутри разрешённого обмена адаптера с его имитатором. Ноль запрещённых обращений или передачи метки в порт. Произвольный HTTP со стороны Worker недоступен. |
| C2 | `DA-07` | Открыть выбор папки, затем отменить. Отдельно выбрать файл вместо папки, удалённую папку и запретить canAddChildren. Подтвердить доступную G | Выбор проходит по ID с проверкой актуальности. Только подтверждённое допустимое назначение меняет контекст. После смены папки нет записи в прежнюю. |
| C2 | `DA-08` | Скрыть в F ранее не разрешённый JSON. Затем отдельно выбрать его в Picker. Подать вместо результата файл из G и устаревший выбор F | Начальный список содержит только разрешённое. Метаданные по отдельно выбранному ID заново сверены. Файл вне папки или прежней операции не привязывается молча. |
| C2 | `DA-09` | Поместить две одноимённые записи, JSON с расширением в другом регистре, папку, ярлык, запись в корзине и посторонний формат. Подать ложные метаданные Picker | В списке доступные файлы-кандидаты JSON со своими id, name, canEdit, modifiedTime. Нет смешения по подписи, выдачи папки, корзины и ссылки как содержимого JSON. Решение по фактическим данным сервиса. |
| C2 | `DA-10` | Выдать три страницы с пустой промежуточной и действующим nextPageToken. На второй границе повторить прежний ID. Последнее занятое имя поместить на последнюю страницу | Фоновый обход до конца, без пропуска из-за пустой порции. Каждый ID один раз. Видимое имя считается занятым и в последней порции. В ленте нет полных файлов. |
| C2 | `DA-11` | По одному подать отказ cursor, повторяющийся токен страницы и incompleteSearch=true. Затем выдать полный непротиворечивый ряд | Неверный cursor требует нового обхода от начала, прежние порции не смешаны. Нет бесконечного цикла. Неполная выдача не подтверждает свободного имени. |
| C3 | `DA-12` | Задержать страницу F и закончить выбор G. Вернуть F с большим номером удалённой версии. Повторить со сменой аккаунта и сессии | Не меняются новый список и привязка. Следующая страница запрошена только для действующего аккаунта и папки. |
| C3 | `DA-13` | Провести непрерывное чтение длинной выдачи при активном Project. Сменить папку во время подготовки очередной страницы, продолжать ввод | Основное окно получает ограниченное представление и остаётся доступным для ввода. Участки фильтрации и сравнения работают в фоне. Нет вложенного ожидания той же очереди. |
| C3 | `DA-14` | Выполнить разрешённую передачу ответа отдельным точным буфером на обработку. Повторить с лишними байтами исходного массива и неподходящим направлением | Только разрешённый участок по назначенной операции. Отдельный буфер отсоединён у отправителя. Запрещённая форма не создаёт новых полномочий или направления портов. |

DG-01 в architecture обходит публичный Drive и адаптер. В копиях проверить импорт из UI, Engine и чистого Project, получение внутреннего файла Storage или Editor, цикл через реэкспорт. DG-02 проверяет допустимую доверенную сборку на странице и в ProjectWorker. Запретить попадание провайдера, сетевых полномочий или произвольной отправки в пользовательский Worker. Граф дополнить действительной проверкой на канале с вымышленной меткой и контролем запроса на сервере. В TESTS расширять список файлов стенда только необходимыми путями.

## До реализации

Внести путь тестового файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-drive.md#версии-и-проверки). `test-controls` — только DA-00. На имитаторе с двумя аккаунтами обнаружить скрытый вызов до жеста, недостающую последнюю страницу и ложную смену аккаунта по подписи. В копии передать синтетическую метку в журнал и подтвердить её обнаружение без вывода самой метки.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/drive/access.test.mjs --name DA-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 выполнить только приведённые здесь cases и полную regression. Вложенный запуск RUN-F4 требует итоговых проверок графа. В 0300 и на корне выполнить все команды.

```sh
./dev/f-logic --timeout 900 test:select --file test/integration/drive/access.test.mjs --name DA-00 --name DA-01 --name DA-02 --name DA-03 --name DA-04 --name DA-05 --name DA-06
```

- `cases` — весь новый файл, 15 имён. DA-00, DA-01, DA-02, DA-03, DA-04, DA-05, DA-06, DA-07, DA-08, DA-09, DA-10, DA-11, DA-12, DA-13, DA-14.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/drive/access.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/contract/storage/codec.test.mjs --file test/integration/storage/transactions.test.mjs --file test/integration/storage/local.test.mjs --file test/integration/storage/conflict.test.mjs --file test/e2e/storage/files.test.mjs --file test/e2e/storage/tabs.test.mjs --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/e2e/ui/pages.test.mjs --file test/e2e/ui/routes.test.mjs --file test/e2e/ui/layout.test.mjs --file test/performance/ui/performance.test.mjs --file test/e2e/ui/local.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs --file test/integration/application/local.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только DA-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
