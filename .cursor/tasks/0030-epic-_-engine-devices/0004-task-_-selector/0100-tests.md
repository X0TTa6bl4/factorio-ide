---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ./0000-selector.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Selector — ранги, количество, свойства и качества

[Контракт](./0000-selector.md) · [Правила эпика](../0000-engine-devices.md#проверяемый-вход) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Проверки

Написать `test/contract/engine/selector.test.mjs`. Статическое имя test совпадает с ID без дополнительных слов. Варианты строки запускать на раздельных входах, кроме явно связанных переходов. Каждый тест готовит данные, выполняет кейс и сравнивает наблюдаемый результат. Не исправлять ответ перед проверкой.

Selector читает R и при наличии G, пишет O. Обычный вход A=10, B=3, C=−2. Для SELECT равенство означает сравнение ранга с index. Каждый режим задаётся полным набором собственных полей. В KS-06–08 открывать space-age и указывать явное качество у входа и назначения.

| Критерий | ID | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `KS-01` | A=10, B=3, C=−2. sort=DESC, index.constant=1 | Запустить EQ, GT, LT, GTE, LTE и NEQ | По отдельным прогонам только B, только C, только A, B+C, A+B и A+C соответственно. Сверить исходное количество каждого канала. |
| C1 | `KS-02` | ASC, EQ, index.constant=0 и 3. Отдельно один A=10 и index=7. Затем пустая сеть | Сравнить t1, повторить DESC на наборе A=10,B=1,C=−2 с index.signal=B | Результаты C=−2, пусто, A=10 и пусто. Сигнальный индекс 1 возвращает B=1. Два равных значения дают unsupported-case на шаге. |
| C1 | `KS-03` | COUNT, выход Z. Пустой R. Затем A=100 и B=−2 на R, дополнительно A=−100 на G | Прочитать пустой вариант, R отдельно и R+G | Z соответственно отсутствует, 2, 1. Объединение цветов предшествует подсчёту. |
| C2 | `KS-04` | item/water-barrel, fluid/water и virtual/signal-A по 3 | Сравнить STACK_SIZE и ROCKET_CAPACITY | Остаётся только предмет со значениями 10 и 100. В space-age для rare повторить с сохранением качества. |
| C2 | `KS-05` | Для ракетной вместимости по одному item/iron-plate без weight, item/raw-fish с дробным весом, item/spidertron и item/rocket-silo. Для STACK_SIZE убрать stackSize у item/water-barrel в отдельной копии Facts | Выполнить нужный режим с действительной схемой | Отсутствующее обязательное свойство и дробный вес дают unsupported-case при использовании на шаге. При весе 1000000 у spidertron получаем 1, при 10000000 у rocket-silo выход пуст. Сам Catalog не менять. |
| C3 | `KS-06` | Предмет water-barrel с normal=1, rare=2, legendary=4 | Выполнить QUALITY_FILTER с порогом rare и шестью сравнениями, затем any EQ | EQ оставляет rare, GT legendary, LT normal, GTE rare и legendary, LTE normal и rare, NEQ normal и legendary. any EQ оставляет все три. Количества неизменны. |
| C3 | `KS-07` | destination=A.normal, у A normal=2 и rare=5. Источник quality=epic или signal=B.normal с единственным входом B legendary=1 | Выполнить QUALITY_TRANSFER на A. Затем добавить B в качестве uncommon. Отдельно убрать B у сигнального источника, убрать A или задать A rare=−2 | В первом случае A epic=7, во втором A legendary=7. Неоднозначный источник даёт unsupported-case. Поиск по type/name. В трёх последних вариантах выход пуст. Выход B не создаётся. |
| C3 | `KS-08` | A normal=1, A legendary=3, B uncommon=4, B epic=2 | Применить QUALITY_SELECT с highest=true и false | Верхние A legendary=3, B epic=2. Нижние A normal=1, B uncommon=4. Не уплотнять уровни 0,1,2,3,5. |
| C4 | `KS-09` | В base по одному режиму качества с normal. В space-age any с GT, число вместо highest, source с обеими альтернативами. Отдельно поле signal в SELECT, поле sort в COUNT | Собрать по одному варианту и проверить getSchema | Недоступные в base режимы качества дают unsupported-case. Остальные повреждения дают invalid-input. В описании для каждой принятой операции только её поля. |
| C4 | `KS-10` | Принятые семь форм Selector. У каждой убрать одно обязательное поле при его наличии, затем добавить поле другого режима | Собрать по форме и сверить справку | Все исходные приняты, повреждённые дают invalid-input. Перечень четырёх типов в DC-08, присутствуют все семь реализованных операций. Не утверждать запрет будущих режимов. |

## До реализации

Контроль `KS-00` работает на принятой базе. В профильных Facts проверить stackSize=10 и weight=10000 у item/water-barrel, отсутствие weight у item/iron-plate. Вызвать рабочий Decider с A=3 GT 2 и C=7. Будущие входы загружать только в соответствующих тестах. Команда `test-controls` должна выполнить этот контроль ровно один раз.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/selector.test.mjs --name KS-00
```

Внести только реально добавленный путь в EXPECTED_CLEANED_SUITE согласно [правилу эпика](../0000-engine-devices.md#приёмка-версии). До правки и сразу после неё выполнить `./dev/f-logic --timeout 600 test:select --file test/contract/engine/decider.test.mjs --name DC-08`. Старое ожидание должно пройти. Для изменённого ожидания зафиксировать RED на прежнем продукте и проверить конкретную причину. При повторном допуске сохранить исходные свидетельства. В DC-08 расширить ожидаемый набор тремя ранее доступными типами и новым selector. Запустить cases на исходном коде. Зафиксировать ожидание и факт по каждому ID, исходный RED и сохраняемые PASS отдельно от контроля. Отсутствие API описать отдельно, после подключения доказать выполнение утверждений. Проверить чувствительность к неверному ожидаемому значению на контрольном повторе. Восстановить правильный тест до ревью. Журналы в `media/0100/`.

## Итоговый GREEN

Обязательны 11 тестов cases включая KS-00 и KS-01, KS-02, KS-03, KS-04, KS-05, KS-06, KS-07, KS-08, KS-09, KS-10. В regression — предыдущие файлы целиком с их принятыми именами, контрольными тестами и исправленными ожиданиями. Все команды обязательны на 0200 и на корне.

- `cases` — `./dev/f-logic --timeout 600 test:select --file test/contract/engine/selector.test.mjs`
- `regression` — `./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`

## Критерии приёмки

- [ ] Контроль выполнен. Все C1–C4 сопоставлены с проверками, результатом исходного прогона и контрпримером.
- [ ] Состав назначенных проверок точен, итоговые ожидания достижимы. Продуктовые файлы не изменены.
