---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/analyzer/configuration.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/topology.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-topology.md
created: 2026-12-26
updated: 2026-12-27
---

# 0100. TESTS — Разрешить области сетей и сохранить адреса

[Контракт и критерии](./0000-topology.md) · [Входы и регрессия](../0000-analyzer.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/contract/analyzer/topology.test.mjs` (контракт, Node). Все строки таблицы нужны в 0200.

База G — четыре раздела по порядку. В локальных West s1 и East s2 по одному `Constant Src(output:[r.n1],signals:[{signal:Signal.A,constant:2}])`, у East число 5. Глобальные Bus s3 и Spare s4 пусты. События пусты. После open и каждой операции Project передать точный изменённый вход в прежний Analyzer, выполнить analyze. Каждую успешную Definition отдельно передать в Engine, прочитать связи, t0 и реальные вклады. Сравнить с полным расчётом нового Analyzer на snapshot той же R до следующей правки, а ожидаемые суммы, области, порядок и диапазоны — с независимыми исходниками.

### Сценарии AN-01–AN-12

| Критерий | Имя | Действие | Независимое ожидание |
|---|---|---|---|
| C1 | `AN-01` | В G по очереди ввести в Bus и Spare `Constant(output:[r.n1],signals:[])`, удалить содержимое Bus, затем Spare | Пять ревизий. Сначала отдельные значения 2 и 5. Далее три раза общая сумма 7 из двух вкладов, потом снова 2 и 5. У общей сети новый ID, сохранён на всех трёх стадиях, sectionId=null, source в West. У разделённых сетей два новых ID. Число соединений 1+1,3,4,3,1+1. |
| C1 | `AN-02` | В G зарегистрировать в Bus только вход через `Selector(input:[r.n1],operation:COUNT,signal:Signal.Z)` без выхода. Затем сменить Bus на local | Вход достаточен для суммы 7. После смены области три красные сети, у Bus пустая и одна связь in. Вклады West и East снова раздельны. |
| C1 | `AN-03` | В G добавить к выходу West g.n1 перед r.n1. Дать глобальную регистрацию только g.n1. Потом в West отдельно попробовать соседний порт r.N1, дважды r.n1 на одном выходе и два разных красных на выходе | В Definition цвета в порядке red, green. Только зелёная общая, её A=2, две красные по-прежнему 2 и 5. Коллизия имени в области даёт duplicate-name, нарушения порта invalid-input. |
| C1 | `AN-04` | Скопировать West в новый локальный North. Сделать копию global, затем переместить её первой. Удалить копию | Поначалу три независимых значения 2,5,2. После объединения 9. После переноса всё ещё 9, общий source в North и порядок вкладов North, West, East. После удаления только отдельные 2 и 5. |
| C2 | `AN-05` | Для [F](../0001-task-_-configuration/0100-tests.md#тест-кейсы) запросить переход от Src к красному выходу, от Calc к красному входу и зелёному выходу. Затем сменить по одному цвет, направление, deviceId, networkId и проверить старый analysisId после новой публикации | Позиции первого r.a, второго r.a и g.b соответственно. Для отсутствующего сочетания unknown-id, для старой публикации stale. Использование первой координаты для обеих ссылок выявляется. |
| C2 | `AN-06` | В F добавить комментарий с LF перед Src, лишние пробелы и .normal. Затем изменить 10 на 12 | После оформления новые analysisId, r и D, сдвинутый Source, прежние ID и schemeId, B=20 на t1. При 12 новый schemeId, те же именованные ID, B=24 на t1. |
| C2 | `AN-07` | В F оставить g. вместо g.b, исправить, затем удалить Calc целиком и вернуть принятым изменением. Отдельно сменить имя Calc или тип на корректный Selector с теми же портами | Неполный ввод invalid и не даёт перехода, исправление сохраняет прежнюю схему и ID. После принятого удаления g.b и Calc получают новые ID при возврате. Смена имени/типа меняет идентичность Calc. Несвязанная r.a сохраняется. |
| C2 | `AN-08` | В F убрать имя Calc, перед ним вставить непохожий Constant. Отдельно взять две одинаковые безымянные копии Calc с комментариями L, R. Явно заменить весь диапазон двух блоков с перестановкой пометок и без истории переноса. Сравнить с одним форматированием пробелов без перестановки | Вставка сохраняет прежний Calc. При недоказуемой перестановке оба ID новые, старые переходы недоступны. Форматирование сохраняет ID по порядку. |
| C2 | `AN-09` | В одном разделе два источника One и Two на r.x и r.y со значениями 2 и 5. Обменять только выходы одной правкой, затем поменять порядок объявлений | Множество имён прежнее, но у r.x теперь 5 от Two, у r.y 2 от One. Разрешаются новые координаты. ID сетей и именованных устройств стабильны. Смена подключений и затем значимого порядка даёт новые schemeId. |
| C3 | `AN-10` | В G заменить 2 на 3, затем 5 на 6. Доставить только второе изменение. Восстановить базу r2, предложить прежний снимок r0. Добавить 7 вместо 6 | До восстановления base-mismatch, на r0 всё ещё 2 и 5. После snapshot значения 3 и 6. Старый snapshot даёт stale. Следующее изменение даёт 3 и 7. |
| C3 | `AN-11` | В корректном изменении G по одному подменить S, убрать D, изменить documentRevision новой D, изменить итоговую r с 1 на 2. Повторить корректный запрос с той же нагрузкой до Ack | Чужая S — stale, поломка формы и непоследовательные версии — invalid-input, до принятого изменения база исходная. Корректный повтор оставляет один результат r1, D1. |
| C3 | `AN-12` | В G переименовать West в North. Затем ввести глобальную регистрацию Bus. В контрольном запуске у одного читателя подменить только актуальную общую связь прежней локальной при правильной r | После переименования сети West и East по-прежнему независимы. На изменении одной регистрации обе дают одну 7. У подмены расходятся getConnections и количественная проверка. Связь проверяется до какого-либо повторного открытия. |

## До реализации

Добавить путь этого файла в `EXPECTED_CONTRACT_TESTS` по [правилу RUN-F4](../0000-analyzer.md#версии-и-проверки). `test-controls` — `AN-00`. Провести F на 0001 через Engine до B=20. На отдельных экземплярах Project открыть G, получить снимки до и после первой глобальной регистрации, подтвердить r0 и r1, оба значения текста. В копии результата F обнаружить потерянный порт при прежней метке.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/analyzer/topology.test.mjs --name AN-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 и на корне обязательны четыре команды.

- `cases` — весь новый файл, 13 имён. AN-00, AN-01, AN-02, AN-03, AN-04, AN-05, AN-06, AN-07, AN-08, AN-09, AN-10, AN-11, AN-12.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/analyzer/topology.test.mjs
./dev/f-logic --timeout 600 test:select --file test/contract/analyzer/configuration.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] `test-controls` выполняет только AN-00. Контрпример обнаружен, причина проверена.
- [x] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.

## Контекст шага

- [TST-002](../../../docs/v2/testing/strategy.md#tst-002)
