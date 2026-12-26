---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/engine/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, src/engine/circuit.js, src/engine/networks.js
parent: ./0000-simulation.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Провести атомарные тики через публичный JS API

[Контракт](./0000-simulation.md) · [Правила тестирования](../../../skills/testing-ru/SKILL.md)

## Тест-кейсы

Написать в `test/contract/engine/simulation.test.mjs` (контракт). ID в таблице — полное имя отдельного статического test. Варианты одной строки проверять отдельно на свежем входе. Подготовить данные, выполнить действие, сверить непосредственно наблюдаемый результат. Не реализовывать проверяемую логику в тесте.

В ET-01–ET-12 базовые входы — [цепочка](../0000-engine-circuit.md#контрольная-схема) и [петля](../0000-engine-circuit.md#петля-и-изменение-вкладов). Вызвать открытие 0028, getEngineData, Engine.createCircuit и await circuit.createSimulation(). Каждый раз проверять ok до чтения value. Версии для getChanges брать из реальных завершённых step. Проверять состав по сетям и полным Channel, порядок parts сравнивать как выдан.

| Критерий | Имя | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `ET-01` | Полная цепочка в обоих профилях | Прочитать t0, выполнить два отдельных step() и прочитать после каждого | Значения (10,0,0) → (10,20,5) → (10,20,25). Каждый ответ stop=done, completed=1, tick=1 и 2, один runId, version растёт. Вклад C на t2 только (add,25). |
| C1 | `ET-02` | Та же схема с devices в обратном порядке, ID и ссылки сохранены | На новом экземпляре выполнить step(2), на другом два одиночных шага | Общий ответ completed=2, tick=2, stop=done. Границы одиночных совпадают с ET-01, итог обоих 10,20,25. |
| C1 | `ET-03` | У mul входы red n1 с A=10 и green g с A=3 от отдельного источника. Выход только n2. Для add оставить n2 | В отдельных прогонах сделать шаг для масок red, green, red+green, [] | После шага на n2 значение B соответственно 20, 6, 26, 0. В последнем случае нет ненулевого вклада mul. |
| C1 | `ET-04` | Петля X со стартовым нулём | Выполнить три отдельных шага, прочитать R и getDeviceState(X) | По очереди 1,2,3 и такие же выходы X. Нет повторного сложения в пределах тика. |
| C2 | `ET-05` | Два прогона u и v на одном Circuit | u.step(100), затем v.step() | u завершает ровно 100, на v до команды тик 0 и B=0. После неё у v тик 1 с C=5, у u тик 100 с C=25, runId разные. |
| C2 | `ET-06` | После первого шага попытки step с 0, −1, 1.5, строкой "1", Infinity или MAX_SAFE_INTEGER+1 | Вызвать по одной ошибочной команде и затем обычный шаг | Каждый отказ invalid-input, остаются тик 1 и C=5. После каждого getChanges(v1) с версией из первого шага даёт те же version=v1, tick=1 и channels=[]. Следующий успешный тик ровно 2 с C=25. |
| C2 | `ET-07` | Один экземпляр, две команды в одном обороте без await между ними | Вызвать step(2), сразу step(), дождаться обеих, затем step() | Вторая команда даёт busy до принятия. Первая завершает два тика, следующая даёт тик 3. Успех не публикуется дважды. |
| C2 | `ET-08` | До старта добавить в конец схемы пустой Constant guard на n3 как в [EC-05](../0001-task-_-circuit/0100-tests.md#тест-кейсы). На первом тике испортить копию, удалив output только у add | Попытаться собрать испорченную схему, продолжить исходную | Отказ invalid-input с путём /devices/2/output. Исходный runId сохранён, t2 даёт C=25. |
| C3 | `ET-09` | Петля с P, N и Y после двух шагов. Сохранить v2 из второго | Снять показания, сделать шаг и вызвать getChanges(v2) | В G на t2 и t3 total=0 и getSignals пуст. Вклады P,N меняются с +1,−1 на +2,−2. Дельта содержит G/Z с обоими новыми вкладами при том же нуле. |
| C3 | `ET-10` | Та же петля, сохранить v1, затем v2 | Сравнить getChanges(v1) после второго шага и getChanges(v2) после третьего | На H в t1 значение −1, в t2 удаление даёт total=0 и parts=[], в t3 возврат даёт total=1 и [(Y,1)]. Проверить также read и getContributions. |
| C3 | `ET-11` | Полная цепочка после двух шагов, известен v2 | Запросить изменения от v2 и от ещё не существующей v2+1 | Для текущей версии channels=[], правильные base, version, tick=2 и runId. Для будущей базы gap. После отказа полное чтение даёт C=25. Выполнить следующий шаг. getChanges(v2) теперь даёт channels=[], tick=3 и версию больше v2. |
| C3 | `ET-12` | Контрольная цепочка от t1 до t2 | Сравнить getChanges(v1) с реальным чтением всех трёх сетей | Единственная строка n3/C с total=25 и [(add,25)]. Неизменные A и B не отправлены. Повтор чтения от той же базы не потребляет обновление. |

## До реализации

Вместе с новым файлом внести его точный путь `test/contract/engine/simulation.test.mjs` в независимый список EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`. Сохранить все ранее назначенные пути и сортировку итогового списка. Не строить ожидание по обнаруженным тестам, не добавлять будущие файлы. Проверить, что отсутствие нового пути при прежнем списке обнаруживается сравнением. Изменение этого общего входа учитывать по [правилам версии эпика](../0000-engine-circuit.md#версии-проверок).

Отдельный тест `ET-00` проверяет только исходные условия. Используя Catalog, 0001 и 0002, проверить исходные связи и фактические 10,0,0. Отдельно удостовериться в двух направлениях X на R. Публичный шаг пока не требуется. Загружать будущий модуль внутри поведенческих тестов, чтобы этот контроль работал до появления реализации. Проверка `test-controls` требует один успешный тест.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/engine/simulation.test.mjs --name ET-00
```

Запустить также `cases` ниже. По каждому ID отделить отсутствие входа от фактического нарушения ожидания после подключения. Зафиксировать RED отдельно от контроля. Проверить, что подмена одного ожидаемого значения обнаруживается, восстановить правильное ожидание до ревью. Ошибку раннера или пустой запуск не принимать. Материалы — `media/0100/`.

## Обязательные проверки для итогового GREEN

- `cases` — весь файл, включая ET-00 и ET-01, ET-02, ET-03, ET-04, ET-05, ET-06, ET-07, ET-08, ET-09, ET-10, ET-11, ET-12. Всего 13 тестов без пропусков.
- `regression` — предыдущие файлы целиком, включая контроли. Сверить имена по их утверждённым планам.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/simulation.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs
```

- `architecture` — файл архитектуры целиком, включая пустой корень, политику V2 и контрпримеры. На реальном дереве сверить все появившиеся модули.
- `registry` — ровно RUN-F4 с сохранёнными независимыми проверками состава и реальным малым прогоном.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] Проверены данные, пройден ET-00, представлены исходные результаты всех поведенческих проверок.
- [x] Для C1–C3 проверены конкретные выходы и отказы, состав выборки соответствует плану. Продуктовые файлы не изменены.
