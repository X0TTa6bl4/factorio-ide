---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/ui-component/editor/assistance.test.mjs, test/fixtures/editor, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-assistance.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Применить текущую подсказку и форматирование

[Контракт и критерии](./0000-assistance.md) · [Входы и регрессия](../0000-editor.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/ui-component/editor/assistance.test.mjs` (ui-component, default, Chromium).

В изоляции и в каталоге подготовить именованные состояния closed, operations, recent, noMatches, invalid, warning, stale и shifted. Передать явные обработчики и журнал действий, проверить тождество намерений. Отдельно в реальном подключении [0003](../0003-task-_-sync/0000-sync.md) получать настоящие ответы. Тексты с ▶ взять из [AH](../../0035-epic-_-analyzer/0004-task-_-assistance/0100-tests.md#тест-кейсы), маркер исключить до открытия. Вставки и позиции сверять с буквальным ожидаемым итогом, подтверждённой D, видом origin и числом Undo. Проверять вычисление, отправку и последующее применение отдельными наблюдениями.

| Критерий | Имя | Действие | Проверяемый эффект |
|---|---|---|---|
| C1 | `EM-01` | K04. В AH-01 запросить Arithmetic, удержать результат, перейти на операцию Decider того же документа. Затем доставить ответы в обоих порядках | В первом контексте 11 арифметических операций с MUL без GT. В другом шесть сравнений с GT без MUL. Старая выдача не вытесняет действующую. Выбор GT меняет только вторую позицию. |
| C1 | `EM-02` | Ctrl+Space при закрытом меню. Стрелки, Home, End, Esc, повторное открытие и Enter. Вне меню Enter на пустой строке | Выбранный пункт видим, состояние связано с соответствующим полем. Esc не меняет текст, возвращает фокус. Enter принимает один вариант без LF. В закрытом поле Enter даёт LF. |
| C1 | `EM-03` | AH-02 с input и output поочерёдно через Tab, клик и касание. Повторить выбор после заполненного первого поля | Получены input: [▶] либо output: [▶] без лишней запятой, ровно один completion независимо от способа. После заполнения оба поля исключены. Одна отмена восстанавливает точный текст и View. |
| C1 | `EM-04` | У заполненного элемента в открытом списке набрать запятую, принять следующий вариант, закрыть завершённый контейнер Tab, выполнить Shift+Tab | Единственный разделитель и позиция следующего значения, Tab не дублирует готовую закрывающую скобку. Shift+Tab возвращает к предыдущему шагу, не теряя набранное. Проверить отдельно обычный переход фокуса вне режима заполнения. |
| C1 | `EM-05` | AH-03, AH-04 с разным регистром русского и английского запросов. Пройти категорию и выбрать железную плиту. Проверить пустой ответ и оба профиля | Слева ironPlate, справа «Железная плита», в тексте Item.ironPlate ровно с одной приставкой. Отдельные пространства Item и Recipe, только разрешённые качества. У пустого списка нет принимаемого пункта. |
| C1 | `EM-06` | Выбрать два разных допустимых ключа одного контекста, повторить первый, запросить снова. Перейти к полю, где он запрещён. Закрыть вариант без принятия | Недавний выбор различим в порядке последнего использования без дубликатов. Запрещённый ключ не возрождается, простое выделение и отмена не меняют недавние. |
| C1 | `EM-07` | Для AH-05,06 получить подтверждённые адреса сети, поля события, собственный метод и методы почты. Затем отозвать индекс и задержать старую выдачу | Совпали цвет и доступность сети, S.Sender.n без old, getAll/getNew/getLast и собственный report. При отзыве нет неподтверждённых адресов. Локальная помощь продолжает работать. |
| C1 | `EM-08` | С открытым меню по одному изменить D, localSeq при той же D, позицию, requestId при том же положении, analysisId при новой публикации, Scope, подключение. Попытаться принять старую строку | 0 замен и сдвигов фокуса от прежнего действия, текущее меню не затёрто. Положительный контроль с актуальным ответом в каждом варианте. |
| C2 | `EM-09` | AH-11,12. Явно форматировать F по очереди в line, fields и custom, принять настройку по умолчанию. Затем повторить и отменить | Отступы и разделители по настройке. Порядок r,g. Не теряются комментарии и смысл .normal. Первое форматирование — одна группа, повтор даёт 0 операций, Undo возвращает всё сразу. |
| C2 | `EM-10` | AH-13 с events, значащим LF после return и комментарием внутри строки. Сравнить повторный анализ. Удержать ответ форматирования, напечатать ещё символ | Корректная правка сохраняет смысл и schemeId с новой картой. Просроченное форматирование не перезаписывает последующий ввод и не создаёт группу. |
| C2 | `EM-11` | В обоих видах ошибка синтаксиса, затем корректный текст с предупреждением. Нажать кнопку и [клавиши](../../../docs/v2/02-editor.md) форматирования. Ввести вручную и вставить текст без команды | При invalid-syntax 0 правок, старые позиции и история целы. Предупреждение не препятствует форматированию. У всех явных команд один путь, у набора и вставки 0 вызовов format. |
| C2 | `EM-12` | Позиционировать окно AH-07, сместить каретку и пролистать, изменить текст в начале. Послать старую подсветку. Отличить незавершённое и завершённое значение | Видны только актуальные токены окна с запасом. Запрос сразу, validate через 300 мс без ввода либо сразу для завершённого значения. Одна проверка, общий анализ не ранее срока 1000 мс с учётом подтверждения. |
| C2 | `EM-13` | У текущего invalid вызвать переход по Source во второй документ за пределами окна. Удержать прежний переход при новой сессии. Затем исправить текст | Видны ошибка и доступное объяснение. Передан точный D и Span, открыт нужный документ, окно и позиция. Пока invalid прежняя топология помечена устаревшей, старые значения не текущие. Поздний переход не возвращает фокус. |
| C2 | `EM-14` | На длинном формате повторить [ED-12 и ED-13](../0003-task-_-sync/0100-tests.md#тест-кейсы) с фактическим ответом format. Отдельно начать IME при открытом меню и готовой правке | На main только решение и новое окно. Ввод ЖЯ видим один раз, известна позиция относительно подтверждённого исхода или явно сохранён конфликт. Пока действует композиция 0 принятых замен. |

## До реализации

Добавить путь этого файла в `EXPECTED_UI_COMPONENT_TESTS` по [правилу RUN-F4](../0000-editor.md#версии-и-проверки). `test-controls` — один EM-00. На реальных AH-01 и AH-02 проверить отличимость контекстов и правок. В отдельной копии перенести caret на единицу, повторить разделитель или выдать старую операцию с правильным D. Установить, что нарушены точные сравнения текста, позиции и меток.

```sh
./dev/f-logic --timeout 300 test:select --file test/ui-component/editor/assistance.test.mjs --name EM-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 для cases выполнить EM-00–08 и все regression, architecture, registry и catalog. В 0300 и на корне все пять полных проверок.

```sh
./dev/f-logic --timeout 900 test:select --file test/ui-component/editor/assistance.test.mjs --name EM-00 --name EM-01 --name EM-02 --name EM-03 --name EM-04 --name EM-05 --name EM-06 --name EM-07 --name EM-08
```

- `cases` — весь новый файл, 15 имён. EM-00, EM-01, EM-02, EM-03, EM-04, EM-05, EM-06, EM-07, EM-08, EM-09, EM-10, EM-11, EM-12, EM-13, EM-14.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [отдельный запуск UI](../0000-editor.md#проверка-каталога) с обоими префиксами.

```sh
./dev/f-logic --timeout 1800 test:select --file test/ui-component/editor/assistance.test.mjs
./dev/f-logic --timeout 1800 test:select --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только EM-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
