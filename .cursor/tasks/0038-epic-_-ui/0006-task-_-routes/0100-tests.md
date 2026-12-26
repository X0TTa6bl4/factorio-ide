---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/e2e/ui/routes.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-routes.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Пройти учебные маршруты и отладчик

[Контракт и критерии](./0000-routes.md) · [Входы и регрессия](../0000-ui.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/e2e/ui/routes.test.mjs` (e2e, default, Chromium). Все строки таблицы нужны в 0200.

Для каждого учебного адреса проверить прямую загрузку и предусмотренные переходы в обе стороны с рабочего маршрута или галереи. Сравнивать устройство и сумму раздельно по фактическим принятым границам, включая t0 при старте. Сохранить [защищённое исполнение](../../0035-epic-_-analyzer/0006-task-_-execution/0000-execution.md#происхождение-program). Не давать исходнику полномочия выбирать загрузчик, origin или способ исполнения.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `UR-01` | На /pages/circuit/ выбрать «Наблюдение». Сравнить три устройства, красный и зелёный провода, состояние события до и после первого шага | На t0 A=3, на зелёном нет сигнала. На t1 A=3, B=5, у наблюдателя один шаг, своего вклада нет. После Reset прежнее состояние не возвращается старым ответом. |
| C1 | `UR-02` | Выбрать «Зависание» с циклом. В допустимом профиле дать исполнителю исчерпать бюджет, выполнить другое действие UI во время ожидания | При подтверждённом discard ошибка budget-exceeded у события. Последняя подтверждённая граница цела, ввод доступен. Скрытого продолжения и дубля шага нет. |
| C1 | `UR-03` | Изменить положительный лимит времени из исходного 1000 мс в рамках поддерживаемого профиля. Отдельно ввести 0, дробь и пустое. В исправном опыте после готовности удержать реальный ответ до внешнего таймаута | Применён выбранный допустимый срок. Неверный отвергнут до команды. При неизвестном исходе lost, продолжение требует Reset. Поздний ответ не превращает потерю в штатное завершение. |
| C2 | `UR-04` | В /pages/debugger/ выбрать «Два источника». Пройти t0 и t1, раскрыть выходы и сумму | На t0 A=7,B=3. На t1 вклады 5,2,−7 в A, итог 0 и B=3. В агрегате ненулевых A отсутствует, постоянные не изменились. |
| C2 | `UR-05` | Выбрать «Счётчик». Шаг ×3, назад, шаг, запуск и пауза, сброс | С нулевой границы без канала до n шагов A=n. На границах 3,2,3 собственный выход и сумма совпадают. Старая публикация после сброса отклонена. |
| C2 | `UR-06` | Пройти «Порог» и «Число каналов». Сменить схему при запоздалом результате | У порога t0 A=5, t1 B=1. Во втором примере входы 100 и −2, t1 C=2. Старая схема не влияет на новую. |
| C2 | `UR-07` | Выбрать «Ошибка расчёта», выполнить DIV на ноль | На t0 A=8, на первом шаге unsupported-case по [KA-07](../../0030-epic-_-engine-devices/0002-task-_-arithmetic/0100-tests.md#проверки). Новый тик не опубликован. |
| C2 | `UR-08` | Отдельно пройти «Неверная конфигурация» с числом 5 вместо rightOperand и «Неподдержанный режим» с RANDOM interval=0 | Обе причины до запуска, нет прогона. Код и место по действующей валидации V2, у RANDOM invalid-input по [KT-05](../../0030-epic-_-engine-devices/0005-task-_-random-time/0100-tests.md#проверки). |
| C3 | `UR-09` | На /pages/examples/ открыть схему в отладчике и пример события. В изолированной копии убрать один ресурс | Действующие заголовки, верные данные и доступный переход обратно. Утрата ресурса выявлена явно без замены другим примером или проектом. |
| C3 | `UR-10` | На /pages/event/ исправить ошибку, выполнить S, затем ввести запрещённое выражение. Отдельно лишить исполнитель изоляции | Точная диагностика и ожидаемое состояние на t1. Запрещённый текст не выполняется. При недоступности защиты event-isolation-unavailable без обхода или перехода на main. |
| C3 | `UR-11` | На /pages/docs/ выбрать статью и якорь, использовать примеры, выйти и вернуться без якоря. Затем перейти по другой явной ссылке и перезагрузить без якоря | Повторный вход возвращает позицию, явная ссылка приоритетна, reload очищает прежнее место. Примеры не запускают Worker и не меняют черновик. |
| C3 | `UR-12` | Оставить в рабочем документе уникальную правку и View, посетить учебный сценарий и руководство через меню, вернуться | Редактор показывает свой текст, положение и прогон. Нет эффекта сохранения или открытия учебной схемы вместо личной. При прямом старте доступны только ожидаемые учебные данные. |

## До реализации

Внести путь тестового файла в `EXPECTED_E2E_TESTS` по [правилу RUN-F4](../0000-ui.md#версии-и-проверки). `test-controls` — только UR-00. Подменить в эталонной трассе выход источника суммой сети, пропустить одну из семи схем, смешать превышение бюджета с потерей подтверждения и запустить побочный Worker примера. Потери и лишние эффекты должны быть обнаружены по отдельности.

```sh
./dev/f-logic --timeout 300 test:select --file test/e2e/ui/routes.test.mjs --name UR-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Отдельно зафиксировать прежние проверки каталога. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Каждый вариант подтвердить отдельно по действиям, состоянию владельца и наблюдаемому результату.

- `cases` — весь новый файл, 13 имён. UR-00, UR-01, UR-02, UR-03, UR-04, UR-05, UR-06, UR-07, UR-08, UR-09, UR-10, UR-11, UR-12.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [обязательная проверка каталога](../0000-ui.md#проверка-каталога).

```sh
./dev/f-logic --timeout 1800 test:select --file test/e2e/ui/routes.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/e2e/ui/pages.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только UR-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
