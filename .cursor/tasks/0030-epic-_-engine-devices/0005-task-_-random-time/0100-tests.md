---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ./0000-random-time.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Selector — RANDOM, TIME и повторяемая случайность

[Контракт](./0000-random-time.md) · [Правила эпика](../0000-engine-devices.md#проверяемый-вход) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Проверки

Написать `test/contract/engine/random-time.test.mjs`. Статическое имя test совпадает с ID без дополнительных слов. Варианты строки запускать на раздельных входах, кроме явно связанных переходов. Каждый тест готовит данные, выполняет кейс и сравнивает наблюдаемый результат. Не исправлять ответ перед проверкой.

RANDOM и TIME пишут в O. Время и интервалы — модель проекта. Для осмотра вызовов использовать только пассивную отметку на входе фактического выбора в отдельном тестовом процессе, без подстановки числа. Одна точка входа, доступна пара (deviceId,tick) и индекс. При отсутствии наблюдения нельзя заключать, что вызовов ноль. Проверить на interval=1 и начать отсчёт заново.

| Критерий | ID | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `KT-01` | R получает постоянное A=1 и возрастающий вклад от Arithmetic A из R SUM 0 → A в R. RANDOM читает R с interval=3 | Выполнить 6 одиночных шагов | A в O равен 0,0,3,4,5,6. Первые два шага выход пуст. Выбор ровно при читаемых t=2 и 5, index=0. При удержании публикуется актуальное число. |
| C1 | `KT-02` | Только A=7, interval=1. Затем отдельные запуски с пустым R и с interval=4294967295 | Проверить первые три шага | При 1 каждый шаг A=7 и один вызов выбора. На пустой сети и при максимальном интервале за три шага выбора и ненулевого выхода нет. |
| C1 | `KT-03` | При interval=2 A впервые появляется на R от Arithmetic constant 1 SUM 0 после шага 1. Ещё одна схема с исходным A=1 и постоянной с t1 компенсацией −1 | Проверить первый вариант до t3, второй с interval=1 до шага 2 | Выбор на третьей границе после двух непустых чтений. Во второй схеме на t1 удержан A, на втором шаге исчезновение даёт unsupported-case, t1 остаётся доступен. |
| C2 | `KT-04` | src/engine/random.js, randomUnit({seed,phase:"step",tick:2,deviceId:"s",index:0}), один сохранённый seed. Реальный вход B=4,A=7 в этом порядке, interval=1 | Повторить кортеж после другого ID. Для используемой RANDOM чистой функции выбора из упорядоченных A,B задать u=0,0.499,0.5,0.999. На схеме сделать 4 шага, наблюдать кандидатов, аргументы и настоящий u | Для равного кортежа совпадает u в [0,1). Границы выбора дают A,A,B,B. На схеме порядок A,B, тик чтения 0…3, индекс 0, один seed и ID, фаза step. В O только A=7 при u<0.5, иначе только B=4. Проверить использование всех полей кортежа в коде. |
| C2 | `KT-05` | RANDOM с interval=0, −1, 1.5, 4294967296, отсутствующим полем и строкой "3" | Собрать каждую конфигурацию | По ENG-016 interval обязателен и имеет тип pos, все эти формы дают invalid-input. Подстановка периода по умолчанию запрещена. |
| C3 | `KT-06` | TIME, world={origin:5,dayLength:4}, gameTick=A, dayTick=B, dayLength=C | Выполнить 4 шага, сверить первый и последний | На t1 (5,1,4), t4 (8,0,4). На t4 строки B нет. Режим с единственным dayLength публикует только C=4. |
| C3 | `KT-07` | Снять world, убрать все три канала, передать один канал двум полям, dayLength=0, origin=−1. Отдельно origin=MAX_I32 и dayLength=1 | Собрать каждую схему. Выполнить два шага на последней | Нарушения формы дают invalid-input. В последней схеме t1 успешен, на шаге 2 unsupported-case, остаётся t1. |
| C3 | `KT-08` | Все режимы ENG-016, четыре обычных типа | Получить getCombinatorTypes, getOperations("selector") и getSchema("selector"). Добавить поле другого режима в RANDOM и TIME | Все девять операций присутствуют ровно один раз, поля совпадают с приёмом входов. Обе подмены дают invalid-input. Временное ожидание четырёх типов относить к DC-08, расширить в 0032. |

## До реализации

Контроль `KT-00` работает на принятой базе. Собрать без RANDOM контрольную петлю из KT-01, выполнить шесть шагов. На R получается 2,3,4,5,6,7. Проверить COUNT для стартового A, на t1 в O Z=1. Будущие входы загружать только в соответствующих тестах. Команда `test-controls` должна выполнить этот контроль ровно один раз.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/random-time.test.mjs --name KT-00
```

Внести только реально добавленный путь в EXPECTED_CLEANED_SUITE согласно [правилу эпика](../0000-engine-devices.md#приёмка-версии). В KS-10 сохранить проверки семи режимов, полный перечень из девяти проверяет KT-08. Запустить cases на исходном коде. Зафиксировать ожидание и факт по каждому ID, исходный RED и сохраняемые PASS отдельно от контроля. Отсутствие API описать отдельно, после подключения доказать выполнение утверждений. Проверить чувствительность к неверному ожидаемому значению на контрольном повторе. Восстановить правильный тест до ревью. Журналы в `media/0100/`.

## Итоговый GREEN

Обязательны 9 тестов cases включая KT-00 и KT-01, KT-02, KT-03, KT-04, KT-05, KT-06, KT-07, KT-08. В regression — предыдущие файлы целиком с их принятыми именами, контрольными тестами и исправленными ожиданиями. Все команды обязательны на 0200 и на корне.

- `cases` — `./dev/f-logic --timeout 600 test:select --file test/contract/engine/random-time.test.mjs`
- `regression` — `./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`

## Критерии приёмки

- [ ] Контроль выполнен. Все C1–C3 сопоставлены с проверками, результатом исходного прогона и контрпримером.
- [ ] Состав назначенных проверок точен, итоговые ожидания достижимы. Продуктовые файлы не изменены.
