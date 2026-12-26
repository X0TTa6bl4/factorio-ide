---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ./0000-arithmetic.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Все одиннадцать операций Arithmetic и маски цветов

[Контракт](./0000-arithmetic.md) · [Правила эпика](../0000-engine-devices.md#проверяемый-вход) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Проверки

Написать `test/contract/engine/arithmetic.test.mjs`. Статическое имя test совпадает с ID без дополнительных слов. Варианты строки запускать на раздельных входах, кроме явно связанных переходов. Каждый тест готовит данные, выполняет кейс и сравнивает наблюдаемый результат. Не исправлять ответ перед проверкой.

Базовый вычислитель читает A из красной R, справа constant, пишет B в зелёную G. Вектора x,y задают A=x и правый операнд y. Каждый вектор — новый прогон, на t0 B=0. Во всех отказах шага проверить stop=error, completed=0, tick=0, fault.tick=1 и сохранность выходов.

| Критерий | ID | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `KA-01` | A=10, правая константа 2 | Вызвать SUB, затем отдельно проверить ADD и список операций | После шага B=8. ADD даёт invalid-input при сборке. getOperations("arithmetic") содержит ровно один экземпляр каждой из 11 операций таблицы. |
| C1 | `KA-02` | A=7 и y=3 | Запустить SUM, SUB, MUL, DIV, MOD, POW, SHL, SHR, AND, OR, XOR отдельными конфигурациями | Значения B по порядку 10,4,21,2,1,343,56,0,3,7,4. Для SHR итоговая строка отсутствует. |
| C1 | `KA-03` | DIV(−21,10), MOD(−13,3), SHR(−8,2), SUM(MAX_I32,1), SUB(MIN_I32,1), SHL(1,31), SHR(−2147483648,31) | Проверить t1 | −2, −1, −2, MIN_I32, MAX_I32, MIN_I32, −1. Не подменять арифметический сдвиг беззнаковым. |
| C2 | `KA-04` | A=4 на R и A=3 на G, C=2 на G, выход O. Слева A из обоих цветов, справа C из green | Выполнить MUL. Отдельно поставить слева constant=10 и справа A из red, операция SUB | В первом случае B=14, во втором B=6. Пустая маска A в первом случае даёт 0. |
| C2 | `KA-05` | На R A=4, C=−2 | Слева each MUL 3 с выходом each, затем выход B. Отдельно constant=3 SUB each с выходом each. Добавить на G A=3,D=1, читать оба цвета, each MUL 2 → each на O | На t1 пары A=12, C=−6. При общем выходе B=6. Для правого each получаем A=−1 и C=5. На двух цветах A=14,C=−4,D=2. Одна пустая R не даёт кандидатов. |
| C2 | `KA-06` | По одному два each, выход each без each, anything или everything в операнде, лишний source у constant | Собрать каждый вариант | Отказ invalid-input для запрещённой формы. Разные маски each и сигнального операнда дают unsupported-case до запуска. |
| C3 | `KA-07` | Сначала MUL для пар (65537,65537), (MAX_I32,MAX_I32), (MIN_I32,−1), (MIN_I32,2), (MIN_I32,1). Перед MUL добавить соседнее Arithmetic с input=[], output=[G], leftOperand={signal:D,source:[]}, rightOperand={constant:3}, operation=SUM и outputSignal=C. Затем DIV и MOD, для каждой x=7 при y=0 и x=MIN_I32 при y=−1. SHL и SHR с y=−1, 0, 31, 32 при A=1 | Для каждой пары проверить успешные сборку и старт, сделать один шаг | Для первых четырёх MUL ответ ok=true, stop=error, fault.code=unsupported-case, B и C без новых вкладов. Для MIN_I32 × 1 ответ stop=done, B=MIN_I32, C=3. Для обоих сдвигов на 0 результат 1, на 31 соответственно MIN_I32 и 0. Прочие приведённые случаи дают unsupported-case на шаге. |
| C3 | `KA-08` | POW(2,−1), POW(2,0), POW(2,31), POW(3,20). В devices перед POW стоит сосед с input=[], 1 SUM 2 → C на G | Сделать шаг, прочитать C и B после отказа | В каждой схеме fault.code=unsupported-case, обе записи отсутствуют. Валидный POW(2,30) даёт 1073741824, C=3. |
| C3 | `KA-09` | A=4 и −4 на разных цветах. У each общая маска обоих цветов | Сравнить обычное A SUM 2 и each SUM 2 на отдельных схемах | Обычный B=2. Спорное взаимное погашение each отклоняется на шаге с unsupported-case. |

## До реализации

В исходном RED первым проверить переполнение MUL. Сосед с пустой маской получает 0 и прибавляет 3. Такая форма работает уже в 0029. Две константы из KA-08 вызвали бы отказ до запуска. Сохранить исходный ответ шага и выходы. В 0029 проверялись малые множители.

Контроль `KA-00` работает на принятой базе. На рабочей цепочке 0029 A=10, B=A MUL 2 подтвердить 20 на t1 и отказ ADD. Будущий успех SUB проверить в KA-01. Будущие входы загружать только в соответствующих тестах. Команда `test-controls` должна выполнить этот контроль ровно один раз.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/arithmetic.test.mjs --name KA-00
```

Внести только реально добавленный путь в EXPECTED_CLEANED_SUITE согласно [правилу эпика](../0000-engine-devices.md#приёмка-версии). До правки и сразу после неё выполнить `./dev/f-logic --timeout 600 test:select --file test/module/engine/circuit.test.mjs --name EC-08`. Старое ожидание должно пройти. Для изменённого ожидания зафиксировать RED на прежнем продукте и проверить конкретную причину. При повторном допуске сохранить исходные свидетельства. В test/module/engine/circuit.test.mjs заменить временный отказ SUB на приём этой формы по решению [0030](../0000-engine-devices.md). Сохранить остальные проверки EC-08. Запустить cases на исходном коде. Зафиксировать ожидание и факт по каждому ID, исходный RED и сохраняемые PASS отдельно от контроля. Отсутствие API описать отдельно, после подключения доказать выполнение утверждений. Проверить чувствительность к неверному ожидаемому значению на контрольном повторе. Восстановить правильный тест до ревью. Журналы в `media/0100/`.

## Итоговый GREEN

Обязательны 10 тестов cases включая KA-00 и KA-01, KA-02, KA-03, KA-04, KA-05, KA-06, KA-07, KA-08, KA-09. В regression — предыдущие файлы целиком с их принятыми именами, контрольными тестами и исправленными ожиданиями. Все команды обязательны на 0200 и на корне.

- `cases` — `./dev/f-logic --timeout 600 test:select --file test/contract/engine/arithmetic.test.mjs`
- `regression` — `./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`

## Критерии приёмки

- [ ] Контроль выполнен. Все C1–C3 сопоставлены с проверками, результатом исходного прогона и контрпримером.
- [ ] Состав назначенных проверок точен, итоговые ожидания достижимы. Продуктовые файлы не изменены.
