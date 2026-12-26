---
type: subtask
status: in-progress
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, src/engine, src/catalog
parent: ./0000-event-port.md
created: 2026-12-26
updated: 2026-12-27
---

# 0100. TESTS — Ограничить доступ к EventWorker

[Контракт и критерии](./0000-event-port.md) · [Правила проверки](../../../docs/v2/testing/strategy.md#tst-002) · [Версии](../0000-workers.md#версии-и-регрессия)

## Тест-кейсы

Написать `test/integration/workers/event-port.test.mjs` (интеграция, [браузерный стенд](../0000-workers.md#браузерный-стенд), оба режима). ID — полное имя статического `test("ID", …)`. Варианты строки выполнить на свежей базе, отдельно записать исход каждого. Менять по одному фактору.

Инертный разбор пакетов на обоих концах. В тестовом SimulationWorker назначить новые UUID U прогона, M команды, T шага. `turn={runId:U,commandId:M,stepId:T,tick:0}`, `inputs={base:0,networks:[],inbox:[]}`. Пустая нагрузка стенда `program={version:1,modules:[],entries:[]}`, `seed="7"` согласно [типу seed](../../../docs/v2/stage-5-engine.md#публичный-api) — исключительно проба передачи. Ответы prepare и evaluate соответственно [] и точная копия Turn с changes=[]. Другие ответы — null. Код из Program не исполнять. Отдельный инертный обработчик из `test/fixtures/workers/` получает фактическую нагрузку только через проверяющий посредник. Набор WE не использует загрузчик подготовленных программ 0032. Наблюдать доверенный вход, фактические сообщения инертного Worker и журнал принятых ответов клиента. На исправном запросе по одному вызову и решению. У отказа до передачи — ноль вызовов, подтвердить соседним разрешённым обменом. Все случаи нужны в 0200.

| Критерий | Имя | Исходное состояние | Действие | Независимое ожидание |
|---|---|---|---|---|
| C1 | `WE-01` | Свежие два origin, разрешённый frame | Сверить реальные URL страницы, frame и его DedicatedWorker с ответами двух серверов, CSP и COEP. После connect запросить тем же HTTP-клиентом стенда один разрешённый модуль на втором origin, а также файлы Catalog и страницы приложения по обоим префиксам. Провести prepare | Frame и единственный гостевой Worker принадлежат второму origin. В журнале второго сервера разрешённый модуль отдан с 200, запросы чужих файлов получили 403 или 404 без содержимого, нет редиректа на приложение. Подключение подтверждено до prepare. Нет запуска скрипта события. На разрешённой стороне наблюдается старт одного запроса. |
| C2 | `WE-02` | Действующий порт | Вызвать prepare, evaluate, commit(turn,1), close(U), ожидая каждый ответ | Проверить точные аргументы по таблице и последовательные seq=1…4, разные q и operationId. Только evaluate выдаёт согласованный Turn. Подтверждение commit получено до транспортного Ack. После close канал отозван. |
| C2 | `WE-03` | Новый порт, prepare и evaluate как выше | Передать discard(turn), затем restore(U,1,[],[]) и close(U). На отдельном новом порту начать с restore без init, затем с init={program,seed}. По новой команде повторить init | Получатель видит исходный Turn, затем version=1 и пустые states/inbox. Ровно по одному вызову и одному ответу null, ни одного commit. На отдельном порту соответственно invalid-input, null с доставкой program и seed без prepare, invalid-input. До адресата дошла только одна допустимая команда. Состояние игры не заявлять. |
| C1 | `WE-04` | Новый канал на вариант | Сменить origin, затем source при том же origin, использовать старое подтверждение, убрать канал либо передать недоказанную изоляцию. Попробовать команду со страницы | Чужой connect отсекается до привязки, подлинный проходит на чистом входе. При попытке запуска без подтверждённого канала event-isolation-unavailable, никаких операций гостя. Страница не получает исполняющий порт. E02 без событий по-прежнему даёт C=5 на t1. |
| C1 | `WE-05` | Исправный executionProfile | Для каждого поля убрать его, подать 0, −1, дробь, строку, MAX_SAFE_INTEGER+1, затем проверить 1 и MAX_SAFE_INTEGER на входе фабрики | Ошибки дают invalid-input до отправки. Обе допустимые границы проходят проверку профиля без запуска таймера на столь долгий срок. Успех на рабочем профиле подтверждает WE-02. |
| C1 | `WE-06` | На принятом порту исходная форма evaluate после prepare | Сырыми пакетами подменять op на step, open или fetch. Добавить по одному token, project, drive, executionProfile и порт. Попробовать вложенный SharedArrayBuffer в режиме atomic | Все запрещённые операции и нагрузки отвергнуты до доставки. Ноль обработок у гостя. При невозможности сериализации дополнительно проверить отказ отправителя, не засчитывать его за контроль посредника. |
| C2 | `WE-07` | После prepare и корректного evaluate | Менять по одному U, commandId, stepId или tick в commit. На свежей базе до решения первого evaluate доставить через настоящий порт копию Reply с правильным Header и изменённым Turn, затем подлинный ответ. Подать чужой epoch либо новую S со старым U | Чужой ход не подтверждает текущий, неправильный commit не передан. До подлинного ответа нет применения, Ack и завершения ожидания. Чужие Header отбрасываются. Верный ответ в срок завершается один раз. |
| C3 | `WE-08` | Принятый commit с доменным ответом. Второй вариант с принятым restore | Потерять только транспортный Ack, повторить Reply и его подтверждение. Сравнить с отдельными попытками потери самого ответа на commit, discard и restore, в том числе на последнем участке от доверенного посредника до SimulationWorker | При потере только Ack одна операция, один применённый успех, lost отсутствует. При пропавшем решении каждой фазы outcome-unknown, один сигнал lost, команда не повторяется. |
| C3 | `WE-09` | Worker подтвердил готовность, журнал показывает вход evaluate | Задержать ответ за 1000 мс. Отдельно оборвать Worker во время evaluate с наблюдаемой ошибкой. Затем доставить старый успех | Внешний наблюдатель завершает запрос с timeout или worker-lost соответственно. Гость завершён, старый ответ не применяется, отказ не превращается в отмену. В каждом случае lost, повторный вызов закрытого порта не уходит. |
| C3 | `WE-10` | Отдельно после потери, после close и при смене S на S2 | Проверить отсутствие действующих портов и гостя, затем после явного сброса подключить новую epoch и новый runId. Подать задержанный старый пакет | Подтверждено завершение прежнего Worker. Ноль старых таймеров, прав и обработок. Один новый prepare, только его ответ применён. На странице и в обычном SimulationWorker нет запуска пользовательского кода. |

## Независимая проверка канала

В WE-06 запрещённый запрос формировать и на входе, и непосредственно на порту до проверяющего посредника. Попытку доставки SAB в окружение без общей памяти дополнить локальной проверкой закрытой формы на доверенном конце. Положительный контроль — один действительный вызов после отказа на свежей базе. При подставленном успехе без передачи отсутствие входа в журнале гостя обязано провалить проверку. В WE-08–09 отдельно фиксировать готовность, постановку и срабатывание внешнего таймера, завершение запроса, уничтожение гостя. Общий таймаут теста оставляет случай открытым.

C1. В `test/unit/architecture.test.mjs` добавить `test("WA-03", …)` по [схеме WA-02](../0004-task-_-simulation/0100-tests.md#контроль-маршрута). Для event-port.js → workers/index.js получить PASS. По одному подставить workers/protocol.js, импорт из event-port.js в Engine, обратную ссылку Workers → Application и цикл внутри Workers. Требовать FAIL с причиной. На рабочем дереве проверить полный граф без неучтённых файлов.

## До реализации

Внести `test/integration/workers/event-port.test.mjs` в EXPECTED_INTEGRATION_TESTS, откуда он входит в EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`. Контроль удаления одного пути из копии должен выявить расхождение с обходом. Не вычислять ожидание из реестра. Файлы стенда в состав обычных тестов не входят.

`test-controls` — один тест `WE-00`. На втором origin без будущего EventPort проверить реальный одноразовый перенос порта, оборот контрольного пакета и остановку инертного Worker. Запрос с чужого origin и подмена ответа без доставки обязаны не пройти проверку стенда. Загружать будущие входы только внутри соответствующих кейсов.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/workers/event-port.test.mjs --name WE-00
```

Запустить также cases, regression, architecture и registry из итогового перечня. Зафиксировать исходную регрессию и RED по каждому новому требованию. Если вход отсутствует, предъявить проверяемое утверждение и контрпример на тех же данных. На рабочем пути повторить контроль с потерей эффекта при сохранённой метке успеха. Ошибка загрузки, несостоявшийся барьер или пустая выборка не доказывают RED. Материалы записать в `media/0100/`.

## Обязательные проверки для итогового GREEN

WA-03 выполняется в architecture. В regression реальный контрольный прогон без событий из WS-01–11 должен остаться независимым от EventWorker.

- `cases` — весь файл, WE-00, WE-01, WE-02, WE-03, WE-04, WE-05, WE-06, WE-07, WE-08, WE-09, WE-10. Всего 11 тестов.
- `regression` — все одиннадцать файлов Catalog и Engine из 0028–0030 и предыдущие тесты Workers целиком, включая контроли. Сверять каждое имя по принятым планам.
- `architecture` — весь файл, включая CA-01–04, контроль отсутствующего графа и проверки текущих границ.
- `registry` — ровно RUN-F4 с независимым перечнем и реальным малым прогоном.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/workers/event-port.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] Контроль WE-00 пройден, наблюдатели различают штатное действие и контрпример.
- [ ] Для каждого критерия есть вход, независимые ожидания, исходная проверка и точная выборка. Рабочий код не изменён.
