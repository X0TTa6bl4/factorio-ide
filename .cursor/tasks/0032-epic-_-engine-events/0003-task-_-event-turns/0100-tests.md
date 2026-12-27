---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/engine/event-turns.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs, src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs
parent: ./0000-event-turns.md
created: 2026-12-26
updated: 2026-12-27
---

# 0100. TESTS — Связать состояние, сигналы и почту с общим тиком

[Контракт](./0000-event-turns.md) · [Исполнение и наблюдение](../0000-engine-events.md#стенд-и-наблюдения) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Тест-кейсы

Написать `test/integration/engine/event-turns.test.mjs` (интеграция в production Chromium). Каждое имя в таблице регистрировать отдельным статическим test. Все перечисленные варианты обязательны. Профиль данных по умолчанию base из реального Catalog. При повреждении менять одно условие в исходно успешной копии.

### Общий стенд событий

В `test/fixtures/engine-events/scenarios.mjs` добавить тестовую функцию `runEventCase(t, {route, mode, profile, scenario}, exercise)`. Node запускает `runBrowser`, а `exercise` получает асинхронный клиент одного нового прогона. Для `route="direct"` команды выполняются внутри доверенного Worker через JS API. Для `route="worker"` они идут через настоящий SimulationWorker. `mode` выбирает atomic или cooperative, `profile` задаёт профиль Catalog. В обоих маршрутах Chromium работает в production. Подтверждать connect внутри Worker по [0031/0005](../../0031-epic-_-workers/0005-task-_-event-port/0000-event-port.md). Каналы, Scope для открытия порта и полное состояние остаются в процессах владельцев.

Для `scenario="station"` использовать станцию EV-07. Объявить у `receiver` поле `readings=[{all,new,last},{all,new,last}]`, в которое его main записывает две отдельные тройки `{all,new,last}` из реальных вызовов в том же тике. Обе тройки проверять отдельно. Сохранить ID `sender` и `receiver`.

Клиент передаёт исходные Result через `step(count)`, `read(networkId,channel)`, `getDeviceState(id)`, `getContributions(networkId,channel)`, `getChanges(base)`. Тестовый `observe()` пассивно снимает у владельца `{tick,version,runId,queue,error,lost}`. Здесь queue — принятые Message[], error — текущий Fault или null, lost — логическое значение. Фиксировать реальную границу, включая сохранение прежнего состояния при отказе. `await client.traffic()` возвращает массив `{op,args}` в порядке вызовов EventPort. В args сохранять позиции аргументов из [контракта](../../0031-epic-_-workers/0005-task-_-event-port/0000-event-port.md). У evaluate сверять `args[1].networks` и `args[1].inbox`, у restore — `args[3]`. Не переносить из Worker полное состояние `args[2]` вызова restore. Оставлять null на месте исключённых из наблюдения аргументов. Привязку к запросу проверять внутри стенда. Снимать только проверяемые данные. Ожидания, счётчики и результаты вычислений не подставлять вместо наблюдений. Исключить новые команды протокола и публичные средства отладки. Ресурсы освобождает стенд в finally.

### Два маршрута

На одной подготовленной [станции](../0001-task-_-event-program/0100-tests.md#станция-для-положительного-контроля) выполнять сценарии через прямой JS API в доверенном Worker и через настоящий SimulationWorker. На обоих маршрутах подключать реальный изолированный EventWorker. Для прямого входа получить Facts, вызвать Engine.createCircuit, затем await circuit.createSimulation({executor}). Для второго использовать load с прямого порта роли Analysis. После успеха сверить актуальность R, analysisId и schemeId с публикацией, вызвать `client.acceptAnalysis(receipt)` у клиента Simulation той же сессии и epoch, проверить успех. Только затем передать {analysisId} в createSimulation, вызывать step с тем же analysisId и нужным count. Сверить команды read, getDeviceState, getContributions, getChanges. Проверять каждый тик, реальные сообщения EventPort и итог потребителя. Транспортный журнал без чисел и полей у получателя недостаточен. Для независимых прогонов не сравнивать значения разных seed.

Варианты без уточнения остальных устройств используют R, O, G, регистрацию и каналы станции. Для заменённого метода подготовить соответствующие ему привязки, publicFields, peers и исполняемый модуль до запуска. Обычный пустой Constant на O регистрирует сеть и не даёт вклада. Номер t у операции означает **читаемый** тик. Корректный одиночный step даёт completed=1, stop=done, одну версию и одну публикацию, номера границ в утверждениях обозначают уже опубликованное состояние. Проверять исходные поля состояния через getDeviceState и значения по указанной сети через read и getContributions.

### Сценарии EV-01–EV-14

| Критерий | Имя | Вход и действие | Ожидание к 0200 |
|---|---|---|---|
| C1 | `EV-01` | Открыть станцию, до запуска повредить клиентскую копию после успешной сборки как в EP-10. Выполнить 2 отдельных шага | t0 R.A=10, G.C=3, O.A=0, n=0, seen=0. На границах 1 и 2 соответственно (O.A,n,seen)=(11,1,0),(11,2,11). Единственный вклад A на O от sender. Один вызов конструктора и два main каждого экземпляра, без init, before, after и nextTick. |
| C1 | `EV-02` | Обычный Parent из s1 и Child из s2 используют одинаковое локальное r.storage. Обычные источники в разделах дают 2 и 5. У Parent main читает A и записывает в собственное n. У Child тот же main по наследованию. Повторить с abstract Parent, затем у Child с явным super.main() и прибавкой 1. В обоих вариантах Child инициализирует собственное n после super() | После первого шага исходно n=2 и 5, при abstract один экземпляр Child с n=5, с переопределением n=6. Каждое конкретное устройство вызвано планировщиком один раз, тело родителя у Child выполнено один раз. Сеть родительского раздела не подставлена. |
| C1 | `EV-03` | На станции sender увеличивает публичный n, receiver на каждом t также сохраняет S.Sender.n. Выполнить 3 шага в исходном и обратном порядке двух событий, согласуя записи программы | Пары полей после шагов (1,0), (2,1), (3,2) в обоих случаях. В журнале порядок main равен Definition. Вариант с попыткой изменить чужое поле даёт forbidden-operation и подтверждённый discard. |
| C2 | `EV-04` | Только на t=0 sender вызывает set(A,50) и pulse(A,100,3) на O, затем 4 шага без новых записей | На O после шагов 1…5 значения 150,150,150,50,50. Один объединённый вклад sender. Receiver видит 0,150,150,150,50. Переход 3→4 меняет вклад без новой записи события. |
| C2 | `EV-05` | На O в t=0 вызвать set(A,100), set(A,200), pulse(A,7,2), set(B), pulse(C,4). На t=1 вызвать set(A,0) | Чтения A,B,C дают (207,1,4), затем (7,1,0), затем (0,1,0). Переприсваивание не складывает удержания, ноль не снимает импульс. На t=1 у C ещё 4 в завершённом срезе до шага. |
| C2 | `EV-06` | Добавить sender выход G. Обычный anchor выдаёт O.A=3. На t=0 sender задаёт O.A=5, импульс O.B=9 на 4 тика и G.A=8. На t=1 вызывает clear() только на O | После первого перехода O.A=8 с частями [(anchor,3),(sender,5)], O.B=9, G.A=8. После второго O.A=3 с единственной частью anchor, O.B=0 без частей, G.A=8 и G.C=3. Отдельная попытка clear(A) даёт invalid-input до фиксации. |
| C3 | `EV-07` | В исходной станции после сборки попытаться подменить peer в клиентской копии как в EP-10. В каждом main receiver дважды вызывает getAll, getNew и getLast. Выполнить 7 шагов. Проверить результат наблюдения для каждого читаемого t | При t=0…4 — [],null,null. При t=5 оба раза [M],M,M. При t=6 — [],null,M. M имеет from={deviceId:"sender"}, to={deviceId:"receiver"}, sentTick=4, deliveryTick=5, sequence=0, type=sample, data={value:10}. Поля наблюдения доступны на границах 6 и 7. |
| C3 | `EV-08` | Два отправителя z и a объявлены в таком порядке. На t=0 z отправляет сообщение z0, a отправляет a0 и a1, все одному receiver. На t=1 a отправляет a2 | У receiver при t=1 getAll выдаёт по ID и sequence [(a,0,a0),(a,1,a1),(z,0,z0)], getNew и getLast дают z0. При t=2 только a2 с sequence=0. Для всех отправлений без data получено null. |
| C3 | `EV-09` | На t=0 отправить {type:"q",data:{box:[2]}}, сразу изменить исходное число на 9. На t=1 receiver отвечает message.from типом reply с принятым числом, без статического peer обратно | Получатель видит 2. В ответе from=receiver, to=sender, sentTick=1, deliveryTick=2, sequence=0. У sender при t=1 ещё null, при t=2 reply с 2. Попытка отправки на произвольный адрес, отсутствующий в peers и почте, даёт forbidden-operation. |
| C3 | `EV-10` | У станции sender на t=0 пишет O.A=11, на t=1 ничего не меняет, на t=2 clear(), далее без сетевых записей. Снять inputs первых пяти evaluate. Добавить незакреплённую обычную сеть H с D=7 | На t=0 R=[A:10], G=[C:3], O=[]. Далее переданы только O=[A:11], затем нет таблиц, затем O=[], затем нет таблиц. Receiver читает 0,11,11,0,0. Ни H, ни прежних R,G при повторе нет. Каждый base совпадает с версией последнего подтверждения, у первого 0. |
| C2 | `EV-11` | Подготовить чтение get и read на R и G. В первом main прочитать также отсутствующий B. Затем отдельная программа пытается изменить результат read | Списки содержат только A=10 и C=3, B=0 в обоих get, нулей в списках нет. Проверить неизменяемость списка и его вложенных значений на выходе API. После попытки и последующего независимого чтения у обычных источников по-прежнему 10 и 3. |
| C2 | `EV-12` | Проверить set и pulse с каждой границей i32 по отдельности на пустой O. Для pulse взять длительность 1. Отдельно применить set и pulse с каждым выходом за границу на единицу, 0.5, строкой. Для pulse передать duration=0, −1, 1.5, затем Number.MAX_SAFE_INTEGER и следующее число | Обе границы set и pulse приняты точно. На пустой O импульс +1 длительности 1 виден только на первой границе, длительности MAX_SAFE_INTEGER сохраняется на второй. Недопустимые значения дают invalid-input без вклада после подтверждённого discard. |
| C1 | `EV-13` | Поставить Constant A=1 на R. Decider читает R, при A<60 копирует A в R, иначе пустая ветвь. Clock читает R и только при t=1 даёт pulse(A,10) на один тик, сохраняет пары [t,A]. Выполнить 4 шага | От t0 до t4 читать 1,2,13,14,15. В полях ровно четыре пары [0,1],[1,2],[2,13],[3,14]. Нет автоматических фаз и дополнительных вызовов при нескольких причинах. |
| C4 | `EV-14` | Два экземпляра, каждый вызывает два random в constructor и в первом main. На следующем тике проверить randomInt(min,max) на равных концах i32, полном диапазоне и неправильных парах | См. контроль случайности ниже. |

### Контроль случайности EV-14

На реальном маршруте сверить seed из prepare с фактическими входами общего генератора. Для каждого deviceId на t=0 ожидаются по порядку constructor с index=0,1 и step с index=0,1. Каждая дробь в [0,1). На t=1 индекс снова 0, randomInt(−2147483648,−2147483648) и randomInt(2147483647,2147483647) возвращают точно указанные числа. На полном диапазоне результат целый i32. В отдельных вариантах min>max, min ниже границы на единицу, max выше на единицу и дробь дают invalid-input. На границе порта отдельно повторить с одинаковым фиксированным seed от доверенного клиента, теми же ID, но переставленными независимыми устройствами. Сверить все четыре значения на устройство по фазам и индексам. Не требовать различия случайных чисел. Восстановление реального seed из checkpoint проверяет 0033.

### Перенос из V1

Из [карты переноса](../../../docs/v2/stage-6-review.md) взять свойства `2dea0f6:test/unit/runtime/event-main-tick.test.mjs`. Оба результата Clock проверяет EV-13 на прямом входе и в Worker. Единственный вызов при постоянном входе и почте — EV-01, EV-07. Отказ main — EF-01 в [0004](../0004-task-_-event-faults/0100-tests.md#guard-scenario). В V2 нет nextTick, неявного init, дополнительных фаз или старых расписаний. Прежние реализации и фиктивный Worker V1 не подключать.

### Политика графа EA-02

До реализации в test/unit/architecture.test.mjs добавить test("EA-02", …). Сохранить проверки WA-02, WA-03 и EA-01. На отдельном дереве разрешить simulation-worker.js → event-port.js внутри src/application и проверить новую связь в фактическом графе. По одному проверить отказ для обратного цикла, прямого импорта event-worker.js из simulation-worker.js и обращения обычного файла страницы к event-port.js. Настоящий EventWorker загружается только изолированной средой. До изменения политики запустить architecture и записать RED, после изменения потребовать PASS полного штатного графа и обнаружение каждого противопримера.

## До реализации

Для `EV-00` пройти E02 из 0029 в обоих маршрутах, сверить исход 10,20,5 первого шага и отдельно выполнить EW-01 через разрешённый клиент без запуска новой интеграции. В отрицательном контроле наблюдатель должен отвергнуть успешный step с нулевым A(O) вместо 11 и пустую доставку на t=5. Загрузку ещё отсутствующих реализаций отложить до соответствующего test.

Добавить `test/integration/engine/event-turns.test.mjs` в отсортированный EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`, не менять состав остальных путей. Старый список без него должен обнаружить расхождение. Проверить `test-controls` следующей командой, обязателен один завершённый EV-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/engine/event-turns.test.mjs --name EV-00
```

Запустить cases и regression ниже до правки продукта. В `media/0100/` сохранить исходы по ID и варианты, поведенческий RED отдельно от отсутствующего входа или сбоя стенда. До появления кода через те же утверждения сравнить вручную подготовленные правильный и повреждённый результаты каждого сценария. Ошибка импорта, ложный успех без эффекта или пустая выборка не засчитываются.

## Обязательные проверки для итогового GREEN

- `cases` — весь новый файл, 15 имён. EV-00, EV-01, EV-02, EV-03, EV-04, EV-05, EV-06, EV-07, EV-08, EV-09, EV-10, EV-11, EV-12, EV-13, EV-14.
- `regression` — целиком 18 файлов в следующей команде, все контроли и случаи по принятым планам 0028–0031 и предыдущих задач 0032, включая уточнённый DC-08.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/engine/event-turns.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/engine/event-runtime.test.mjs
```

- `architecture` — файл целиком с контролями CA-01–CA-04, WA-01–WA-03, EA-01–EA-02 и реальным деревом src.
- `registry` — ровно RUN-F4 с независимым перечнем и малым реальным запуском. Все вложенные части обязательны.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] EV-00 пройден, по всем ID есть исходная проверка или контрпример с точным несоответствием. Продуктовый код не затронут.
- [ ] Для каждого критерия заданы проверяемый эффект, запрет и команда. Состав итоговой регрессии включает все предыдущие границы.

## Контекст шага

- [0032/0004/0100. Границы 73–75](../0004-task-_-event-faults/0100-tests.md#границы-7375)
- [0031. Браузерный стенд](../../0031-epic-_-workers/0000-workers.md#браузерный-стенд)
- [TST-002](../../../docs/v2/testing/strategy.md#tst-002)
- [0032/0004/0100. Подключение к общему стенду](../0004-task-_-event-faults/0100-tests.md#guard-scenario)
- [0029. Контрольная схема](../../0029-epic-_-engine-circuit/0000-engine-circuit.md#контрольная-схема)
