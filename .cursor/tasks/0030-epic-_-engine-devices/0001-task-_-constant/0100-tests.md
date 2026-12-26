---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24
parent: ./0000-constant.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Секции Constant и общий справочник форм

[Контракт](./0000-constant.md) · [Правила эпика](../0000-engine-devices.md#проверяемый-вход) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Проверки

Написать `test/contract/engine/constant.test.mjs`. Статическое имя test совпадает с ID без дополнительных слов. Варианты строки запускать на раздельных входах, кроме явно связанных переходов. Каждый тест готовит данные, выполняет кейс и сравнивает наблюдаемый результат. Не исправлять ответ перед проверкой.

Один src пишет в R. Исходный Bank активен, multiplier=1, filters=[{signal:A,min:10,max:null}], без group. Для секций удалить signals. Сверять собственный выход src и сетевое чтение.

| Критерий | ID | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `KC-01` | Исходный Bank, затем max=100 | Создать два прогона | В обоих A=10 на границе 0. Максимум не попадает в выход. |
| C1 | `KC-02` | Варианты multiplier=0.5, 0 и −1, каждый отдельно | Получить выход на t0 | 5, отсутствие строки, −10. Нулевая величина не даёт вклада. |
| C1 | `KC-03` | min по одному MIN_I32, MAX_I32, 2147483648, −2147483649, 1.5. Отдельно max с теми же пятью значениями при min=MIN_I32, затем строкой и без поля max | Собрать каждую схему | Первые две границы сохранены, неверные входы дают invalid-input. Для max допустимы null и i32. |
| C2 | `KC-04` | Две секции по A с min=10 и −4. Повторить с выключенной второй, выключенным src, пустыми sections | Сравнить t0 и после step(100) | 6, 10, 0, 0 соответственно. У src одна связь out при любом результате. Накопления нет. |
| C2 | `KC-05` | Одинаковая group=g у двух источников с одинаковыми фильтрами. У второго multiplier=0.5 | Сверить t0 при различном порядке ключей объектов. Отдельно изменить min второго на 12, переставить у второго фильтры [A(min=10),B(min=2)] в [B,A] или добавить повтор A | Сумма 15 при двух вкладах 10 и 5. Нужен одинаковый список с учётом порядка и повторов. Все три различия дают invalid-input до прогона. |
| C3 | `KC-06` | Две формы Constant | Сопоставить Engine.getSchema("constant") с обоими принятыми входами. Соединить signals и sections, затем убрать обе формы | В схеме две альтернативы с enabled и ровно одним обязательным полем signals либо sections наряду с общими портами. getOperations("constant") даёт []. Пересечение и отсутствие варианта дают invalid-input. Нельзя отредактировать схему через выданную запись. |
| C3 | `KC-07` | Неверные multiplier — Infinity, NaN, строка "1". Отдельно пустой group и signal=each | Проверить сборку по одному дефекту | Пять отказов invalid-input. Успешный экземпляр до отказа по-прежнему показывает 10. |
| C3 | `KC-08` | Успешный пример с 0.5 и min=10. Отдельно min=3 или MAX_I32 при multiplier=2 во втором случае | Создать прогон для каждого | 5 при точном результате. До игровой сверки дробное окончательное количество и выход за i32 дают unsupported-case при подготовке Constant до публикации t0. Не округлять предположительно. |

## До реализации

Контроль `KC-00` работает на принятой базе. Получить обычный Constant.signals с A=10 на t0 через API 0029, затем проверить A=10 после шага. Конфигурация не содержит sections. Будущие входы загружать только в соответствующих тестах. Команда `test-controls` должна выполнить этот контроль ровно один раз.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/constant.test.mjs --name KC-00
```

Внести только реально добавленный путь в EXPECTED_CLEANED_SUITE согласно [правилу эпика](../0000-engine-devices.md#приёмка-версии). Запустить cases на исходном коде. Зафиксировать ожидание и факт по каждому ID, исходный RED и сохраняемые PASS отдельно от контроля. Отсутствие API описать отдельно, после подключения доказать выполнение утверждений. Проверить чувствительность к неверному ожидаемому значению на контрольном повторе. Восстановить правильный тест до ревью. Журналы в `media/0100/`.

## Итоговый GREEN

Обязательны 9 тестов cases включая KC-00 и KC-01, KC-02, KC-03, KC-04, KC-05, KC-06, KC-07, KC-08. В regression — предыдущие файлы целиком с их принятыми именами, контрольными тестами и исправленными ожиданиями. Все команды обязательны на 0200 и на корне.

- `cases` — `./dev/f-logic --timeout 600 test:select --file test/contract/engine/constant.test.mjs`
- `regression` — `./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`

## Критерии приёмки

- [ ] Контроль выполнен. Все C1–C3 сопоставлены с проверками, результатом исходного прогона и контрпримером.
- [ ] Состав назначенных проверок точен, итоговые ожидания достижимы. Продуктовые файлы не изменены.
