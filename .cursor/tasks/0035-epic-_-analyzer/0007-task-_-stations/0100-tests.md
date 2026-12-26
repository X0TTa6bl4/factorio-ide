---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/integration/analyzer/stations.test.mjs, test/fixtures/analyzer, test/fixtures/engine-events, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/engine-history, data/v1-control, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-stations.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Проверить рабочие маршруты станций R41 и R146

[Контракт и критерии](./0000-stations.md) · [Входы и регрессия](../0000-analyzer.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/analyzer/stations.test.mjs` (интеграция, Chromium). Все строки таблицы нужны в 0200.

До появления документов V2 в [0200](./0200-stations.md) составить в `test/fixtures/analyzer/` независимую таблицу соответствий исходных позиций и ролей по обоим tree, отдельные ожидаемые ряды и расчёт маршрута. Отметить настройки и вывод каждого ожидаемого тика. Для сверки использовать явные числа, уравнения по предыдущей границе и независимую очередь с доставкой на следующем тике. Результат Analyzer, код адаптированного события, Engine, файл адаптации и журнал реальной выдачи не являются источником ожиданий. Исходные примеры читать как данные. Проход по объявлениям проверять сопоставлением с ручным списком, не ограничиваться регулярным выражением.

### Полный состав

В столбцах указано число Constant, Arithmetic, Decider, Selector, Event по порядку. Разделы идут в порядке строк с непустым значением. Только RailNetwork глобальный.

| Исходная позиция и имя | R41 | R146 | Что различить |
|---|---|---|---|
| s1 LoadingStation | 1,4,4,0,1 | 1,7,4,0,1 | StationSim для iron-plate, запас 32 000, в R146 вместимость 16 000 |
| s5 LoadingStationIronOre | — | 1,7,4,0,1 | StationSim для iron-ore, запас 32 000, вместимость 8 000 |
| s2 UnloadingStation | 1,6,3,0,1 | 1,9,4,0,1 | StationSim для iron-ore, запас 12 000, в R146 вместимость 8 000 и склад 57 600 |
| s3 Depot | 1,0,16,1,0 | 0,1,44,0,11 | Выбор и выдача команды. В R146 RailReservations и пять пар DepotZero…Four и TrainZero…Four |
| s4 RailNetwork | 2,0,0,0,0 | 2,0,0,0,0 | По одной пустой обычной регистрации r.rail_bus и g.rail_bus |
| s6 Dispatcher | — | 1,0,46,0,0 | Настройка периода, таймер, захват, отбор, выдача и сброс |
| Итого | 5,10,23,1,2 | 6,24,102,0,14 | 41 и 146 устройств ровно |

Три дополнительных служебных блока TrainInterrupts, TrainCore и DepotStationLogic представить без создания устройств. Проверить фактические вызовы правил выбора, движения и пересылки. Не использовать init, before и after как автоматически вызываемые методы. У каждого обычного устройства сопоставить имя, тип, все порты, каналы, эквивалентную операцию и её аргументы. В событиях сверить публичные поля, входы, выходы, адреса и унаследованные привязки. У каждой ожидаемой связи сравнить полный набор участников getConnections и обе стороны по разрешённым Source. Отдельно проверить общие две шины, локальные одноимённые сети двух станций загрузки, пять независимых пар присутствия и команд депо.

### Расчёт R146

Стартовые стоянки TrainZero…Four у своих DepotZero…Four, по единице в counts, пустой груз и резерв. У каждого 300 тактов ожидания, 40 топлива и расход 3 за поездку. По умолчанию путь 4 такта при стоимости 4, проверять возможность резерва по приоритету, лимиту, пути и занятости. Раздельно учесть parked, reserved, approaching и задержку освобождения. Вывести фазы Dispatcher по settings с периодом 60, включая чтение источников, защёлку, команду и очистку. Сверить маски отдельных проводов. Последовательно вывести отправки station-command, reserve, reservation, departed, arrive, arrived, transfer и transferred с их реальными отправителями, адресатами, содержимым, sentTick и deliveryTick. Станция принимает transfer только для стоящего у неё поезда. Не переносить номера тиков из сокращённых маршрутов V1.

- Таблицу сравнения составить до прогона. Обязательны границы 0,1,2,3,6,10,11,13,14,59,60,61,120,180,240,299,300,301,359,360 и соседние границы каждого изменения команды, брони, стоянки и груза. Во всех шагах сверять вклад отправителя, суммарный канал шины, счётчики поездов, тип/количество груза и запасы. Ошибка должна указывать первое расхождение, тик, роль и адрес.
- Независимо вычислить конечную границу H как максимум 360 и границы, следующей за подтверждением полной разгрузки первой поездки за рудой. Получить конкретное конечное H до запуска адаптации. При невозможности вывести подтверждение в конечном расчёте зафиксировать расхождение и вход, сценарий не принимать. Реальный проход заканчивать строго на рассчитанном H, отсутствие подтверждения к H — провал. В каждом режиме разделять подготовку и шаги. На непрерывный маршрут лимит 180 с, на отдельное ожидание подтверждения 10 с. Таймаут не считать доказательством разрыва связи.
- При загрузке руды забирать не более 2000 за принятую заявку. Для пустого поезда, свободной партии 8000 и достаточного запаса ожидаются четыре переноса по 2000 и при разгрузке такие же четыре. Для каждой партии изолировать вклад именно её сообщений. При отсутствии других операций на старте это запас загрузки 32 000 → 30 000 → 28 000 → 26 000 → 24 000 и выгрузки 12 000 → 14 000 → 16 000 → 18 000 → 20 000. При одновременных поездках прибавлять отдельно выведенные изменения каждого поезда. Число 16 000 у станции пластин не подставлять в груз руды.
- На каждой границе сумма остатков руды обеих станций и груза пяти поездов плюс списанные со станции, но ещё не учтённые поездом количества минус зачисленные на склад, но ещё не снятые с поезда равна 44 000. Учитывать неподтверждённые количества по одному разу от изменения запаса до приёма transferred. Сам запрос transfer остаток не меняет. Отдельно сверить баланс пластин с 32 000. Контроль должен обнаружить изменение знака одной передачи и повторное зачисление тех же 2000.

### Сценарии

На исходном R41 в AR-02 и полном R146 в AR-05 отдельно выполнить [проверку бюджета](../../../docs/v2/testing/performance.md#tst-005). Для каждого экземпляра зафиксировать остаток от 100 000 отдельно на constructor и каждом main, наименьший остаток и соответствующий тик. Сопоставить с независимым подсчётом реально начатых вызовов, обработчиков и итераций. Проверить обнуление затрат на следующем шаге, отсутствие budget-exceeded и внешнего таймаута 1000 мс на запрос после готовности исполнителя. Если требуется наблюдаемая копия кода, записать исходную ревизию, сверить результаты с исходным прогоном без наблюдателей. Длительность запроса с инструментированием не подменяет длительность в обычном исполнении. Границы B−1, B и B+1 проверяются отдельно в [AX-16](../0006-task-_-execution/0100-tests.md#тест-кейсы).

| Критерий | Имя | Вход и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `AR-01` | Открыть R41 с явным режимом original. Сверить оба текста каждого раздела, результат анализа и Circuit до запуска | В точности столбец R41, каждый участник и порт из таблицы соответствий на месте. Два StationSim, ни одной отправки и вызова конструктора до старта. |
| C2 | `AR-02` | Запустить original до t17. На обеих станциях сначала обновлять локальные счётчики по читаемому t, затем писать C и T на своих красных проводах. Сверить также вклад в запас и команду ограничения L | t0…8 C=0,T=0. При чтении 8 поезд в пути, на границах 9…15 C=1,T=0. При чтении 15 прибыл, на 16 и 17 C=0,T=1. Запасы соответствуют двум разным товарам. Почта пуста. |
| C2 | `AR-03` | Повторить с явным режимом messages. На читаемом t=8 отправить из LoadingStation.StationSim в UnloadingStation.StationSim одно уведомление со значением 1. Получатель меняет отдельный счётчик только по принятому сообщению | Состав и C/T как AR-02. Уведомление доставлено при t=9, sentTick=8, deliveryTick=9, sequence=0. Счётчик равен 0 на границе 9 и 1 на 10…17. Удаление отправки не проходит проверку даже при целых C/T. |
| C1 | `AR-04` | Принять весь R146. Сопоставить граф, декларации и ожидаемые связи до старта. На t0 сверить роли станций, пяти пар и RailReservations | В точности столбец R146 с тремя служебными блоками без экземпляров. Адреса сетей не перепутаны между станциями, нет подмены Depot и удалённого s1. |
| C3 | `AR-05` | От t0 пройти до H с полным расписанием, снять сообщение, доставку, изменение публичного состояния и последующий вклад каждого звена | Все контрольные точки из расчёта, подтверждённая полная поездка, ровно соответствующая очередь и баланс на каждой границе. До получения сообщения у получателя прежний счётчик. |
| C3 | `AR-06` | Для двух режимов R41 и полного R146 вернуть Back границу перед первой сменой C либо перед приёмом transferred поездом. Повторить до конца. Добавить комментарий через apply, получить настоящий Snapshot и заново открыть его Content через Project | Тот же ряд без лишней передачи и изменения баланса. При комментарии тот же schemeId и свежие источники. После открытия другая сессия, комментарий на месте, граф и повторный прогон совпали по ролям и тиковой траектории. |
| C1, C3 | `AR-07` | В копиях по одному разорвать связь выдачи Dispatcher с депо, переставить две линии присутствия при том же составе, подавить transferred, повторить учёт груза, в R41 сменить тег режима. Подтвердить работоспособность транспорта на неповреждённом входе | Первая разница названа явно. Для обрыва, сохраняющего синтаксис и регистрацию сети, отдельно проверить изменение пути от шины до отсутствующей station-command и счётчика, не ограничиваться числом связей. Для потери ответа проверить висящий перенос, даже если сумма с поправкой верна. Разрыв не выдаётся за успешный проход. |

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-analyzer.md#версии-и-проверки). `test-controls` — единственный AR-00. На принятом Project и исходных данных V1 проверить обе таблицы. В копии ожиданий обнаружить не только убранное устройство, но и обмен ролями при равном составе, обрыв линии, пропуск ответа при сохранённом итоге и двойной учёт 2000. Независимый расчёт должен подтвердить исходник и отвергнуть каждый контрпример. Адаптированные документы не создавать в 0100.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/analyzer/stations.test.mjs --name AR-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

Проверить фактические ревизии 0100 и 0200 раздельно. Новые документы входят в files 0200 и корня. Матрица, начальные данные, контрпримеры и расчёт H входят в tests корня. Входы R41 запускать и сверять по отдельным тегам original и messages, не записывать признак режима в поля Content.

- `cases` — весь новый файл, 8 имён. AR-00, AR-01, AR-02, AR-03, AR-04, AR-05, AR-06, AR-07.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/analyzer/stations.test.mjs
./dev/f-logic --timeout 1800 test:select --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только AR-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
