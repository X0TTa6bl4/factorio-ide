---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/editor/browser.test.mjs, test/fixtures/editor, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-browser.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Пройти рабочие сценарии в браузере

[Контракт и критерии](./0000-browser.md) · [Входы и регрессия](../0000-editor.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/editor/browser.test.mjs` (integration, default, Chromium). Все строки таблицы нужны в 0200.

Подключить [реальную композицию](../0003-task-_-sync/0000-sync.md#контракт). Проверять оба вида. Использовать нативный ввод браузера, подтверждать доверенное происхождение событий там, где это применимо. По каждому действию сохранить последовательность DOM-событий, inputType, isComposing, изменения выделения, фактические origin и localSeq, подтверждённый текст, r и D. Содержимое полного документа прочитать через Project по ограниченным диапазонам вне интервала измерений. Отдельно дождаться новой подсветки, актуальных вариантов и диагностики. Версию старого ответа и сам факт его доставки доказать до проверки отсутствия эффекта.

### Композиция и устройства

На настоящем фокусированном поле Chromium проверить поддержку [команд Input](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/Input.pdl) в установленном браузере. Через CDP Input.imeSetComposition задать и изменить кандидата. Для отмены использовать пустой текст. Для фиксации применить поддерживаемый текущей версией способ браузерного ввода, проверить действительное завершение compositionend и итоговое значение. До проверки компонента тем же способом подтвердить механизм на отдельном нативном поле. Вызов dispatchEvent или одно изменение value не засчитывать за IME. Если настоящий маршрут не состоялся, зафиксировать ограничение, не считать это успехом. Это контроль механизма Chromium. Отдельно отметить непроверенные системные клавиатуры и устройства.

Для клавиш использовать действительную платформу и [сочетания редактора](../../../docs/v2/02-editor.md). Различать Ctrl и Meta, альтернативу Ctrl+Y вне macOS. Когда нужной платформы нет, проверить разбор её комбинации отдельным детерминированным примером и отметить, что он не подтверждает работу ОС. Для узкого профиля включить поддержку касания, сверить тип устройства события. Проверка в эмуляции не доказывает удобство на телефоне.

### Сценарии

| Критерий | Имя | Вход и действие | Наблюдение |
|---|---|---|---|
| C1 | `EB-01` | В «AB» заменить выделенную B клавишей C. Задержать подтверждение и набрать D,E. Переключить документ до ответа | В каждом промежуточном состоянии видны AC, ACD, ACDE с head=2,3,4. В Project AC до следующего пакета, затем ACDE. Переключённое поле и фокус не затронуты. |
| C1 | `EB-02` | Через настоящий буфер вставить между A и B многострочный фрагмент с 😀, LF, кавычками и неполным выражением. Выполнить клавиатурой Undo и Redo после подтверждения | Вставка сохранила текст, одна origin=paste и одна группа. После Undo AB и исходный View, после Redo точный фрагмент один раз. Нет вызова format. |
| C1 | `EB-03` | Между A и B начать композицию, показать кандидаты «に», «日本». Удержать старую подсказку и формат до середины композиции. Завершить вводом «日本» | События композиции и видимое промежуточное значение подтверждены, старые замены не сработали. Итог A日本B, caret=3, один принятый ime, один Undo возвращает AB. |
| C1 | `EB-04` | Начать композицию над выделенной B в AB, несколько раз изменить кандидата, затем отменить. В следующем опыте после завершения сразу дописать C | При отмене прежний текст и 0 новых групп и применений. При завершении приняты финальный кандидат и C ровно по разу. Снять C, затем композицию с исходным выделением. |
| C1 | `EB-05` | На рабочем поле выполнить completion input и output через клавиатуру, мышь и отдельное касание. Закрыть меню, напечатать обычную строку и пройти парные скобки | Правки совпадают с [EM-03](../0004-task-_-assistance/0100-tests.md#тест-кейсы). Одна вставка без второго события от синтезированного click. Каретка внутри, фокус в актуальном поле. |
| C1 | `EB-06` | На валидных Configuration и Events выполнить явное форматирование горячими клавишами, затем Undo и обе доступные команды Redo на независимых входах. Отдельно ошибочный текст и комбинация вне поля | Одна и та же команда у кнопки и клавиш, после Undo прежний текст и View. На синтаксической ошибке нет записи. Вне поля редактор не перехватывает чужой ввод. |
| C2 | `EB-07` | Принять обратное выделение, горизонтальную и вертикальную прокрутку в многострочном документе. Перейти между двумя s и двумя видами. Выполнить reload и заново открыть тот же проект | До reload раздельные история и View сохраняются. После него прежний допустимый View восстановлен переданным обработчиком, Undo пуст и новая сессия не принимает поздние результаты. |
| C2 | `EB-08` | Укоротить один текст в переданном Content до нового открытия. Попытаться вернуть View за его пределами и затем в середине пары. Загрузить View одноимённого раздела другого проекта | Неверный диапазон отвергнут до применения. Отобразить допустимый начальный View. Чужая сохранённая позиция не используется. Прочие документы сохранили собственные координаты. |
| C2 | `EB-09` | Запросить переход по ошибке и отдельно к порту вне окна. До ответа перейти в другой вид или изменить текст. Доставить старое разрешение перед актуальным и после него | Ни одна старая цель не получает фокус. Действующая цель открывается с правильным Source и подсвеченным фрагментом. Переход сам не меняет текст или ревизии. |
| C2 | `EB-10` | Удержать выдачу подсказок, снять подписку, выполнить destroy и повторно смонтировать поле в том же контейнере. Набрать одиночный символ. Повторить 20 циклов | На каждом цикле 1 input, без дублей, прежняя подписка молчит. Старое меню не видно. После release ноль активных ресурсов завершённой сессии сверх зафиксированного исходного количества. |
| C2 | `EB-11` | С фокусом в одном из двух независимых экземпляров обновить данные другого. На 390×700 и 1440×900 с переносом и без него повторить смену шрифта и возврат к каретке за пределами окна | Выделение, фокус, прокрутка и меню независимы. Номера и видимая позиция соответствуют исходным LF. Ноль лишних правок при изменении видовых параметров. |

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-editor.md#версии-и-проверки). `test-controls` — только EB-00. На нативном поле без Editor убедиться в работе клавиш, настоящего буфера, отмены и фиксации композиции. Изъять из копии журнала compositionend, заменить событие ручной отправкой и удвоить финальный input с тем же текстом. Независимые проверки выявляют каждый дефект.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/editor/browser.test.mjs --name EB-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

Каждый кейс требует контроля обработки в реальном поле до приёма подтверждения. После проверок сопоставить обычный профиль и подключённый preload полного прогона. В отдельном каталоге не имитировать сессию.

- `cases` — весь новый файл, 12 имён. EB-00, EB-01, EB-02, EB-03, EB-04, EB-05, EB-06, EB-07, EB-08, EB-09, EB-10, EB-11.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [отдельный запуск UI](../0000-editor.md#проверка-каталога) с обоими префиксами.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/editor/browser.test.mjs
./dev/f-logic --timeout 1800 test:select --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только EB-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
