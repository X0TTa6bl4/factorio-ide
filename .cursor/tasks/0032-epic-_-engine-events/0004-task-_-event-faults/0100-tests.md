---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/engine/event-faults.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs, src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs
parent: ./0000-event-faults.md
created: 2026-12-26
updated: 2026-12-27
---

# 0100. TESTS — Доказать атомарность при отмене, ошибке и потере исполнителя

[Контракт](./0000-event-faults.md) · [Исполнение и наблюдение](../0000-engine-events.md#стенд-и-наблюдения) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Тест-кейсы

Написать `test/integration/engine/event-faults.test.mjs` (интеграция в production Chromium). Каждое имя в таблице регистрировать отдельным статическим test. Все перечисленные варианты обязательны. Профиль данных по умолчанию base из реального Catalog. При повреждении менять одно условие в исходно успешной копии.

<a id="guard-scenario"></a>
### Подключение к общему стенду

В [стенде событий](../0003-task-_-event-turns/0100-tests.md#общий-стенд-событий) добавить `scenario="guard"` и параметр `fault` для `guardScenario({fault})`. Сохранить регистр ID `Sender`, `Receiver`, `Guard`. У Sender через getDeviceState доступны `fields.box.count` и `fields.randomPair=[r0,r1]` — два последовательных значения random в порядке вызовов. У остальных устройств проверять `fields.seen` и `fields.calls`. В принятой очереди проверять конкретное сообщение и его адрес, включая `data.n`.

Для управляемых задержек `await client.hold(op)` устанавливает одноразовый перехват ближайшего доменного Reply для evaluate, commit либо discard на приёмной стороне EventPort. Возвращает `{captured,release}`. Дождаться Promise captured после реального исполнения и до применения ответа. Вызвать release в finally. Не задерживать вместо него транспортный Ack или внешний ответ step. При потере дождаться собственного срока запроса, сохранить подтверждение отсутствия повтора. В EF-00 подтвердить достижимость перехвата на уже принятом маршруте. Варианты EF и HB используют один механизм.

### Границы 73–75

Подготовить общий модуль test/fixtures/engine-events/guard.mjs. Именованный guardScenario({fault:true}) возвращает готовый вход и **независимые константы** ожиданий ниже. Для успешного соседа guardScenario({fault:false}) изменить только условие отказа Guard, использовать отдельную согласованную публикацию. Остальные действия и данные неизменны. [0033](../../0033-epic-_-engine-history/0000-engine-history.md) использует оба входа повторно без переписывания исходного сценария.

1. Взять UUID, сигналы A, B, C и каналы [станции](../0001-task-_-event-program/0100-tests.md#станция-для-положительного-контроля). Для этого опыта оставить O/red и G/green. Пустой Constant регистрирует O. Arithmetic copy читает A из O, выполняет MUL 2 и пишет C в G. Дальше по порядку Sender, Receiver и последний Guard, ID совпадают с этими именами. В начальной границе выходов нет. Публичные поля box={count:0} у Sender, seen=0 у Receiver. У Guard поле calls=0. Подготовить привязку r.output→O/out и peer S.Receiver→Receiver у Sender, у остальных портов нет.
2. В каждом main Sender увеличивает вложенный count и сохраняет пару из двух random. Только на t=74 вызывает clear() на O. Затем на каждом t выполняет set(A,t+1) на O. После set на t=72 даёт pulse(B,100,3), на t=74 даёт pulse(B,9,1). На каждом t шлёт сообщение Receiver с type="n", data={n:t+1}, sequence=0. Receiver записывает в seen значение n от getNew либо 0. Guard увеличивает calls и только при fault=true на t=74 обращается к свойству значения null. Это операция над локальным значением, дающая script-error. Отметить в карте именно это выражение в исходном модуле, раздел s, events, documentRevision=7. Для проверки вычислить ожидаемые from и to в исходном тексте независимо от полученного Fault.
3. В EF-01–EF-07 на двух [маршрутах](../0003-task-_-event-turns/0100-tests.md#два-маршрута) снять каждый принятый переход и отдельно прочитать последнее состояние по завершении команды. Устройство copy на границе k≥1 читало A=k−1. На границе 0 очередь пуста. После каждого commit k≥1 в ней новая доставка от Sender к Receiver с n=k, sentTick=k−1 и deliveryTick=k. Владелец будущей активации импульса сохраняет остаток и тик снятия. Фактические seed, версии и обе дроби фиксировать на каждом тике внутри одного прогона без сравнения между разными запусками.

| Граница | O.A | O.B | G.C | count | seen | calls | n в очереди | Ещё видимых границ B после текущей при отсутствии clear |
|---|---|---|---|---|---|---|---|---|
| 73 | 73 | 100 | 144 | 73 | 72 | 73 | 73 | 2 |
| 74 | 74 | 100 | 146 | 74 | 73 | 74 | 74 | 1 |
| 75, только успешный сосед | 75 | 9 | 148 | 75 | 74 | 75 | 75 | 0 |

В тестах на частичную фиксацию наблюдать копии значений и очередь принятой границы у Simulation, включая ожидаемое снятие B при переходе к 76. Сравнить подтверждённые поля в EventWorker и повторное публичное чтение Simulation. Положительный контроль датчика — переход наблюдаемых 73→74 и 74→75 на успешном входе. При сбое 75 не появляется новая граница. В 0033 первый Back снимает ошибку на 74, второй возвращает 73. Повтор снова даёт ту же пару случайных значений и весь срез 74. Конструктор не повторяется.

### Матрица проверок

Для EF-03–EF-14 по умолчанию использовать успешный вход без сбоя, после одного успешного шага сохранить v1, runId, поля, вклады и почту. Опорная граница 1 — A=1, C=0, count=1, seen=0, calls=1, n=1. Следующая граница 2 — A=2, C=2, count=2, seen=1, calls=2, n=2. Вмешательство делается на реальном ответе, только в указанном месте и один раз. Для повреждений сохранять правильные транспортные метки, чтобы отличить доменную проверку от потери пакета. При подтверждённом отказе требовать один discard исходного Turn, ноль commit и прежнюю версию. Для lost требовать отсутствие автоматического вызова, отказ step с not-ready и процедуру EF-14. Контрольные чтения на потерянном исполнителе не использовать как доказательство рабочего состояния.

| Критерий | Имя | Действие | Ожидание к 0200 |
|---|---|---|---|
| C1 | `EF-01` | Со старта вызвать step(100) на входе fault=true | Result успешен, stop=error, completed=74, tick=74, последняя версия v74. fault содержит script-error, Guard, tick=75 и точный Source. 75 оценок и по 75 main каждого участника, 74 commit и один подтверждённый discard. Все поля, оба random, сроки, сети и почта совпадают с 74. getChanges(v74) пуст, тика 75 нет. |
| C1 | `EF-02` | Со старта на соседнем входе выполнить step(75), затем step() | stop=done, completed=75, все три строки таблицы, новый B=9 принадлежит Sender. На 76 B отсутствует, A=76, C=150, seen=75 и очередное n=76. Нет второго вклада или позднего B=100. |
| C2 | `EF-03` | В ответе evaluate для перехода 1→2 по одному заменить stepId, runId, commandId или tick, сохранив Header запроса и доступ к правильному Turn у владельца | Несовпадение корреляции обнаружено до публикации. Исходный открытый Turn отозван, completed=0, ошибка с кодом invalid-input, fault.tick=2. Правильный ответ на другом канале не применён. |
| C2 | `EF-04` | В последней записи changes по одному подставить чужое устройство copy, дубликат ранее указанного ID Sender, одно поле calls сразу в fields и unset, NaN вместо значения calls | Подмена ID даёт invalid-input, повтор duplicate-id, оба дефекта состояния invalid-state. Поля Sender и более ранние записи не публикуются. |
| C2 | `EF-05` | В подлинной записи Sender изменить сеть на G, канал на отсутствующий в Facts, значение на 2147483648 или в отдельном опыте добавить импульс duration=0 | Чужое направление даёт forbidden-operation, неизвестный канал unknown-id, неверные числа invalid-input. Ни G, ни O не меняются. |
| C2 | `EF-06` | По одному подменить отправителя на Receiver, адресата на Guard, sentTick или deliveryTick на соседний, sequence с 0 на 1, type на пустую строку | Подмена прав даёт forbidden-operation, дефект времени, sequence или типа даёт invalid-input. В очереди остаётся только n=1. Никакая поздняя доставка не заменяет её. |
| C2 | `EF-07` | В последнем событии ровно на t=1 включить 100000 итераций из EW-05, получить ответ и подтверждение discard | budget-exceeded, Guard, tick=2, точный Source цикла, completed=0, stop=error. Срез 1 читается, Worker на связи, нет lost, таймаута и автоповтора. |
| C2 | `EF-08` | Только через реальный SimulationWorker отправить step с {analysisId,count:2}. В первом варианте удержать выдачу evaluate до отправки commit, во втором удержать уже отправленный commit до его подтверждения. Доставить Cancel соответствующего шага и снять задержку | До отправки — stop=cancelled, completed=0, один discard, граница 1. После отправки — stop=cancelled, completed=1, граница 2, один commit, нет discard. Не начат третий тик. В обоих случаях до решения видна только 1. |
| C3 | `EF-09` | Продублировать транспортный запрос evaluate, затем commit с теми же Header, operationId и входом до Ack. В отдельном опыте повторить operationId с изменённым входом | Не более одного выполнения каждого main и одного перехода к 2. Дубль на ожидающем канале получает то же решение, подменённый вход invalid-input без изменения первого решения. |
| C3 | `EF-10` | Доставить успешный Reply на commit, задержать транспортный Ack. Повторить тот же Reply и затем Ack | Только одна публикация 2, один набор сообщений, один main на устройство, нет lost и отдельного discard. Подтверждение повторного ответа не меняет состояние. После решения следующий шаг публикует 3. |
| C3 | `EF-11` | У исполнителя дать commit завершиться и удержать его доменный Reply до истечения независимого срока. Отдельно удержать ответ discard при ошибке EF-07 | Оба исхода outcome-unknown и lost. До решения граница 2 не опубликована. После отправленного commit не послан discard. Нет второго вызова, отмены одной стороны и обычной ERR для потерянного discard. |
| C3 | `EF-12` | После готовности и подтверждённого входа в evaluate заблокировать тестовым барьером обработчик **внутри** исполнителя. Предел запроса 1000 мс, не останавливать работу наблюдателя. Кроме штатного отзыва повторить на двух новых сессиях с отказом и с зависанием подтверждения отзыва по EW-04 | Внешний watchdog фиксирует истечение лимита по часам доверенной стороны, результат timeout и lost. Доказать прекращение данного Worker, освобождение порта и отсутствие повторной оценки. В каждом случае завершить запрос в конечный срок, сохранить предыдущее решение, без второго commit. Снять удержание в finally, выполнить EF-14. Просрочка команды всего стенда не подходит. |
| C3 | `EF-13` | Отдельно аварийно завершить EventWorker после начала evaluate и SimulationWorker до отправки commit. Подтвердить закрытие соответствующего экземпляра | В обоих вариантах worker-lost и потеря прогона. Нет ложного успеха, повторного main или автоматического восстановления шага. Потерянный SimulationWorker не допускает продолжения старого runId. |
| C3 | `EF-14` | В каждом опыте EF-11–EF-13 сохранить позднюю копию успешного ответа первого шага. После потери попытаться выполнить step до reset. Затем закрыть ресурсы, reset, при утрате SimulationWorker заново получить роль и загрузить исходную Definition. Создать новый прогон и доставить копию ответа предыдущего, не открывая старый порт | До сброса not-ready у принимающего команду владельца, 0 новых шагов. После восстановления новый runId, поколение и порт. Сначала A=0 и почта пуста. Запоздалый ответ не принят. Собственный первый шаг даёт ровно границу 1. |

В EF-13–14 различать двух владельцев. Если потерян EventWorker, на живой роли сбросить прогон командой reset. Если потерян SimulationWorker после принятия анализа, сохранить Scope, потерянную epoch и последний принятый analysisId. До выдачи новой роли проверить отказ not-ready, для resetSimulation с null, чужим UUID или неверной epoch — stale без разблокировки. Только `manager.resetSimulation({scope,epoch,analysisId})` с сохранённой тройкой даёт успех. Повтор даёт stale. Затем заново получить роль и порты, выполнить load и принять анализ через acceptAnalysis перед созданием прогона.

В EF-03–EF-06 портить доменную копию ответа после успешной проверки Header **и настоящего Turn** в EventPort, только на пути к принимающему Engine. В [WE-07](../../0031-epic-_-workers/0005-task-_-event-port/0100-tests.md) искажение происходит раньше, в канале до проверки адаптером. Там несовпадающий ответ пропускается до прихода правильного. EF-08 выполнять только на [канале команд SimulationWorker](../../0031-epic-_-workers/0004-task-_-simulation/0000-simulation.md#операции-simulationworker). У прямого sim.step(count) нет входа Cancel. Запрещено имитировать сигнал изменением внутренних состояний Engine. После подтверждённого discard заново вызвать step с новым идентификатором и сверить на границе 2 оба значения random из отвергнутого предложения, вложенный count=2 и единственное n=2. EF-09–EF-14 выполнять на реальном транспорте. Для отказов подтверждать вход в фазу и завершение по наблюдениям разных сторон, удерживать только свою попытку. Если погиб SimulationWorker, до его замены сырой запрос в закрытый порт не служит проверкой not-ready. Проверять запрет выдачи команды у владельца сессии и на новой роли без загруженной схемы. После каждого случая закрыть остатки ресурсов. При успешных переходах сличать вклад Sender и поле Receiver с независимым номером сообщения.

## До реализации

Для `EF-00` провести успешные шаги 1 и 2 на принятой интеграции 0003. Протокол наблюдения должен различать при одинаковом успешном Reply фактический переход и прежнее значение A=1, потерянную доставку n=2 либо невыполненное изменение поля seen. Проверить срабатывание барьеров до рабочего отказа. Загрузку ещё отсутствующих реализаций отложить до соответствующего test.

Добавить `test/integration/engine/event-faults.test.mjs` в отсортированный EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`, не менять состав остальных путей. Старый список без него должен обнаружить расхождение. Проверить `test-controls` следующей командой, обязателен один завершённый EF-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/engine/event-faults.test.mjs --name EF-00
```

Запустить cases и regression ниже до правки продукта. В `media/0100/` сохранить исходы по ID и варианты, поведенческий RED отдельно от отсутствующего входа или сбоя стенда. До появления кода через те же утверждения сравнить вручную подготовленные правильный и повреждённый результаты каждого сценария. Ошибка импорта, ложный успех без эффекта или пустая выборка не засчитываются.

## Обязательные проверки для итогового GREEN

- `cases` — весь новый файл, 15 имён. EF-00, EF-01, EF-02, EF-03, EF-04, EF-05, EF-06, EF-07, EF-08, EF-09, EF-10, EF-11, EF-12, EF-13, EF-14.
- `regression` — целиком 19 файлов в следующей команде, все контроли и случаи по принятым планам 0028–0031 и предыдущих задач 0032, включая уточнённый DC-08.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/engine/event-faults.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs
```

- `architecture` — файл целиком с контролями CA-01–CA-04, WA-01–WA-03, EA-01–EA-02 и реальным деревом src.
- `registry` — ровно RUN-F4 с независимым перечнем и малым реальным запуском. Все вложенные части обязательны.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] EF-00 пройден, по всем ID есть исходная проверка или контрпример с точным несоответствием. Продуктовый код не затронут.
- [ ] Для каждого критерия заданы проверяемый эффект, запрет и команда. Состав итоговой регрессии включает все предыдущие границы.

## Контекст шага

- [0031/0005/0100. Независимая проверка канала](../../0031-epic-_-workers/0005-task-_-event-port/0100-tests.md#независимая-проверка-канала)
- [TST-002](../../../docs/v2/testing/strategy.md#tst-002)
