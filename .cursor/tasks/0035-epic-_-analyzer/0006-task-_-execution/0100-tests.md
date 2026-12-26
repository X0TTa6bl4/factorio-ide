---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/integration/analyzer/execution.test.mjs, test/fixtures/analyzer, test/fixtures/engine-events, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/engine-history, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-execution.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Исполнить результат анализа через изолированный порт

[Контракт и критерии](./0000-execution.md) · [Входы и регрессия](../0000-analyzer.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/analyzer/execution.test.mjs` (интеграция, Chromium).

Через [подлинные входы](../0000-analyzer.md#входы-и-исполнители) открывать полные configuration и events. Вызывать подготовку 0005, не подставлять Analysis, Program, сеть или исполнитель в канал. Для прямого пути использовать уже проверенную Definition в доверенной роли. Сравнить оба маршрута отдельно с ожиданиями. На каждом указанном тике сверять все целевые выходы, вклады, поля и фактические вызовы. При отсутствии соответствующей клиентской команды для истории вызвать публичный Simulation в прямом маршруте. На фоне отдельно проверить тот же ряд до доступной границы и соответствие захваченному у владельца состоянию, не расширять протокол ради теста.

База F из [AC-01](../0001-task-_-configuration/0100-tests.md#тест-кейсы) и S из [AP-01](../0003-task-_-program/0100-tests.md#тест-кейсы). Взять ID, позиции и схему из действующей публикации, независимо проверить соответствие имён и ролей. В отрицательных опытах портить одну копию при передаче, не менять проект в обход Project. Снять число подготовок, созданий Worker, constructor, main, фиксаций, discard, отправок и отзывов. Подтвердить работу наблюдателя положительным случаем и чистым повтором без него.

| Критерий | Имя | Вход и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `AX-01` | Получить S, удержать подтверждение доверенного канала, затем завершить доставку и старт. Сверить байты загрузки, включая не-ASCII в собственном строковом значении, и все этапы EW-01 | До общей готовности нет допуска и исполнения. После неё одна поставка, один допуск prepare, один импорт проверенного UTF-8 из code с LF между фрагментами, URL отозван. На границе 0 n=seen=0 и 0 main, на t1 O.A=11 и n=1. |
| C1 | `AX-02` | Повторить [EW-11 и EW-13](../../0032-epic-_-engine-events/0002-task-_-event-runtime/0100-tests.md#тест-кейсы) с S. Отдельно заменить code, original, привязки, согласованную пару портов, программу целиком на другую структурно допустимую. Подменить байт между подготовкой и импортом | При несовпадении с доверенной копией forbidden-operation до исполнения. Для постороннего канала, неверного Scope и epoch отказ 0031 до установки. Ноль выполненных подмен. Неповреждённый S запускается только в своём контексте. |
| C1 | `AX-03` | Убрать доверенную поставку, сорвать загрузку, подать адрес или флаг в Program, проверить повторное использование ранее отозванного адреса и отсутствие доступного гостю запасного источника | Неподдерживаемые поля отклоняются по EP. При отсутствии допуска либо срыве изоляции event-isolation-unavailable. URL, если создан, отозван и при отказе. Нет второго места загрузки, действий constructor или перехода к тестовой выдаче. F без событий запускается. |
| C1 | `AX-04` | По [EW-12–14](../../0032-epic-_-engine-events/0002-task-_-event-runtime/0100-tests.md#тест-кейсы) сверить реальный инициатор подключения, origin и политики ответов отдельно страницы, frame и скрипта Worker. Убрать необходимое разрешение локальной загрузки и отдельно нарушить требуемую изоляцию | Рабочий путь использует только утверждённую точку. У гостя ровно EventPort, нет прямой связи с Project, индексом, хранилищем, клиентом, внешними ресурсами или источником подготовки. При недоказуемой политике исполнение недоступно. Повторить исходные проверки WE и контроль внешнего таймаута. |
| C1 | `AX-05` | Подать запрещённые формы AP-04–11, включая недостижимую ветвь, рекурсию, обращение по вычисляемому адресу устройства и доступ к загрузчику. Выполнить разрешённую часть AP-07–11, в том числе динамическое чтение собственного ключа объекта | Для каждого запрета точная диагностика, 0 поставок, загрузок и запусков. Для каждого разрешённого метода сверить полученные собственные данные с вручную заданным значением. Контроль EW-01 даёт sum=6, label=ab, values=[4,6], root=3. Недопустимый ключ данных во время выполнения останавливает шаг без фиксации. |
| C2 | `AX-06` | E01. S с тремя разными сетями и двумя цветами, добавить пустой Constant. Снять getConnections до старта, запустить два независимых экземпляра одного Circuit, шагнуть первым. Отдельно удалить регистрацию O | Состав AP-01 и AP-03 с пустым устройством без порта, 0 constructor до старта. Первый на t1 с n=1, второй на t0 с n=0 и другим runId. После удаления unknown-id без старта. |
| C2 | `AX-07` | E02. Добавить к F третий выход C=B+5 через SUM с читаемой g.b. Поменять порядок деклараций. Отдельно замкнуть X=X+1 на одну сеть | A,B,C на t0…2 равны (10,0,0), (10,20,5), (10,20,25) в обоих порядках. X на t0…3 равен 0,1,2,3. |
| C2 | `AX-08` | E03, E04. На общей сети два источника A=10 и −10. Повторить с MAX_I32 и 1. Для секции использовать [KC-02](../../0030-epic-_-engine-devices/0001-task-_-constant/0100-tests.md#проверки), min=10. Отдельно создать оба канала waterBarrel по AC | При нуле обе части сохранены, переполнение даёт MIN_I32. Множители 0.5, 0 и −1 дают 5, 0 без вклада, −10 с t0 без накопления по t100. Одинаковое имя у Item и Recipe не смешивает вклады. |
| C2 | `AX-09` | E05, E06. [KA-01](../../0030-epic-_-engine-devices/0002-task-_-arithmetic/0100-tests.md#проверки), затем [DC-01](../../0030-epic-_-engine-devices/0003-task-_-decider/0100-tests.md#проверки) с порогом 2 и фиксированным выходом 1 | Для 10 SUB 2 ответ 8, ADD отклонён до старта. Для входов 1,2,3 сравнения GT, LT, EQ, GTE, LTE, NEQ дают маски 001,100,010,011,110,101. |
| C2 | `AX-10` | E07. [KS-01](../../0030-epic-_-engine-devices/0004-task-_-selector/0100-tests.md#проверки), [KT-06](../../0030-epic-_-engine-devices/0005-task-_-random-time/0100-tests.md#проверки). Отдельно изменить переданный объект world после создания Analyzer и создать новый с иным origin. Убрать world | DESC, EQ и индекс 1 на A=10,B=3,C=−2 дают только B=3. У TIME при origin=5 и dayLength=4 на t1 (5,1,4), на t4 (8,0,4). Мутация вызывающего не влияет. Новый origin меняет смысл и результат, не использовать прежний прогон. Без world диагностика invalid-input у TIME, нет создания схемы. |
| C2 | `AX-11` | E08. Два события дают +12 и −12 на t1, +14 и −14 на t2. Подключить Calc, затем добавить на другую входную сеть значимый канал и изменить обе сети в один тик | Сумма ноль в обоих срезах. getChanges содержит обе новые части, читатель одной суммы не получает ложной активации. При одновременном значимом изменении двух входов одна активация на следующий тик. Сверить фактические вызовы и ряд целиком с полным проходом. |
| C2 | `AX-12` | E09, E10. 101 шаг с лимитом 100, два random в constructor и два в main, RANDOM interval=3 по HR-05. Сохранить границу 72. От 101 выполнить 100 Back и ещё один, повторить до 80. Отдельно restore(72), затем reset и новый запуск | Вернуться до 1, следующий back даёт history-exhausted без сдвига. Тот же seed, фазы и индексы 0 и 1. Оба ряда до 80 совпали, выборы на 72,75,78. При restore нет нового конструктора. При новом запуске новый seed и runId, различие чисел не требуется. |
| C3 | `AX-13` | E11. S с двумя вызовами каждого чтения почты, затем примеры EV-04, EV-06, EV-09 и унаследованный main из AP-02 | На читаемых t4,5,6 по S выдачи ([],null,null), ([M],M,M), ([],null,M) при обоих чтениях, sentTick=4 и deliveryTick=5. В опыте ответа message.from доставляет исходное 2 на t2. Импульс 50+100 на три шага даёт 150,150,150,50. После clear остаётся только 3 чужого вклада, второй цвет прежний. В наследовании выход конечного раздела, Source объявления в Base. |
| C3 | `AX-14` | E12. Из текстов собрать вариант [EF-01](../../0032-epic-_-engine-events/0004-task-_-event-faults/0100-tests.md#тест-кейсы) с отказом Guard на шаге 75. Вызвать step(100), затем два back и повтор | stop=error, completed=74, tick=74, ошибочный переход 75, 74 commit и один подтверждённый discard. По EF сверить поля, сети, активации, почту и историю. Первый back только снимает ERR, следующий даёт 73. Повтор того же шага воспроизводит ошибку без двойного эффекта. |
| C3 | `AX-15` | На AX-14 провести эквивалентную правку B по методике ниже, затем значимую C. Удерживать старые ответы при каждом переходе | На B сохранено состояние, новый Source для той же ошибки виден клиенту. На C старый прогон недоступен. Нельзя принять старый ответ даже при том же UUID и r другой сессии. |
| C3 | `AX-16` | На event из текста повторить граничные числа EW-05,06,08. Сопоставить превышение с внешним таймаутом EW-14 и потерей подтверждения discard по EF | У простого main с 99 998, 99 999, 100 000 итераций остатки 1, 0 и budget-exceeded до последнего тела. С дополнительным вызовом границы на одну меньше. Независимые бюджеты каждого экземпляра и шага. Известный discard сохраняет 74 при отказе на 75. При неизвестном результате lost, нет скрытого продолжения. |

### Эквивалентная правка в работающем событии

Зафиксировать A на 74, исполнить отказ, независимо записать точный Source по подстроке Guard в events. В прямом маршруте снять ERR через back. В опыте с SimulationWorker при отсутствии такой команды получить контроль ошибки A на отдельном идентичном прогоне, живой прогон A оставить на 74. Поставить перед выражением комментарий с 😀 и LF. Применить через Project, получить B. Сменились R, D, analysisId и координаты ровно на длину вставки в UTF-16. Проверить обновление действующей карты по вызванной операции, даже если её generated отличается. Удержать по очереди подтверждение поставщика, index и load. До завершения всех трёх готовность B не появляется. Доставить просроченный ответ A до и после B.

Сопоставить реальный load и журнал EventPort с независимым состоянием Simulation до и после. У B тот же schemeId, runId, tick=74, seed, история, очередь и поля. Нет нового prepare и constructor. По прежнему analysisId запросы устарели. По B повторить неудавшийся переход, получить тот же код, Guard и тик 75 только с новой D и диапазоном. Отдельно проверить reset и новый запуск на B, затем изменение числа C с новым schemeId и новым стартом. Контроль обязан отвергнуть сохранение старой карты и повторный constructor даже при совпадении прочих ответов.

### Граф и исполнение

Добавить в test/unit/architecture.test.mjs отдельный AA-03. Положительный обход всего графа с действующей единственной точкой загрузки, отрицательные на прямое и транзитивное добавление второго пути, перенос разрешения на весь файл и произвольный URL из DTO. Сохраняются CA, WA, EA и AA-01–02. Политику графа проверять вместе с реальным отказом подмены, перехватом источников загрузки и числа импортов AX-01–04. Совпадение текста с шаблоном не подтверждает безопасность выполнения.

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-analyzer.md#версии-и-проверки). `test-controls` — единственный AX-00. На подлинной принятой станции EW-01 сравнить вклад и сообщение, затем по одному подменить байт проверенного модуля, D, число constructor и подтверждение загрузки в копии наблюдений. Сравнение должно обнаружить все расхождения при сохранённом сообщении об успехе.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/analyzer/execution.test.mjs --name AX-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 выполнить локальные cases и полные regression, architecture с AA-03 и registry. На итоговой версии выполнить все четыре полные команды.

```sh
./dev/f-logic --timeout 900 test:select --file test/integration/analyzer/execution.test.mjs --name AX-00 --name AX-01 --name AX-02 --name AX-03 --name AX-04 --name AX-05
```

- `cases` — весь новый файл, 17 имён. AX-00, AX-01, AX-02, AX-03, AX-04, AX-05, AX-06, AX-07, AX-08, AX-09, AX-10, AX-11, AX-12, AX-13, AX-14, AX-15, AX-16.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/analyzer/execution.test.mjs
./dev/f-logic --timeout 1800 test:select --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только AX-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
