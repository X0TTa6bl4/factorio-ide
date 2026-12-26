---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/engine/event-runtime.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs, src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs
parent: ./0000-event-runtime.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Запустить подготовленный модуль в изолированном EventWorker

[Контракт](./0000-event-runtime.md) · [Исполнение и наблюдение](../0000-engine-events.md#стенд-и-наблюдения) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Тест-кейсы

Написать `test/integration/engine/event-runtime.test.mjs` (интеграция в production Chromium). Каждое имя в таблице регистрировать отдельным статическим test. Все перечисленные варианты обязательны. Профиль данных по умолчанию base из реального Catalog. При повреждении менять одно условие в исходно успешной копии.

### Вход и наблюдение

В test/fixtures/engine-events подготовить изолированную точку запуска и статические модули для вариантов. Использовать [станцию](../0001-task-_-event-program/0100-tests.md#станция-для-положительного-контроля), profile исполнения из [эпика](../0000-engine-events.md#порядок-шага). Готовить измеряемые программы один раз вне запроса. Подготовленный код проходит через настоящую реализацию контекста и защиты. Списания выполняет владелец бюджета. Тест не возвращает готовый EventState и не имитирует подсчёт на стороне исполнителя.

Вызовы сгенерировать в доверенном клиенте на стороне SimulationWorker. На новый канал один runId и seed="station-1" как вход prepare, без настройки seed пользователем. Первый Turn с tick=0, base=0, inbox=[], R=[A:10], O=[], G=[C:3]. Следующий вызов на t=1 только после commit с версией 1. Передать base=1, обновление O=[A:11]. После каждого варианта close, проверить отсутствие работающего исполнителя у закрытой сессии. Перехватывать только на доверенной стороне. Ожидать те же метки и Result. Тестовые нарушения прав выполняют отдельные подготовленные модули в изолированном окружении через проверяемый runtime. Это проверки отказов API, допуск синтаксиса остаётся 0035.

| Критерий | Имя | Подготовка и действие | Ожидание к 0200 |
|---|---|---|---|
| C1 | `EW-01` | Вызвать prepare, inspect ответ, затем evaluate на t=0 | По одному constructor sender и receiver, до evaluate ни одного main. В полях n=0 и seen=0, оба unset=[]. Ответ первого шага содержит тот же Turn, n=1, ровно одну запись set на O для A=11, почта пуста. Порядок вызова sender, receiver. |
| C1 | `EW-02` | После первого evaluate выполнить commit(Turn,1), затем evaluate на t=1 | Успех commit с null. Новые поля n=2 и seen=11. В sender сохранить результат чтения закреплённых входов в собственных полях. Непереданные R и G по-прежнему читаются как 10 и 3. При смене base на 0 вместо 1 получить base-mismatch до выполнения main. |
| C1 | `EW-03` | В отдельном модуле вложенный счётчик стартует с 0, поле old=4. На t=0 увеличить счётчик и присвоить old значение undefined, на t=1 прибавить единицу. После первой оценки сделать discard, повторить с новым stepId и исходным base=0, затем commit и следующий шаг | Два предложения t=0 дают count=1 и unset=[old] без old в fields. Только после commit следующий шаг даёт 2. Constructor один, main три раза. Сохранение old одновременно в fields и unset отклоняется в EF-04. |
| C1 | `EW-04` | Два канала последовательно. На первом подготовить, выполнить один переход и close. Послать старый запрос. На новом runId заново подготовить станцию | После close обращение старого канала не достигает исполнителя. Новая сессия имеет пустую почту, n=0, seen=0, один новый constructor на экземпляр, ни одного main до evaluate. |
| C2 | `EW-05` | Пустой main с 99998, 99999, 100000 начатыми итерациями без иных вызовов, по отдельности | Вход стоит 1. Для первых двух успех с остатками 1,0. Для последнего budget-exceeded до тела итерации 100000. Сверить фактическое число входов в тело и остаток у владельца. |
| C2 | `EW-06` | main вызывает метод с единственным циклом на 99997, 99998 или 99999 итераций | Два входа в методы, затраты до превышения 99999 и 100000, третий случай останавливается до итерации 99999. Дополнительный вызов не получает новый бюджет. |
| C2 | `EW-07` | main обрабатывает map по 49999 простым значениям из подготовленного массива. Обработчик возвращает x+1. Затем 0, 1 либо 2 пустых метода | Один вход плюс 49999 элементов и 49999 обращений к обработчику. Для 0 и 1 методов остатки 1 и 0, проверены длина и последний результат 49999 для исходных 0…49998. При 2 отказ до второго метода. Не считать обработчик дважды. |
| C2 | `EW-08` | Повторить три длины EW-05 в constructor. Затем два экземпляра с 99999 итерациями в каждом constructor и в каждом main на двух шагах | Отдельные остатки 1 и 0 либо отказ prepare с budget-exceeded без публикации. При совместном успехе 2 constructor и 4 main, каждому хватает ровно своего лимита. Проверить также отсутствие запуска main после отказа и возможность новой подготовки на чистом канале. |
| C2 | `EW-09` | После допустимого состояния с вложенными числами, null, boolean, строкой и массивом по одному сохранить цикл, изменяемый объект в двух полях, undefined в массиве, функцию, NaN, Infinity, живую ссылку на сеть | Правильная структура копируется целиком. Каждое нарушение даёт invalid-state до commit, без потери неподменённого состояния после discard. Проверить отказ ещё до structured clone несериализуемого значения. |
| C2 | `EW-10` | Прочитать собственный динамический ключ n. По одному попытаться прочитать унаследованное свойство, закрытое поле peer, необъявленную сеть, записать на R/in, обратиться к почте или сети из constructor | Свой n доступен. Остальные forbidden-operation в соответствующей фазе без выдачи данных, прав записи или запуска main после сорванного prepare. Динамический ключ не раскрывает прототип, конструктор реализации, контроллер или счётчик бюджета. |
| C3 | `EW-11` | После выдачи образца подменить code, original, peer или одновременно r.storage→O, r.output→R и согласованные порты в копии на передаче. Взять структурно допустимое исходное описание с обоими красными входами | Каждая подмена изначально согласованной записи отклонена как forbidden-operation до constructor. Положительный контроль исходной станции EW-01. Попытка передать trusted в DTO отсекается ещё в EP-03. |
| C3 | `EW-12` | В обоих режимах проверить действующие origin страницы, посредника, скрипта Worker, инициатора connect и единственного порта, заголовки ответов и журнал реальных обращений. Проверить ограничения по схеме ниже | Станция исполняется только в DedicatedWorker второго origin, к фазе evaluate один разрешённый рабочий канал. Не разрешены внешняя загрузка, выход в сеть, доступ к данным приложения и управляющей памяти. |
| C3 | `EW-13` | Отдельно снять подтверждение безопасной среды, отключить поставщика, предъявить совпадающий Program без доверенного источника, подменить origin отправителя или порт | В первых трёх случаях event-isolation-unavailable. Чужой connect или запрос отсекается ещё посредником. Везде 0 constructor и main, обычный E02 на том же профиле работает. Без Worker действует unsupported-browser 0031. |
| C3 | `EW-14` | Сохранить диапазоны WE-05. Для реального исполнения установить при подключении constructorBudget=2, stepBudget=3, timeoutMs=1000. Отдельный подготовленный модуль выполняет по одной итерации в constructor и две в main. Затем по очереди добавить одну итерацию только в constructor или только в main | На границе успешны prepare и первый evaluate. При превышении в constructor ошибка budget-exceeded до старта, при превышении в main тот же код после успешного prepare. После отказа evaluate выполнить discard. Встроенное постоянное значение 100000 вместо переданных лимитов не проходит. |

### Проверка подготовленной программы EW-01

В том же EW-01 повторить разрешённую подготовку отдельным фиксированным модулем. Локальные a,b получить деструктуризацией [3,1]. Вызвать собственный метод, суммирующий [a,b,2] циклом. При сумме 6 вызвать статический метод, который в подходящей ветке switch берёт строку " Ab " и через trim и toLowerCase получает "ab". В локальном массиве отфильтровать числа больше 1, map синхронно умножает их на 2, sort численно упорядочивает. Вложить результат в собственное поле, пропустить через Object.entries и Object.fromEntries. Сверить на выходе поля {sum:6,label:"ab",values:[4,6],root:3}, где последний результат получен Math.sqrt(9). Остальную матрицу разрешённых форм и синтаксический отказ до старта, включая рекурсию, проверять в 0035 на реальном AST. Этот образец не принимает пользовательский текст.

### Проверка действующих ограничений EW-12

1. Сопоставить фактические ответы сервера со [списком разрешённых ресурсов](./0000-event-runtime.md#ресурсы-второго-origin). Проверить загрузку разрешённого модуля и отказ на тех же путях для другой программы, страницы приложения и данных Catalog. Для WE-01 подтвердить прежнюю инертную выдачу без скрипта события. На origin приложения создать уникальные контрольные записи текущего опыта в IndexedDB и Cache Storage. Из приложения прочитать оба значения, подтвердить доступ к разрешённому контрольному ресурсу. Использовать лишь тестовые данные. Снять запросы и ответы обоих серверов и заголовки политики скрипта Worker.
2. В отдельном контролируемом прогоне той же доверенной обвязки с той же политикой и источником скрипта проверить, что в окружении Worker нет записей origin приложения, внешний connect и скрипт вне разрешённого источника заблокированы. Фиксировать реальную причину блокировки и отсутствие запроса на принимающей стороне. Отсутствующий ресурс, ошибка загрузки стенда или пустой список запросов без положительного контроля не доказывают запрет. Не передавать программе диагностических прав.
3. На штатной станции проверить, что runtime не выдаёт host API. Проверить обе стороны канала и весь состав переданных объектов. Ни Project, ни токены, DOM, данные Drive, служебный SharedArrayBuffer или дополнительные порты не попадают в контекст события. По фактическому URL, origin и входу в тело отличить исполнение от фиктивного удачного ответа посредника. Проверить очистку тестовых данных и закрытие контекстов.

Для EW-05–EW-08 отдельно от замеров использовать пассивное наблюдение на месте списания и на входе в тело. Сломанная защита, которая считает действие после его выполнения, должна выявляться числом фактически начатых тел. Без отладчика подтвердить обе границы и отказ в том же профиле. Если внешний предел прервал опыт раньше, это не подтверждение budget-exceeded.

### Политика графа EA-01

В test/unit/architecture.test.mjs до реализации добавить отдельный test("EA-01", …) по [WA-03](../../0031-epic-_-workers/0005-task-_-event-port/0100-tests.md). Для src/application/event-worker.js разрешены только публичные src/engine/index.js и src/workers/index.js. На отдельном дереве проверить прямые разрешённые импорты, а также запреты обращения к внутренним файлам, реэкспорта Catalog, динамического импорта из test и обратной связи Engine → Application. Отдельно проверить, что произвольный файл application/other.js не наследует прав. На каждом нарушении требуется FAIL с причиной и ребром, штатный граф должен включать все фактические модули. Перед изменением политики запустить architecture и сохранить RED на новой разрешённой связи.

## До реализации

Для `EW-00` повторить реальный connect с инертным получателем 0031, сверить origin, init-скрипты, активацию обоих режимов, разрешённые сообщения и отказ чужого запроса. Проверить, что на входах 99998, 99999, 100000 контроль обнаруживает лишнее начало последней итерации. Загрузку ещё отсутствующих реализаций отложить до соответствующего test.

Добавить `test/integration/engine/event-runtime.test.mjs` в отсортированный EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`, не менять состав остальных путей. Старый список без него должен обнаружить расхождение. Проверить `test-controls` следующей командой, обязателен один завершённый EW-00.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/engine/event-runtime.test.mjs --name EW-00
```

Запустить cases и regression ниже до правки продукта. В `media/0100/` сохранить исходы по ID и варианты, поведенческий RED отдельно от отсутствующего входа или сбоя стенда. До появления кода через те же утверждения сравнить вручную подготовленные правильный и повреждённый результаты каждого сценария. Ошибка импорта, ложный успех без эффекта или пустая выборка не засчитываются.

## Обязательные проверки для итогового GREEN

- `cases` — весь новый файл, 15 имён. EW-00, EW-01, EW-02, EW-03, EW-04, EW-05, EW-06, EW-07, EW-08, EW-09, EW-10, EW-11, EW-12, EW-13, EW-14.
- `regression` — целиком 17 файлов в следующей команде, все контроли и случаи по принятым планам 0028–0031 и предыдущих задач 0032, включая уточнённый DC-08.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/engine/event-runtime.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs
```

- `architecture` — файл целиком с контролями CA-01–CA-04, WA-01–WA-03, EA-01 и реальным деревом src.
- `registry` — ровно RUN-F4 с независимым перечнем и малым реальным запуском. Все вложенные части обязательны.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] EW-00 пройден, по всем ID есть исходная проверка или контрпример с точным несоответствием. Продуктовый код не затронут.
- [ ] Для каждого критерия заданы проверяемый эффект, запрет и команда. Состав итоговой регрессии включает все предыдущие границы.
