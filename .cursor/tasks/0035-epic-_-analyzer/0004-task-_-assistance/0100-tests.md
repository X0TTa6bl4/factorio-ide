---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/module/analyzer/assistance.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, test/fixtures/engine-events, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-assistance.md
created: 2026-12-26
updated: 2026-12-27
---

# 0100. TESTS — Дать локальные подсказки и форматировать оба документа

[Контракт и критерии](./0000-assistance.md) · [Входы и регрессия](../0000-analyzer.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/module/analyzer/assistance.test.mjs` (модуль, Node). Все строки таблицы нужны в 0200.

В Node через Project открыть [F](../0001-task-_-configuration/0100-tests.md#тест-кейсы) и получить реальный анализ. База до местных правок — D0 и localSeq=0. Передать assistant точный снимок и индекс того же R. Варианты с иным текстом используют отдельную свежую базу. Символ ▶ отмечает позицию и в документ не входит. К каждой проверяемой подсказке применить ровно возвращённый Edit к исходному видимому буферу и проверить итог с кареткой. Нельзя достраивать скобки, ключи или разделители в тесте.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `AH-01` | Один текст с `Arithmetic(operation:▶)` и `Decider(conditions:[{operation:▶}])`. Дважды complete с разными position и requestId при той же D, местная помощь без индекса | В первой позиции 11 операций Арифметики по KA-02, в том числе MUL без GT. Во второй шесть сравнений по DC-01, GT без MUL. При выборе MUL и GT каретка сразу после собственного токена. Поздний ответ проверяет AW. |
| C1 | `AH-02` | Набрать `Arithmetic(in▶)`, `Arithmetic(output:[],in▶)`, `Arithmetic(input:[]▶)`, затем заполнить оба поля. Аналогично начать output. Отдельно `Selector(operation:COUNT, ▶)` | Для input и output вставить соответственно `input: [▶]`, `output: [▶]`. После заполненного поля при выборе следующего ровно одна запятая и пробел. Заполненные не предлагаются. В COUNT есть signal, нет полей sort и compare. |
| C1 | `AH-03` | Внутри Count после signal: ввести Item. и запросы ironPlate, IRON-PLATE, ЖЕЛЕЗНАЯ ПЛИТА и Iron plate. Отдельно проверить поиск waterBarrel под Item и Recipe | Вставка Item.ironPlate с одной приставкой. label «Железная плита», ветви intermediate-products и raw-material. У двух бочек различные полные пути и подписи [профиля](../../0028-epic-_-catalog/0000-catalog.md#допуск-канала). Recipe.ironPlate отсутствует. |
| C1 | `AH-04` | В обоих профилях после Item.ironPlate. запросить качества. В Count и левом операнде Arithmetic по отдельности искать Signal.each. На двух копиях загрузочных данных для Item.ironPlate повторить [CP-08](../../0028-epic-_-catalog/0001-task-_-profile/0100-tests.md#тест-кейсы), запросить ironPlate | В base только normal, в space-age пять в порядке Catalog. В Count нет each, операнд допускает each. Проверить подпись через getLabel, резерв en затем id на разрешённой записи. Технические записи исключены. |
| C1 | `AH-05` | На [G](../0002-task-_-topology/0100-tests.md#тест-кейсы) запросить новое имя после r. и g. в West и Bus. Затем в Bus принять глобальную r.n1 и запросить снова в East и Spare | Сначала свободны в West красная n2, зелёная n1. В Bus свободна красная n1. После глобальной регистрации в East и Spare следующая красная n2. Нет повторов в одной выдаче. При null не подмешивать связи других разделов. |
| C1 | `AH-06` | В [S](../0003-task-_-program/0100-tests.md#тест-кейсы) в Receiver запросить S.Sender., this.messages., r.storage. и после добавления метода report(){} — this. Затем отозвать индекс | В актуальном контексте есть n без old, getAll/getNew/getLast, для сети get/read/set/pulse/clear, собственный явно объявленный метод report в контексте this. Нет доступа к служебным методам. После отзыва неподтверждённую связь S.Sender не предлагать. |
| C2 | `AH-07` | В длинном документе с 100 строками комментариев, F и ещё 100 строками запросить Span второй строки F, сдвинуть к первой. Повторить с events, включающими строку и комментарий. Попробовать позицию внутри пары 😀 | Подсвечены реальные ключи и токены видимого диапазона, комментарий и строка различены. Каждый range соответствует тексту и допустимому запасу, нет полных 202 строк. Разрез пары — invalid-input. |
| C2 | `AH-08` | В локальном документе незавершённый `Arithmetic(operation:M▶)`, завершить MUL. В отдельной допустимой конфигурации применить пустой source, затем убрать запятую между свойствами | Подсказка MUL доступна до общего анализа. Статическая проверка не запускает Simulation, не обновляет глобальный индекс. Пустой source даёт warning, пропуск разделителя invalid-syntax со своим Source. |
| C2 | `AH-09` | Проверить Cursor с чужой S, старой D после принятой правки, прежним localSeq, неверным UUID, position=−1 и length+1. Отдельно проверить позиции 0 и length | Чужой или устаревший контекст даёт stale, неверная форма и недопустимая позиция invalid-input. Обе границы допускают запрос, включая пустую выдачу. Вызов со старым analysisId не возвращает прежние связи. |
| C2 | `AH-10` | Локальные вставки «A», затем «B» в пустой документ. Связать с m только seq1 до отправки A. Получить от Project изменение D1, затем связать seq2 с другим ID и принять B на базе D1. Повторить с объединением обеих правок в один пакет | Видимый итог каждый раз AB ровно один раз. Подсветка [0,2) относится к AB до и после первого подтверждения. После второго D2, у объединённого D1, localSeq=2 в обоих. Лишняя копия A либо B обнаруживается по допустимой правой границе 2 и отказу [0,3). |
| C3 | `AH-11` | Взять `Constant(enabled:true,signals:[])` и по очереди задать режимы Constant line, fields и custom с breaks=[signals]. Повторить с пустой таблицей | В line одна строка с разделителем «, ». В fields и по умолчанию поля на отдельных строках с одной табуляцией, закрывающая скобка на уровне объявления. В custom первое поле на первой строке, перед signals перенос с табуляцией. Второй format не создаёт правок. |
| C3 | `AH-12` | В F задать маску [g,r] при двух входах разных цветов, добавить комментарий и .normal. Явно вызвать format и передать выход как одну правку через Project. Повторить с предупреждением | Получены [r, g], каноническое написание без избыточного .normal и сохранённый комментарий. После принятой правки тот же schemeId, новые координаты, B=20. Предупреждение не мешает форматированию. |
| C3 | `AH-13` | Вызвать format для events с вложенным блоком, строкой "x // y", комментарием и значащим LF после return. Повторно проанализировать. Отдельно проверить синтаксический обрыв обоих языков | Вложенные строки с табуляцией, строковый литерал, комментарий и смысл LF сохранены. Прежний schemeId. При синтаксической ошибке invalid-syntax без Edit и изменения D. |
| C3 | `AH-14` | Для custom передать неизвестный тип, неизвестное поле, повтор имени, пропущенный breaks, постороннее поле или mode="other". Провести локальные input с ручным текстом и вставкой без запроса format | У повреждённых настроек invalid-input. До явного вызова нет форматирования, исходные пробелы и .normal сохраняются. В контрольном образце подменить caret на +1 и потерять разделитель, каждая ошибка обнаруживается. |

## До реализации

Добавить путь этого файла в `EXPECTED_MODULE_TESTS` по [правилу RUN-F4](../0000-analyzer.md#версии-и-проверки). `test-controls` — `AH-00`. Получить настоящий индекс и оба текста S через 0003. Проверить условия AH-01 по фактическим getOperations. На заранее заданной замене `in` → `input: []` проверить скобки и каретку, обнаружить подмену позиции на единицу и старую D.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/analyzer/assistance.test.mjs --name AH-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

Все четыре команды нужны в 0200 и на корне. Независимо от UI проверить результат фактической вставки.

- `cases` — весь новый файл, 15 имён. AH-00, AH-01, AH-02, AH-03, AH-04, AH-05, AH-06, AH-07, AH-08, AH-09, AH-10, AH-11, AH-12, AH-13, AH-14.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/analyzer/assistance.test.mjs
./dev/f-logic --timeout 600 test:select --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] `test-controls` выполняет только AH-00. Контрпример обнаружен, причина проверена.
- [x] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.

## Контекст шага

- [0028/0001/0100. Тест-кейсы](../../0028-epic-_-catalog/0001-task-_-profile/0100-tests.md#тест-кейсы)
- [TST-002](../../../docs/v2/testing/strategy.md#tst-002)
