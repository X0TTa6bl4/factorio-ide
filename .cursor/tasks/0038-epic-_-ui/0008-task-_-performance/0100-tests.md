---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/ui-component/ui/workbench.test.mjs, test/e2e/ui/pages.test.mjs, test/e2e/ui/routes.test.mjs, test/e2e/ui/layout.test.mjs, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/performance/ui/performance.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, test, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ./0000-performance.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Измерить обновление канала и принять страницы в памяти

[Контракт и критерии](./0000-performance.md) · [Входы и регрессия](../0000-ui.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/performance/ui/performance.test.mjs` (performance, performance-smoke). Все строки таблицы нужны в 0200.

Вход P06. У каждой из первых 999 сетей по одному Constant. На последней один пустой Constant для регистрации и два события по [AX-11](../../0035-epic-_-analyzer/0006-task-_-execution/0100-tests.md#тест-кейсы). На t1 вклады +12 и −12. На t2 в варианте A они равны +14 и −14, в B равны +14 и −12. До измерения загрузить индексы и открыть канал, сохранив фокус на первом вкладе. Эталонные полные чтения и восстановление исходной базы выполнять за пределами наблюдения.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `UT-01` | Открыть тексты P06, проверить фактические роли, сети и порт каждого устройства, затем получить и раскрыть t1 | 1000 разных сетей, 1000 Constant, 2 запускаемых события. У последней сети правильное подключение, две части и сумма 0, обе цели реальны. |
| C1 | `UT-02` | Провести обновление A. Снять отдельно поиск изменений и путь от готового набора до действительного экрана | Одна сеть, один канал, ровно два изменённых вклада. Оба числа обновлены, сумма 0, актуальны подписи и выходы, активный элемент прежний. |
| C1 | `UT-03` | Повторить B с той же начальной границы | Одна сеть, один канал, один изменённый вклад и сумма 2. Второй вклад и его узел прежние. Переход после замера ведёт к верному диапазону. |
| C1 | `UT-04` | Для A и B посчитать работу по участкам в обоих режимах и на обоих адресах. Повторить без инструмента | После готовности набора ноль перечислений остальных сетей, массовых копий, повторных Full, перемонтажей и замен несвязанных строк. В обоих запусках одинаковы данные, цели и DOM. |
| C2 | `UT-05` | На том же экземпляре до замера отдельно вызвать известную операцию для каждого датчика. Проверить начальный Full и раздельные изменения данных и адреса | Зафиксирован точный ожидаемый прирост. Ноль после калибровки относится к измерению с новой базы. Пропавший датчик или пустой вход блокируют вывод. |
| C2 | `UT-06` | В тестовой границе добавить полный обход без изменения чисел. В других копиях подменить неизменный узел, повторить Full либо сохранить старое число при сумме 0 | Обнаружен каждый конкретный перерасход либо дефект. Проверка не зависит только от времени, суммы или общего числа строк. |
| C2 | `UT-07` | До серии подать контроль с другим правильным результатом. Повторить с потерянным событием, скрытой вкладкой для rAF и смешанными исходными границами | Контроль различим. Невалидная пара помечена с причиной, оба варианта повторены. Ошибка продукта остаётся отказом. |

### Временная серия

В 0100 подготовить `test/fixtures/ui/p06.mjs` с одним статическим UZ-01 отдельно от автоматического обнаружения. По [методике](../../../docs/v2/testing/performance.md#методика-сравнения) фиксировать исходную и измеренную версии, локальные отличия, устройство, ОС, образ, браузер, нагрузку, часы и способ согласования меток разных потоков. Замерять только действующее изменение от P06 до актуального видимого результата. Без вмешательства в обработку. Указать отдельно время до rAF.

Для каждого адреса и режима atomic и cooperative отдельно Chromium 1440×900 и 390×700 с переносом, touch и CPU 4×. По 5 прогревов, затем 3 серии по 20 годных измерений на вариант с чередованием AB и BA. Хранить исходные значения, число и причины повторов. Для каждого варианта из 60 вывести медиану, p95 как элемент 57 от единицы, максимум и абсолютную разницу, отдельно поиск. До закрепления порога не заявлять результат о комфорте или ускорении. Эмуляцию не выдавать за телефон. Завершить один проход подготовки не позднее 120 с, измеряемый переход до 10 с.

## До реализации

Внести путь тестового файла в `EXPECTED_PERFORMANCE_TESTS` по [правилу RUN-F4](../0000-ui.md#версии-и-проверки). `test-controls` — только UT-00. Снять калиброванные показания на двух малых реальных ветвях DOM и канале обмена. При тех же числах выявить лишний обход и копирование. До оптимизации записать исходную ревизию, выполнить доступные UT и timing, сохранить результаты.

```sh
./dev/f-logic --timeout 300 test:select --file test/performance/ui/performance.test.mjs --name UT-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Отдельно зафиксировать прежние проверки каталога. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 нужны cases, regression, architecture, registry и catalog. На 0300 и корне выполнить все команды, включая отдельную приёмку страниц.

- `cases` — весь новый файл, 8 имён. UT-00, UT-01, UT-02, UT-03, UT-04, UT-05, UT-06, UT-07.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [обязательная проверка каталога](../0000-ui.md#проверка-каталога).
- `timing`, `full`, `audit` — [допуск страниц](./0300-pages.md#приёмка-страниц) только на 0300 и корне.

```sh
./dev/f-logic --timeout 1800 test:select --file test/performance/ui/performance.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/ui-component/ui/workbench.test.mjs --file test/e2e/ui/pages.test.mjs --file test/e2e/ui/routes.test.mjs --file test/e2e/ui/layout.test.mjs --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только UT-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
