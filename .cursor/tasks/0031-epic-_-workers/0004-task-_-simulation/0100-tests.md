---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, src/engine, src/catalog
parent: ./0000-simulation.md
created: 2026-12-26
updated: 2026-12-27
---

# 0100. TESTS — Выполнить схему через SimulationWorker

[Контракт и критерии](./0000-simulation.md) · [Правила проверки](../../../docs/v2/testing/strategy.md#tst-002) · [Версии](../0000-workers.md#версии-и-регрессия)

## Тест-кейсы

Написать `test/integration/workers/simulation.test.mjs` (интеграция, [браузерный стенд](../0000-workers.md#браузерный-стенд), оба режима). ID — полное имя статического `test("ID", …)`. Варианты строки выполнить на свежей базе, отдельно записать исход каждого. Менять по одному фактору.

Выполнять [E02 и петлю](../../0029-epic-_-engine-circuit/0000-engine-circuit.md#контрольная-схема) по [эталону ET](../../0029-epic-_-engine-circuit/0003-task-_-simulation/0100-tests.md#тест-кейсы) без замены выходов Catalog. Профиль base, дополнительно WS-01–03 на space-age. Роль Analysis в тестовом Worker создаёт нормализованное определение и посылает load по прямому каналу. S, r=7 и свежий UUID a7 анализа. После подтверждения создать прогон и читать на каждом завершённом тике. Эталонные вызовы прямого API выполнить отдельно от рабочего маршрута, в Node либо выделенном Worker. Независимые runId двух прогонов не приравнивать. Для всех строк GREEN в 0200.

| Критерий | Имя | Исходное состояние | Действие | Независимое ожидание |
|---|---|---|---|---|
| C1 | `WS-01` | Один свежий контекст на префикс / и /factorio-ide/ | Вызвать load, удержав ответ загрузки качеств, затем отпустить. Проверить URL Worker, назначения запросов и оба конца прямого порта | До открытия пары ноль готовых решений и запусков. После — подтверждение с S,r=7,a7 и исходным schemeId. Каталог загружен в SimulationWorker из двух файлов одного профиля. На странице нет полного графа, в фоне один экземпляр, Event отсутствует. |
| C2 | `WS-02` | E02 с a7 | До старта проверить отказ read, затем создать прогон, прочитать A,B,C, выполнить два одиночных шага с чтением после каждого | До старта not-ready. Далее (10,0,0), (10,20,5), (10,20,25). На каждом шаге done, completed=1, тик 1 и 2, общий runId, version растёт. У C на t2 единственный вклад add=25. |
| C2 | `WS-03` | E02 с обратным порядком. Отдельная новая схема из src и mul с операцией SUB 2, без add и n3 | Для первой выполнить step(2), для второй step() с исходным A=10 и B в n2 | У первой completed=2, tick=2, C=25. У второй tick=1, B=8, единственный вклад mul=8. На обоих путях совпадение с прямым API и ожидаемыми числами. |
| C2 | `WS-04` | Петля X,P,N,Y | Выполнить три шага. Снять версии v1 и v2 из ответов. Сопоставить getChanges(v1) на t2 и getChanges(v2) на t3 с read и getContributions | На G/Z при нулевой сумме +1,−1 сменились на +2,−2. На H/Y при t2 удаление с parts=[], затем Y=1. getDeviceState(X) на t3 подтверждает тик 3. |
| C1 | `WS-05` | Исправная схема ET-08 с guard на t1 | С новым analysisId, r=8 и новым согласованным schemeId удалить только output у add. Отдельно передать неподдерживаемую версию Definition | Ошибки invalid-input с /devices/2/output и unsupported-version соответственно. Успех загрузки отсутствует. При чтении прежнего a7 C=5. Проверочный шаг на прежней схеме даёт C=25 с тем же runId. |
| C1 | `WS-06` | Есть рабочий a7 | В load подменить только вложенный schemeId либо Scope, затем выдать такую же форму с клиентского порта. Отдельно запросить read с чужим analysisId | Три неверные загрузки отвергнуты до замены, нет получения данных по неподтверждённому ID. Несовпадение меток или направления — invalid-input, чужой анализ — stale. a7 по-прежнему доступен. |
| C2 | `WS-07` | E02 на t1 | Выполнить step(0), getChanges(v1+1), запрос неизвестной сети. Затем задержать первое решение нового step и отправить второй с другим operationId | invalid-input, gap и unknown-id с неизменным C=5. Конкурентная команда busy. Ровно один переход к t2 с C=25. Повторный Reply не добавляет тик. |
| C3 | `WS-08` | Прогон a7 на t1 | Принять ту же схему с r=8,a8 и прежним schemeId, затем SUB из WS-03 с r=9,a9 и иным schemeId | Для a8 следующий шаг даёт прежний runId и t2, a7 даёт stale. Для a9 до старта not-ready, после нового запуска t1 с B=8 и другим runId. |
| C3 | `WS-09` | E02 на t0, параллельно WC-02, у стенда Project последовательная правка и принятая запись | Удержать ответ уже совершённого шага, заменить A на B, завершить подтверждения, доставить ответ шага и дубль | Шаг и commit ровно один, t1 с C=5. Правка «AB» → «AC» применена один раз, независимый получатель записи видит «AC» и один Ack. У отменённого A нет выдачи, B даёт N+1. Здесь проверяются только порты будущего Storage. |
| C3 | `WS-10` | Решение t1 уже применено, вторая копия удержана | Вызвать reset, проверить отсутствие показаний, создать новый прогон. Доставить запоздалый ответ t1 прежнего поколения | Обычный reset проводить после решения изменения. До нового запуска read даёт not-ready. На свежем t0 C=0, старый дубль не меняет чтение. Свежий t1 имеет другой runId. |
| C3 | `WS-11` | E02 на t1, удержан ответ следующего шага | Подтвердить начало шага и потерю SimulationWorker. Без смены менеджера, проекта или сессии попробовать шаг и acquire до reset. Выполнить явный reset, acquire, connect, load и запуск. Доставить старый ответ и повтор старого reset | Один worker-lost, затем not-ready без автоматического шага. Новая epoch, t0 с C=0 и первый шаг даёт C=5 под новым runId. Старое C=25 не применено. Прежний reset не снимает новую роль. У соседней живой роли сохранились epoch и работающий порт. |

### Варианты WS-11

Принимать [подтверждение загрузки](./0000-simulation.md#подтверждение-анализа-и-сброс-потерянной-роли) через `client.acceptAnalysis(receipt)` после сверки фактического ответа Analysis. В основном опыте перед потерей выполнить чтение с чужим analysisId. Его отказ не заменяет a7. В `manager.resetSimulation({scope,epoch,analysisId})` проверить отказ stale для чужого Scope, другой epoch, чужого UUID и null. Сброс с a7 успешен.

На свежих подключениях того же стенда дополнительно проверить потерю роли в двух точках.

1. До первого принятого подтверждения. Любой UUID даёт stale, сброс с явным `analysisId:null` успешен.
2. На t1 с a7 принять эквивалентную загрузку r=8 с a8 и прежним schemeId. Потерять роль до следующей команды Simulation. Поздний вызов acceptAnalysis на старом клиенте даёт stale. Сброс с a7 или null даёт stale, с a8 успешен.

В каждом случае до успешного сброса acquire даёт not-ready. После сброса проверить новую epoch, повторное подключение, load и запуск, отказ старого сброса и работу прежнего порта Analysis.

## Контроль маршрута

Использовать реальные данные, точки входа и Worker. Удерживать только доставку. В WS-10 до reset принять настоящий ответ и удержать его вторую копию. Непринятый первый ответ оставил бы изменение занятым и проверял бы busy. В основном опыте WS-11 удерживать первый ответ шага после выполнения внутри Worker и до применения у клиента. При контроле ложного успеха подставить C=25 при настоящих метках t1 только на границе ответа чтения. Независимое ожидание 5 обязано выявить подмену. Сверить число принятых команд у владельцев и ответы отдельно от Ack.

C1. В `test/unit/architecture.test.mjs` добавить `test("WA-02", …)` по [правилам WA-01](../0001-task-_-protocol/0100-tests.md#политика-импортов). На отдельном дереве разрешить simulation-worker.js → index.js Workers, Engine и Catalog. По одному заменить путь на внутренний файл каждого модуля, добавить обратный импорт, реэкспорт или динамическое обращение к чужой реализации, попытаться дать те же права произвольному src/application/other.js. Нужен FAIL с точной причиной. Проверить PASS и полный состав реального графа.

## До реализации

Внести `test/integration/workers/simulation.test.mjs` в EXPECTED_INTEGRATION_TESTS, откуда он входит в EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`. Контроль удаления одного пути из копии должен выявить расхождение с обходом. Не вычислять ожидание из реестра. Файлы стенда в состав обычных тестов не входят.

`test-controls` — один тест `WS-00`. На принятых 0028–0030 провести E02 и SUB напрямую. Подтвердить границы WS-02, WS-03 и передачу определения по реальному порту 0002 без будущего обработчика. Перестановка 5 и 25 обязана выявиться. Загружать будущие входы только внутри соответствующих кейсов.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/workers/simulation.test.mjs --name WS-00
```

Запустить также cases, regression, architecture и registry из итогового перечня. Зафиксировать исходную регрессию и RED по каждому новому требованию. Если вход отсутствует, предъявить проверяемое утверждение и контрпример на тех же данных. На рабочем пути повторить контроль с потерей эффекта при сохранённой метке успеха. Ошибка загрузки, несостоявшийся барьер или пустая выборка не доказывают RED. Материалы записать в `media/0100/`.

## Обязательные проверки для итогового GREEN

WA-02 включён в architecture. Все команды обязательны после подключения рабочего входа.

- `cases` — весь файл, WS-00, WS-01, WS-02, WS-03, WS-04, WS-05, WS-06, WS-07, WS-08, WS-09, WS-10, WS-11. Всего 12 тестов.
- `regression` — все одиннадцать файлов Catalog и Engine из 0028–0030 и предыдущие тесты Workers целиком, включая контроли. Сверять каждое имя по принятым планам.
- `architecture` — весь файл, включая CA-01–04, контроль отсутствующего графа и проверки текущих границ.
- `registry` — ровно RUN-F4 с независимым перечнем и реальным малым прогоном.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/workers/simulation.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] Контроль WS-00 пройден, наблюдатели различают штатное действие и контрпример.
- [x] Для каждого критерия есть вход, независимые ожидания, исходная проверка и точная выборка. Рабочий код не изменён.
