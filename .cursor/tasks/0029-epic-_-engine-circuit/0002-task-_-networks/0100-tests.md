---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/engine/networks.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, src/engine/circuit.js
parent: ./0000-networks.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Вычислить границу 0 и разнести вклады по сетям

[Контракт](./0000-networks.md) · [Правила тестирования](../../../skills/testing-ru/SKILL.md)

## Тест-кейсы

Написать в `test/module/engine/networks.test.mjs` (модуль). ID в таблице — полное имя отдельного статического test. Варианты одной строки проверять отдельно на свежем входе. Подготовить данные, выполнить действие, сверить непосредственно наблюдаемый результат. Не реализовывать проверяемую логику в тесте.

Для изолированных пар взять из [схемы](../0000-engine-circuit.md#контрольная-схема) только первую сеть n1 и src, сохранить версию, UUID и реальные Facts. Для второго источника копировать допустимый Constant с новым ID. Каждая конфигурация проходит prepareCircuit до initialize. Каналы A и B имеют normal.

| Критерий | Имя | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `EN-01` | Полная цепочка из трёх устройств | Инициализировать один прогон и прочитать три сети и выходы | На t=0 значения 10,0,0. Активен только src. У mul и add outputs пусты. В состоянии каждого устройства tick=0, ID совпадает. |
| C1 | `EN-02` | По отдельности src с enabled=false и с пустым signals | Сверить getConnections, read, getSignals и getContributions | Для обоих на n1 сохраняется src/out. A читается как 0, обе таблицы пусты. |
| C1 | `EN-03` | Добавить к изолированной n1 зелёную сеть n2 из полной схемы и второй выход src на n2. Второй источник v с A=3 пишет только n1 | Прочитать обе сети, вклады и getDeviceState(src) | Суммы 13 и 10. В первой сети [(src,10),(v,3)], во второй [(src,10)]. В outputs источника один Count со значением 10. |
| C2 | `EN-04` | Два источника A=+1 и A=−1 на n1, других источников нет | Сверить read, getSignals и getContributions для A и B | A и B читаются как 0, getSignals пуст. Для A два вклада в порядке устройств, у B нет ни одного. |
| C2 | `EN-05` | Два источника MAX_I32 и 1. Отдельно MIN_I32 и −1 | Прочитать A и вклады на n1 | Итоги −2147483648 и 2147483647. Вклады каждого устройства остаются исходными числами. |
| C2 | `EN-06` | Один src с повторяющимися Count по A (4 и 6), затем 4 и −4. Отдельно две записи A=0 и B=3 | Сверить список, сумму и вклад одного устройства | Первый даёт один вклад 10, второй снимает его. Последний публикует только B=3. |
| C3 | `EN-07` | Два water-barrel разных типов со значениями 2 и 5 на n1 | Прочитать каждый тип и список сигналов | Два отдельных Count, read даёт 2 для item и 5 для recipe. Общего 7 нет. |
| C3 | `EN-08` | Space-age, item/iron-plate normal=3 и rare=4 у одного источника | Прочитать оба канала и отсутствующий epic | Три чтения дают 3,4,0. В списке два ненулевых канала. Для epic нет вкладов. |
| C3 | `EN-09` | Одна сеть с источником 10. Второй независимый вызов initialize | Попытаться изменить выданный Count и вклад, повторить чтение. Запросить несуществующие сеть и устройство | В обоих экземплярах сохраняются 10 и исходная пара сигнала. Неизвестные ID дают unknown-id без создания пустой сети. |

## До реализации

Вместе с новым файлом внести его точный путь `test/module/engine/networks.test.mjs` в независимый список EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`. Сохранить все ранее назначенные пути и сортировку итогового списка. Не строить ожидание по обнаруженным тестам, не добавлять будущие файлы. Проверить, что отсутствие нового пути при прежнем списке обнаруживается сравнением. Изменение этого общего входа учитывать по [правилам версии эпика](../0000-engine-circuit.md#версии-проверок).

Отдельный тест `EN-00` проверяет только исходные условия. Через 0001 собрать исходную цепочку и отдельную схему с пустым signals. Сверить фактические выходы src на n1 и обязательный input=[] у src, не вычислять значения сети. Загружать будущий модуль внутри поведенческих тестов, чтобы этот контроль работал до появления реализации. Проверка `test-controls` требует один успешный тест.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/engine/networks.test.mjs --name EN-00
```

Запустить также `cases` ниже. По каждому ID отделить отсутствие входа от фактического нарушения ожидания после подключения. Зафиксировать RED отдельно от контроля. Проверить, что подмена одного ожидаемого значения обнаруживается, восстановить правильное ожидание до ревью. Ошибку раннера или пустой запуск не принимать. Материалы — `media/0100/`.

## Обязательные проверки для итогового GREEN

- `cases` — весь файл, включая EN-00 и EN-01, EN-02, EN-03, EN-04, EN-05, EN-06, EN-07, EN-08, EN-09. Всего 10 тестов без пропусков.
- `regression` — предыдущие файлы целиком, включая контроли. Сверить имена по их утверждённым планам.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/engine/networks.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs
```

- `architecture` — файл архитектуры целиком, включая пустой корень, политику V2 и контрпримеры. На реальном дереве сверить все появившиеся модули.
- `registry` — ровно RUN-F4 с сохранёнными независимыми проверками состава и реальным малым прогоном.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] Проверены данные, пройден EN-00, представлены исходные результаты всех поведенческих проверок.
- [x] Для C1–C3 проверены конкретные выходы и отказы, состав выборки соответствует плану. Продуктовые файлы не изменены.
