---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-configuration.md
created: 2026-12-26
updated: 2026-12-27
---

# 0100. TESTS — Разобрать конфигурацию и проверить устройства

[Контракт и критерии](./0000-configuration.md) · [Входы и регрессия](../0000-analyzer.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/contract/analyzer/configuration.test.mjs` (контракт, Node). Все строки таблицы нужны в 0200.

База F — новый Main s1 local, events пуст, configuration содержит два объявления ниже. Открывать через [настоящую цепочку](../0000-analyzer.md#входы-и-исполнители). Варианты подают ровно одно изменение в F. Для любой ошибки проверить отсутствие definition, symbols, sources и schemeId, отсутствие запуска и восстановление исходного успеха после исправления. Указывать Source с реальной D, kind=configuration, интервал проблемного литерала проверять по позиции в исходной строке. Числа стартовой версии у незатронутых D равны нулю.

```text
Constant Src(output:[r.a],signals:[{signal:Signal.A,constant:10}])
Arithmetic Calc(input:[r.a],output:[g.b],leftOperand:{signal:Signal.A,source:[r]},operation:MUL,rightOperand:{constant:2},outputSignal:Signal.B)
```

| Критерий | Имя | Вход и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `AC-01` | Открыть F, вызвать analyze, передать definition без правки в Engine, запустить и сделать шаг | На r0 valid, diagnostics пусты, один UUID schemeId внутри и снаружи. Две сети red и green. У Src enabled=true, input=[], у Calc source=[red]. Signal.A и B — virtual/signal-A и signal-B normal. На t0 A=10 и B=0, на t1 B=20 от Calc. |
| C1 | `AC-02` | Взять дословно [ANL-007](../../../docs/v2/modules/analyzer/README.md#anl-007). Добавить оба вида комментариев и конечную запятую, изменить имя на Src_1. Проверить строку с пустым Constant(signals:[]) отдельно | Две локальные константы подставлены, железная плита 100 и A=200 на t1. g.control зарегистрирована входом. Пустой Constant имеет оба пустых массива портов и включён. |
| C1 | `AC-03` | В F убрать запятую между полями, заменить скобки объявления на фигурные, добавить незакрытый комментарий или выражение 1+1 вместо 2. Отдельно повторить поле, добавить лишнее, переименовать Src в Calc либо CALC | Синтаксические ошибки invalid-syntax. Повтор или незнакомое поле — invalid-input у соответствующего ключа. Имена дают duplicate-name на втором объявлении. |
| C1 | `AC-04` | В F заменить 2 на k и добавить const k = 2. Задать k через другое число-константу. Затем удалить k, сменить регистр только ссылки, повторить k, замкнуть k→z→k, заменить число сигналом. Попробовать const op = 2 с operation:op | Первые варианты дают 20. Неизвестный адрес — unknown-id, повтор — duplicate-name, цикл — cyclic-reference, несовпадение типа или операция через переменную — invalid-input. |
| C1 | `AC-05` | Перед F добавить const extra = 5, в Calc убрать source либо задать []. В других вариантах source=[r,r], source у числа, input не массив, два красных порта либо g.2 | В первом случае valid и два warning по порядку unused-const, empty-source. Маска [], B=0. Ошибочные маски, тип и дубли портов invalid-input, g.2 даёт invalid-syntax у 2. |
| C2 | `AC-06` | В единственном Src заменить Signal.A по очереди на Item.ironPlate, Item.ironPlate.normal, Recipe.ironPlate, Item.noSuchEntry, Item.ironPlatte, Signal.each. Перед текстом комментарий с 😀 и LF | Предмет в обоих написаниях — item/iron-plate normal со значением 10. Рецепт — unsupported-signal на полном пути, отсутствующая запись — unknown-entry только на имени `noSuchEntry` или `ironPlatte` без `Item.` по [Q63](../../0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу), Meta в Count — invalid-input. Проверить отступ UTF-16 с учётом пары, подмена на соседний токен выявляется. |
| C2 | `AC-07` | Один Src с Item.waterBarrel=2 и Recipe.waterBarrel=5 в массиве signals. Повторить в обоих профилях | Два разных канала item и recipe с name=water-barrel, при t0 ровно 2 и 5. Значение 7 у одного или подмена рецепта предметом недопустимы. |
| C2 | `AC-08` | По одному в Src добавить к Item.ironPlate каждое из normal, uncommon, rare, epic, legendary в обоих профилях. В space-age отдельно SpaceLocation.nauvis, AsteroidChunk.metallic и Quality.rare | Разрешены normal в base и пять в space-age, остальное в base даёт unsupported-quality у качества. SpaceLocation.nauvis и Quality.rare дают space-location/nauvis и quality/rare с normal. AsteroidChunk.metallic существует как ключ, но у asteroid-chunk/metallic-asteroid-chunk channel=false. Получить unsupported-signal без подмены на разрешённый предмет того же имени [по Catalog](../../0028-epic-_-catalog/0000-catalog.md#допуск-канала). |
| C2 | `AC-09` | В Src испытать MIN_I32, MAX_I32, по единице за пределами и 0.5 в constant. В отдельной секции Bank множитель 0.5, фильтр A min=10, max=null | Границы −2147483648 и 2147483647 сохранены на t0. Три неверных количества — invalid-input. Секция даёт A=5. Множитель нельзя валидировать как constant. |
| C1 | `AC-10` | Вызвать analyze до snapshot, затем после базы с чужой S, будущей r1, иным профилем, версией "other". В открываемом Content оставить factorioVersion="2.0.0" | Соответственно not-ready, stale, stale, invalid-input, unsupported-version. Вызов с текущим Catalog успешен, Definition имеет его версию. |
| C1 | `AC-11` | В Snapshot F по одному удалить D событий, переставить D, заменить P в content.id, добавить постороннее поле, изменить тип текста, дублировать ID. В валидной конфигурации задать режим Selector COUNT с лишним sort | Для повреждённых снимков invalid-input и сохранение исходного F. Для режима — invalid с диагностикой invalid-input у sort. В отдельной проверке прямой Engine отвергает ту же форму. |
| C1 | `AC-12` | В Calc выбрать ADD, неизвестное поле вместо rightOperand, затем передать допустимый синтаксис с двумя недопустимыми каналами Recipe.ironPlate в разных Count. Дважды проанализировать ошибочный ввод | Неканоническая операция и неизвестное поле дают invalid-input. Две отдельные ошибки unsupported-signal упорядочены по координатам. Результаты двух публикаций отличаются analysisId, поля диагностик идентичны. |

## Политика импортов

C3. В `test/unit/architecture.test.mjs` создать `test("AA-01", …)`. На изолированном дереве проверить разрешённые собственные связи Analyzer, импорт engine/index.js и catalog/index.js, а по отдельности запреты внутренних файлов, реэкспорта из Project, динамического импорта Workers, обратного импорта из библиотек и цикла. Требуется PASS на допустимом образце, FAIL с соответствующим ребром или замкнутым путём на дефекте и PASS после его снятия. Сверять реальный граф с независимым обходом всего src. До 0300 ожидается отсутствие политики Analyzer.

## До реализации

Добавить путь этого файла в `EXPECTED_CONTRACT_TESTS` по [правилу RUN-F4](../0000-analyzer.md#версии-и-проверки). `test-controls` — `AC-00`. В test/fixtures/analyzer/ подготовить исходный текст F и помощник получения действующей базы. На настоящих версиях получить F через Project, обе формы barrel через getByKey, отдельный отказ validateSignal для Recipe.ironPlate и прямой эталон F в Engine с B=20. Подмена B на 10 и потеря D при сохранённой R должны выявляться.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/analyzer/configuration.test.mjs --name AC-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 нужны cases и regression. В 0300 и на корне — все четыре команды. AA-01 входит в architecture.

- `cases` — весь новый файл, 13 имён. AC-00, AC-01, AC-02, AC-03, AC-04, AC-05, AC-06, AC-07, AC-08, AC-09, AC-10, AC-11, AC-12.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/analyzer/configuration.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] `test-controls` выполняет только AC-00. Контрпример обнаружен, причина проверена.
- [x] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
