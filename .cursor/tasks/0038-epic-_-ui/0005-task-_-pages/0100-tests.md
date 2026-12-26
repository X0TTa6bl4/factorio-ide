---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/e2e/ui/pages.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-pages.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Подключить обе рабочие страницы

[Контракт и критерии](./0000-pages.md) · [Входы и регрессия](../0000-ui.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/e2e/ui/pages.test.mjs` (e2e, default, Chromium). Все строки таблицы нужны в 0200.

Каждый вариант пройти по обоим адресам в [обоих режимах](../0000-ui.md#границы-компонентов). Примеры F, F2, S, X и A/B/C взять из [0037](../../0037-epic-_-application/0000-application.md#действующие-входы) и его проверок. Создавать вход через обычное открытие либо ввод. Задерживать реальные сообщения и проверять ID на обоих концах. После каждого действия независимо прочитать результат у владельца, проверить данные на странице и число применений. В architecture добавить UG-02.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `UP-01` | Открыть оба адреса от корня и под /factorio-ide/. В отдельном контексте проверить URL модулей, CSS, Profile и Worker | Один производственный вход и один набор команд. Без технической заглушки, пропавших ресурсов и ошибок. Есть доступный ввод и видна версия совместимости. |
| C1 | `UP-02` | Начать без своего черновика, проверить текст, разделы и явный список подключений примера до Play. Открыть F и сделать Шаг с удержанием ответа | До запуска нет исполнения события. На F до ответа нет нового тика. После принятия t1 B=20 ровно один раз, раскрытый вклад Calc ведёт к его выходу в Main. |
| C1 | `UP-03` | Повторить запросы SD-01,04,05,06,07,08 и UW-04. Вводить поверх ожидающего принятия при выборе другого раздела | Открываются точный документ, цвет и диапазон только действительной цели. Удаление активного выбирает ожидаемого соседа. Не потеряны ввод, выделение и история документов. |
| C2 | `UP-04` | K06. Удержать B отдельно на каждом барьере [SA-06](../../0037-epic-_-application/0003-task-_-analysis/0100-tests.md#тест-кейсы). Доставить A, B, повтор A | До принятия нет частичной B. После B координата g.beta, подпись, цвет, варианты без alpha, сообщение и доступный переход принадлежат B. Конструктор до команды не вызван. |
| C2 | `UP-05` | Выполнить SA-02,03,07 с контролем 300 и 1000 мс. Затем C с незавершённым g. и поздний ответ | Сразу виден ввод. В pending и invalid объяснена причина, сохранена последняя структура без чисел и переходов, запуск блокирован. У C своя диагностика. |
| C2 | `UP-06` | Добавить комментарий на t1 F. Затем заменить 10 на 12, дождаться анализа, сделать Шаг | Эквивалентная правка сохраняет тик и новый адрес без самозапуска. Значимая снимает старые значения и прогон. Новый t1 B=24. |
| C2 | `UP-07` | K09. Повторить [SN-03–06](../../0037-epic-_-application/0006-task-_-networks/0100-tests.md#тест-кейсы) с переходом из соседнего раздела по ↔ и part | Проверены оба цвета, фильтр, окно, ноль и изменение обоих вкладов. Ввод открыт на самом входном или выходном порте соответственно. Прежняя цель не уводит фокус. |
| C2 | `UP-08` | K10. Доставить действительную цепочку SN-08, затем варианты SN-09–11. Сменить сессию при resync по UV-09 | Отвергнутая порция не меняет DOM. До новой базы ровно один действительный запрос полного окна. Старые данные, отказы и разрешения не переходят в новую сессию. |
| C3 | `UP-09` | На реальном Worker пройти [SY-01,02](../../0037-epic-_-application/0005-task-_-playback/0100-tests.md#тест-кейсы) для X и S кнопками и клавиатурой | Шаг ×3, назад, шаг, Запустить, Пауза, шаг, Запустить дают границы 1,2,3,2,3,4,5,6,7,8. Один runId и seed, верные история, почта и состояние. После Reset при старте новые runId и seed. |
| C3 | `UP-10` | Повторить SY-03 на 1,2,4,10. Задержать чтение сетей при Play, сменить фильтр, нажать Пауза. Доставить устаревшее чтение | Пауза получает управление без ожидания старого чтения. Состояние согласовано по commit. Просроченные строки не вернулись. Отрисовка не выдаёт следующий шаг. |
| C3 | `UP-11` | На AX-14 выполнить шаг до ошибки 75, затем два Back. Отдельно прервать исполнителя без подтверждения и потребовать шаг | Раздельно ERR 75 и данные 74, после Back 74 и 73. При lost нет продолжения до Reset. В обоих случаях страница принимает ввод. |
| C3 | `UP-12` | Сменить проект на тот же UUID и r, закрыть прежнюю сессию. Отправить старые ответы и команду из прежнего обработчика | Чужие сообщения не меняют DOM и права. Остался один действующий обработчик на жест. Подписки и исполнители прошлого проекта освобождены. |

В обоих smoke сохранить dev/smoke, статические ограничения, загрузку /ui/, uiReady, network-connections-preview с двумя цветами и отсутствие ошибок. Вместо «V2 ещё не собрано» и запрета ссылки на configure проверить оба HTML, общий нативный модуль и наблюдаемую работу обоих входов. Для UG-02 пройти от каждого HTML через все модули, включая Worker. В копии добавить обход публичной точки через реэкспорт, недопустимый доступ к Worker из виджета, импорт тестовой фикстуры и отдельный запуск со второго адреса. Каждое нарушение должно обнаруживаться.

## До реализации

Внести путь тестового файла в `EXPECTED_E2E_TESTS` по [правилу RUN-F4](../0000-ui.md#версии-и-проверки). `test-controls` — только UP-00. На подготовленных наблюдениях обнаружить неверный общий вход второго адреса, тик при нажатии и один старый переход после B. Доказать контроль без будущих страниц.

```sh
./dev/f-logic --timeout 300 test:select --file test/e2e/ui/pages.test.mjs --name UP-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Отдельно зафиксировать прежние проверки каталога. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Каждый вариант подтвердить отдельно по действиям, состоянию владельца и наблюдаемому результату.

- `cases` — весь новый файл, 13 имён. UP-00, UP-01, UP-02, UP-03, UP-04, UP-05, UP-06, UP-07, UP-08, UP-09, UP-10, UP-11, UP-12.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [обязательная проверка каталога](../0000-ui.md#проверка-каталога).

```sh
./dev/f-logic --timeout 1800 test:select --file test/e2e/ui/pages.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только UP-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
