---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/channels.test.mjs, test/module/catalog/profile.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-channels.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Проверить допустимость сигнала и передать Facts

[Контракт](./0000-channels.md) · [Правила тестирования](../../../skills/testing-ru/SKILL.md)

## Тест-кейсы

Написать в `test/module/catalog/channels.test.mjs` (модуль). ID в таблице — полное имя отдельного статического test. Варианты одной строки проверять отдельно на свежем входе. Подготовить данные, выполнить действие, сверить непосредственно наблюдаемый результат. Не реализовывать проверяемую логику в тесте.

Открыть реальные пары из 0001. Вызов channels получает экземпляр из успешного Result, не объект ответа целиком. В каждом Channel явно задавать quality=normal, кроме проверок качества. Для сверки состава взять ключи gameType/gameName из независимых [индексов путей](../../../../data/signal-catalog/2.1.24/manifest.json) с channel=true. Готовые пути V1 служат эталоном только в тестах.

| Критерий | Имя | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `CC-01` | Каждый профиль по отдельности | Запросить getQualities и supportsQuality | base даёт normal:0, space-age даёт normal:0, uncommon:1, rare:2, epic:3, legendary:5 в таком порядке. Для каждого из пяти имён проверен boolean. quality-unknown отсутствует. |
| C1 | `CC-02` | item/iron-plate с rare, затем с normal. В space-age также virtual/signal-A с legendary | Вызвать validateSignal | rare отклоняется в base с unsupported-quality, в space-age возвращается без потери качества. normal допустим в обоих. A сохраняет legendary. |
| C1 | `CC-03` | У допустимого Channel по одному удалить quality, добавить лишнее поле, заменить name на пустую строку и quality на null. Отдельно name=absent | Проверить каждый вход | Нарушение закрытой формы даёт invalid-input. Неизвестное имя допустимого типа даёт unknown-entry. |
| C2 | `CC-04` | Оба профиля, предмет и рецепт iron-plate, две записи water-barrel | Проверить четыре Channel по одному | Предмет плиты доступен, рецепт плиты даёт unsupported-signal. Обе бочки допустимы с исходным типом и одним именем. |
| C2 | `CC-05` | Space-age, типы asteroid-chunk и item с именем metallic-asteroid-chunk. Далее virtual/signal-each, item/item-unknown и virtual/signal-any-quality | Проверить пять Channel | Принят только item/metallic-asteroid-chunk. Остальные известные записи дают unsupported-signal. Никакой замены типа. |
| C2 | `CC-06` | Открытые профили и независимые множества разрешённых ключей | Сравнить множество и длину Facts.signals, проверить каналы через validateSignal | Ровно 567 и 693 уникальных пар. Совпадает каждый ключ. Для каждого исходного ID с normal ожидать успех при наличии в эталоне и unsupported-signal иначе. Для space-location/nauvis проверить отказ в base и успех в space-age. Лишний ключ при равном числе записей ломает сравнение. |
| C3 | `CC-07` | Профили с одним и пятью качествами | Получить getEngineData, выполнить structuredClone | Поля profile, version, qualities и signals исчерпывают DTO. Результат копируется без потери данных. Сигналы не размножены по качествам. У item/water-barrel stackSize=10 и weight=10000, у recipe/water-barrel нет обоих. |
| C3 | `CC-08` | item/iron-plate и virtual/signal-A в полученных Facts | Проверить собственные поля. Попытаться изменить непосредственно в value первого getEngineData вложенные поля сигнала и Grade, очистить signals, запросить данные снова | Плита сохраняет stackSize=100 без weight, у A нет обоих свойств. Чтение из каталога не изменилось. |

## До реализации

Вместе с новым файлом внести его точный путь `test/module/catalog/channels.test.mjs` в независимый список EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`. Сохранить все ранее назначенные пути и сортировку итогового списка. Не строить ожидание по обнаруженным тестам, не добавлять будущие файлы. Проверить, что отсутствие нового пути при прежнем списке обнаруживается сравнением. Изменение этого общего входа учитывать по [правилам версии эпика](../0000-catalog.md#версии-проверок).

Отдельный тест `CC-00` проверяет только исходные условия. Прочитать оба *-paths.json и проверить конкретные строки для предмета-плиты и обеих бочек. Записи recipe/iron-plate среди каналов нет. В копии путей заменить prototypeId рецепта бочки на ID предмета и подтвердить расхождение с gameType/gameName и нарушение уникальности ID. Загружать будущий модуль внутри поведенческих тестов, чтобы этот контроль работал до появления реализации. Проверка `test-controls` требует один успешный тест.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs --name CC-00
```

Запустить также `cases` ниже. По каждому ID отделить отсутствие входа от фактического нарушения ожидания после подключения. Зафиксировать RED отдельно от контроля. Проверить, что подмена одного ожидаемого значения обнаруживается, восстановить правильное ожидание до ревью. Ошибку раннера или пустой запуск не принимать. Материалы — `media/0100/`.

## Обязательные проверки для итогового GREEN

- `cases` — весь файл, включая CC-00 и CC-01, CC-02, CC-03, CC-04, CC-05, CC-06, CC-07, CC-08. Всего 9 тестов без пропусков.
- `regression` — предыдущие файлы целиком, включая контроли. Сверить имена по их утверждённым планам.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/catalog/channels.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs
```

- `architecture` — файл архитектуры целиком, включая пустой корень, политику V2 и контрпримеры. На реальном дереве сверить все появившиеся модули.
- `registry` — ровно RUN-F4 с сохранёнными независимыми проверками состава и реальным малым прогоном.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] Проверены данные, пройден CC-00, представлены исходные результаты всех поведенческих проверок.
- [x] Для C1–C3 проверены конкретные выходы и отказы, состав выборки соответствует плану. Продуктовые файлы не изменены.
