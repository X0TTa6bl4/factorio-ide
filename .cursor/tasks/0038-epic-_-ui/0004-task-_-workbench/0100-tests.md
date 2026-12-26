---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/ui-component/ui/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/ui-component/ui/workbench.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-workbench.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Собрать дерево, редактор, диагностику и пульт

[Контракт и критерии](./0000-workbench.md) · [Входы и регрессия](../0000-ui.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/ui-component/ui/workbench.test.mjs` (ui-component, default, Chromium). Все строки таблицы нужны в 0200.

Сверять фактические обработчики, ID, Doc, диапазон, View и журнал публикаций. Для текста использовать [EM](../../0036-epic-_-editor/0004-task-_-assistance/0100-tests.md#тест-кейсы), для ожидаемого порядка дерева [SD](../../0037-epic-_-application/0002-task-_-documents/0100-tests.md#тест-кейсы). В каталоге переключать те же видимые состояния.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `UW-01` | Запросить первую и следующую порции children, раскрыть и скрыть папку до ответа, выбрать одноимённые разделы в разных папках | Верные parent, offset, limit и ID. Нет обхода всего дерева и выбора по тексту. Старая порция не открывает папку. |
| C1 | `UW-02` | Создать, переименовать, переместить, скопировать и удалить раздел, изменить область. Отказать удалению последнего раздела и непустой папки | Каждая команда адресная. Вид, выбор и имена меняются только по принятию владельца. Отказ различим и не убирает прежнюю цель. |
| C1 | `UW-03` | Набрать в configuration и events, перейти в другой раздел, вернуться с обратным выделением и прокруткой | Работает принятый src/editor/view.js. У документов разные история и View. Выбор сам не изменяет D. Нет дополнительного полного текста. |
| C1 | `UW-04` | Пройти порции диагностики, выбрать вторую запись, задержать её открытие и сменить документ | Переданы точное происхождение и ID цели. Позиция меняется после открытия. Прежняя диагностика не получает фокус, новое состояние не затирается. |
| C2 | `UW-05` | Открыть #settings и #settings/editor, изменить размер и перенос, отменить, затем применить | Изначально 12 и без переноса. Принятые свойства видны в редакторе, отменённые не записаны. Текст, каретка и ревизия не меняются. |
| C2 | `UW-06` | Изменить line, fields и custom с выбором полей отдельно для двух типов. Снять индивидуальную настройку, проверить образец и ручное форматирование | Образец по действующим правилам Analyzer. Ручной ввод и вставка не переписаны. Явная команда даёт ожидаемый текст EM-09, одна отмена возвращает исходный. |
| C2 | `UW-07` | Вызвать поиск сигнала по-русски и по ключу, сменить контекст, принять выбор с клавиатуры и касанием по EM-05,08 | Видны подпись, ключ, тип и допустимое качество. Ровно одна вставка правильного варианта. Старая выдача недоступна. |
| C3 | `UW-08` | По очереди дать empty, pending, invalid и ready. Попытаться исполнить недоступное действие | Показана причина. При pending и invalid последнее дерево доступно без чисел и неподтверждённых переходов. Недоступная команда не передана. |
| C3 | `UW-09` | На paused нажать Шаг, удержать и отклонить команду, затем принять другой шаг. Сменить скорость по очереди на 1,2,4,10 | Нажатие или ответ об отправке сохраняет показание до update. Шаг подтверждён раз, скорость меняется по принятой модели, нет новой команды при отрисовке. |
| C3 | `UW-10` | Пройти Play, Pause, Back, Reset. Повторить устаревшую публикацию, затем неверное тело текущей версии | Тип команды зависит от показанного состояния. Поздний снимок ignored, дефект текущего resync, последнее показание сохраняется. |
| C3 | `UW-11` | Показать ERR 15 с данными 14, снять ошибку через Back. Затем lost и Reset | Раздельны 15 ERR и «Данные тика 14». После Back остаётся 14. При lost нет достоверного тика или продолжения, нужен Reset. |

## До реализации

Внести путь тестового файла в `EXPECTED_UI_COMPONENT_TESTS` по [правилу RUN-F4](../0000-ui.md#версии-и-проверки). `test-controls` — только UW-00. Для каждой из копий поменять ID узла, принять устаревшую позицию и показать тик при отправке. Показать, какое независимое чтение выявляет соответствующий дефект.

```sh
./dev/f-logic --timeout 300 test:select --file test/ui-component/ui/workbench.test.mjs --name UW-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Отдельно зафиксировать прежние проверки каталога. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

На 0200 и корне выполнить все команды. Каждый вариант подтвердить отдельно по действиям, состоянию владельца и наблюдаемому результату.

- `cases` — весь новый файл, 12 имён. UW-00, UW-01, UW-02, UW-03, UW-04, UW-05, UW-06, UW-07, UW-08, UW-09, UW-10, UW-11.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [обязательная проверка каталога](../0000-ui.md#проверка-каталога).

```sh
./dev/f-logic --timeout 1800 test:select --file test/ui-component/ui/workbench.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/ui-component/ui/shell.test.mjs --file test/viewmodel/ui/window.test.mjs --file test/ui-component/ui/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs --file test/unit/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только UW-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
