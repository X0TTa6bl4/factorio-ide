---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/performance/ui/performance.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/integration/application/local.test.mjs, test/e2e/ui/local.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ./0000-local.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Пройти локальные действия и восстановить настройки

[Контракт и критерии](./0000-local.md) · [Входы и регрессия](../0000-ui.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/e2e/ui/local.test.mjs` (e2e, default, Chromium). Все строки таблицы нужны в 0200.

Выполнить с настоящим файловым выбором и скачиванием браузера. Проверить UTF-8, JSON, состав полей и оба текста каждого раздела независимо от кодека. Фактический файл открыть заново в свежем контексте. Для [SL-01–12](../../0037-epic-_-application/0008-task-_-local/0100-tests.md#тест-кейсы) сопоставить каждое действие с диалогом, видимым статусом, v, подтверждённой R и байтами после транзакции. В architecture добавить UG-03.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `UF-01` | Для каждого адреса отдельно подготовить пустое хранилище, сохранённый F и другой слот с уникальной строкой и сетью | У пустого старта известны тексты и граф примера. Свой проект восстановлен с новой сессией и r=0. Чужая строка и связи отсутствуют в активном проекте, чужая запись цела. В каждом случае топология до Play, шаг, вклад и верный порт. |
| C1 | `UF-02` | Открыть /pages/project/ и команду из общего меню. Передать неверный UTF-8, заголовок, версию и дерево. Отменить корректную замену, затем принять синтаксически незавершённый текст | Определённые отказы SL-02. До принятия прежние документ, тик и фокус. Новый проект редактируется с актуальной диагностикой без запуска событий. |
| C1 | `UF-03` | Ввести оба текста с Unicode. Удержать принятие, запросить резервную копию, продолжить набор. Реально скачать и повторно открыть | Верные имя, format, formatVersion, профиль, ID, порядок дерева и тексты по R команды. Настроек, ключей сессии, Drive и истории нет. Новый остаток сохранён в редакторе. |
| C1 | `UF-04` | Очистить после отмены, затем после подтверждения. Перезагрузить страницу и открыть прежний файл | При отмене нет эффекта. После подтверждения новый v и пустая метка, обычный старт. Сторонние записи не затронуты. Импорт восстанавливает документ. |
| C1 | `UF-05` | Задать размер, перенос и формат по типу, выбрать events, изменить View, папки, группы, сети и диагностику. Выполнить reload, затем отказать записи настроек | Восстановлены применимые настройки и вкладка. В узком виде одна основная панель. Ошибка предпочтений не меняет v, документ или подтверждение записи проекта. |
| C2 | `UF-06` | Ввести на 0 и 200 мс. Проверить соседние точки для 500,600,1200, удержать commit, ввести следующую правку. Отдельно задержать принятие до 1500 | Сразу pending. По очереди локальная диагностика, запись и общий анализ. До commit нет saved. После просрочки один запуск при готовности, успех R7 не снимает ожидание R8. |
| C2 | `UF-07` | Повторить abort, quota, unavailable и потерю ProjectWorker по SL-07,12. После известного отказа скачать текущий проект | Сохранились ввод и предыдущая подтверждённая версия. Одна ошибка «Локально не сохранено», нет цикла записи. Экспорт свежий. Неизвестный исход требует сверки. |
| C2 | `UF-08` | Две вкладки с v=9 пишут разные тела. Скрыть уведомление, вернуться. В диалоге нажать по отдельности «Оставить этот текст», «Взять другую версию», «Скачать текущий текст» | Одна v=10, у другой вкладки conflict. Keep записывает при сверенной базе, take открывает показанное, download отдаёт собственный документ без записи и снятия конфликта. |
| C2 | `UF-09` | Для каждого действия до выбора создать v=11, отдельно записать пустую отметку. Вернуть старые и свои уведомления | Замена по v=10 больше недоступна. Показан актуальный спор, личный ввод сохранён. При принятой очистке открыт стартовый вариант. Скачивание не перезаписывает слот. |
| C2 | `UF-10` | Проверить уход до подготовки, после неё и после commit. Сочетать активную запись, отмену анализа и принятие шага по SL-10,11 | Никакого ожидания или сборки на main. При открытии только целая последняя запись либо пустой старт. Незавершённая запись не объявлена успешной. C09 сохраняет следующие изменения. |
| C3 | `UF-11` | Открыть R41 original и отдельно messages, внести комментарий, сохранить, скачать и повторно открыть. Выполнить до t17 | Контрольные точки [AR-01–03,06](../../0035-epic-_-analyzer/0007-task-_-stations/0100-tests.md#тест-кейсы) совпали. Режим в протоколе испытания, никаких новых полей файла. Комментарий сохранён. |
| C3 | `UF-12` | Пройти тот же путь для полного R146. После загрузки получить подтверждение до заранее рассчитанного H и выполнить Back с повтором | Весь состав AR-04–06, роли и контрольные границы до H ≥ 360 сохранены. Одна поездка с разгрузкой, груз в пути учтён один раз. Прямой проход до 180 с, отдельное ожидание до 10 с. |
| C3 | `UF-13` | В галерее скачать «Поезда с прерываниями». Сверить структуру и открыть сам файл на обоих входах. Выполнить до t16, экспортировать открытый проект и повторить | Оба реально скачанных документа воспроизводят приведённую ниже траекторию и подключения. Личный проект при самом скачивании не заменён. Повреждённая копия с оборванной связью выявлена. |

### Поезда с прерываниями

Источники для независимой проверки — Git `2dea0f6:src/train-example.js` и `2dea0f6:test/unit/runtime/train-events.test.mjs`. Сохранить Railway, Orders, две независимые роли TrainOne и TrainTwo с топливом 35 и 18, семь остановок «Ожидание 1», «Ожидание 2», «Депо», две пары погрузки и разгрузки iron-plate и copper-plate. Проверить связи заявки, занятости, брони и статуса, цвета и адреса. В файле использовать обычные события и явную регистрацию проводов по [этапу 2](../../../docs/v2/stage-2.md). Не добавлять Train или TrainEvent в библиотеку.

При заявке на железо у первого на t2 назначена погрузка, у второго из-за топлива депо. У первого t6 прибытие, t8 груз 67, t9 груз 100, t10 назначена разгрузка, t14 прибытие, t15 груз 50, t16 груз 0. У второго t8 топливо 40. Сопоставить с наблюдаемыми сигналами и действительным состоянием каждой роли. Для контрпримера сохранить синтаксис и изменить адрес заявки. Обнаружить неверную траекторию.

## До реализации

Внести путь тестового файла в `EXPECTED_E2E_TESTS` по [правилу RUN-F4](../0000-ui.md#версии-и-проверки). `test-controls` — только UF-00. На двух разных файлах и известных версиях обнаружить выдачу старой R, утрату events, подмену слота и ложный saved при abort. В отдельной копии изменить адрес заявки поездов, не меняя численность.

```sh
./dev/f-logic --timeout 300 test:select --file test/e2e/ui/local.test.mjs --name UF-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Отдельно зафиксировать прежние проверки каталога. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Каждый вариант подтвердить отдельно по действиям, состоянию владельца и наблюдаемому результату.

- `cases` — весь новый файл, 14 имён. UF-00, UF-01, UF-02, UF-03, UF-04, UF-05, UF-06, UF-07, UF-08, UF-09, UF-10, UF-11, UF-12, UF-13.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [обязательная проверка каталога](../0000-ui.md#проверка-каталога).
- `carrier` — все уже принятые случаи производителя в test:full. Проверить [порядок передачи](../0000-ui.md#допуск-потребителей).

```sh
./dev/f-logic --timeout 1800 test:select --file test/e2e/ui/local.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/e2e/ui/pages.test.mjs --file test/e2e/ui/routes.test.mjs --file test/e2e/ui/layout.test.mjs --file test/performance/ui/performance.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs --file test/integration/application/local.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
./dev/f-logic --timeout 3600 test:full
```

## Критерии приёмки

- [ ] `test-controls` выполняет только UF-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
