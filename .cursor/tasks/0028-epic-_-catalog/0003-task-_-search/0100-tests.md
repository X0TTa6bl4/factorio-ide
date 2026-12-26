---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/catalog/search.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-search.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Подключить публичный Catalog и поиск по игровым группам

[Контракт](./0000-search.md) · [Правила тестирования](../../../skills/testing-ru/SKILL.md)

## Тест-кейсы

Написать в `test/contract/catalog/search.test.mjs` (контракт). ID в таблице — полное имя отдельного статического test. Варианты одной строки проверять отдельно на свежем входе. Подготовить данные, выполнить действие, сверить непосредственно наблюдаемый результат. Не реализовывать проверяемую логику в тесте.

В CS-01–CS-10 использовать await Catalog.open(profile, load). Для поиска брать offset=0 и limit=10 при отсутствии специального указания. Страницы сверять в исходном порядке. Никаких фильтров, сортировки или нормализации в тесте после вызова продукта. Для полного набора сверить длину и множество отдельно по индексу путей.

| Критерий | Имя | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `CS-01` | Открыть сначала base, затем space-age, затем вызвать отказ загрузчика | Проверить profile, version, getById, validateSignal, getEngineData и повторить после ошибки | Первый профиль сохраняет 567, второй 693 канала. После catalog-load-failed оба прежних экземпляра отвечают. Ни один не требует чужого профиля. |
| C1 | `CS-02` | base, запрос ironPlate с type=item, затем type=recipe | Сопоставить выдачу и прямое разрешение | Предмет плиты есть только в выдаче item. Для recipe ключ ironPlate даёт справочную запись, в выдаче её нет, попытка использовать даёт unsupported-signal. |
| C1 | `CS-03` | Оба профиля, точный water-barrel по каждому типу. Отдельно space-age с metallic-asteroid-chunk | Запросить поиск, проверить обе пары в Facts | Для item есть item/water-barrel, для recipe по порядку recipe/water-barrel и recipe/empty-water-barrel (совпадение подстроки). В Facts присутствуют обе одноимённые записи water-barrel с разными типами. Для астероида среди двух одноимённых ID доступен только item. |
| C2 | `CS-04` | base, тип item, группа raw-material | Запросить ironPlate, IRON-PLATE, ЖЕЛЕЗНАЯ ПЛИТА и Iron plate | Для каждого запроса total=1, первый ID item/iron-plate. У строки ключ ironPlate с исходным регистром. |
| C2 | `CS-05` | Копия base, у item/iron-plate, item/copper-plate и item/steel-plate заменить только русские подписи на «абв игла», «игла», «игла справа» соответственно | Запросить ИГЛА, затем повторить в той же группе с одинаковыми подписями «игла» у трёх и order железной плиты у первых двух | Первый порядок copper, steel, iron по рангу. При равном ранге и order у первых двух — copper, iron, steel по ID и игровому порядку. |
| C2 | `CS-06` | Пустой запрос к base, type=item, group=raw-material | Взять страницы (0,2), (2,1), (8,1), (9,1) | total=8 на каждой. Первая iron-plate, copper-plate, вторая steel-plate. Две последние пусты. Порядок исходных данных в тесте не менять. |
| C2 | `CS-07` | Пустой запрос без фильтров в каждом профиле, limit=3000 | Сверить total, длину и множество ID (paths channel=true), отдельно запросить signal-each; по Q13 проверить пять grade quality в space-age и их отсутствие в base | 567 и 693, состав как CC-06 (ordinary&&channel). Meta, технические, recipe/iron-plate, quality/quality-unknown и virtual/signal-any-quality отсутствуют. В space-age в выдаче все пять quality/normal…legendary; в base их нет. В space-age последние пять entity — entity-ghost, item-on-ground, item-request-proxy, tile-ghost, wube-logo-space-platform. |
| C3 | `CS-08` | base, затем space-age | Вызвать groups(), groups("intermediate-products"), применить обе ступени фильтра к железной плите | В корне есть intermediate-products, внутри raw-material с order=c без дублей. В base groups("enemies") даёт подгруппу enemies с order=a и label=enemies при одноимённой группе с order=h. Ветви без допустимых записей отсутствуют. Обе ступени находят плиту. В space-age entity/wube-logo-space-platform находится при поиске без группы. |
| C3 | `CS-09` | Обычный запрос и независимые замены offset на −1, 0.5 или MAX_SAFE_INTEGER+1, limit на 0, −1, 1.5 или строку "1" | Вызвать search. Отдельно взять offset=MAX_SAFE_INTEGER, limit=1 | Для неверных полей invalid-input, на допустимой верхней границе пустая страница с исходным total. |
| C3 | `CS-10` | base, ответ search по water-barrel, сохранён ID item/water-barrel | Попытаться изменить labels у предмета и очистить выдачу. Повторить запрос и getByKey | Доступны item/water-barrel, recipe/water-barrel и recipe/empty-water-barrel. У предмета тип, подпись «Вода (бочка)» и ключ waterBarrel сохранены. |

## До реализации

Вместе с новым файлом внести его точный путь `test/contract/catalog/search.test.mjs` в независимый список EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`. Сохранить все ранее назначенные пути и сортировку итогового списка. Не строить ожидание по обнаруженным тестам, не добавлять будущие файлы. Проверить, что отсутствие нового пути при прежнем списке обнаруживается сравнением. Изменение этого общего входа учитывать по [правилам версии эпика](../0000-catalog.md#версии-проверок).

Отдельный тест `CS-00` проверяет только исходные условия. На base проверить в данных три фактические строки типа item из raw-material (iron-plate, copper-plate, steel-plate), их порядок по prototypeOrder и две различные записи water-barrel. Проверить, что вход для поиска «ЖЕЛЕЗНАЯ ПЛИТА» содержит именно кириллицу. Загружать будущий модуль внутри поведенческих тестов, чтобы этот контроль работал до появления реализации. Проверка `test-controls` требует один успешный тест.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/catalog/search.test.mjs --name CS-00
```

Запустить также `cases` ниже. По каждому ID отделить отсутствие входа от фактического нарушения ожидания после подключения. Зафиксировать RED отдельно от контроля. Проверить, что подмена одного ожидаемого значения обнаруживается, восстановить правильное ожидание до ревью. Ошибку раннера или пустой запуск не принимать. Материалы — `media/0100/`.

## Обязательные проверки для итогового GREEN

- `cases` — весь файл, включая CS-00 и CS-01, CS-02, CS-03, CS-04, CS-05, CS-06, CS-07, CS-08, CS-09, CS-10. Всего 11 тестов без пропусков.
- `regression` — предыдущие файлы целиком, включая контроли. Сверить имена по их утверждённым планам.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/catalog/search.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs
```

- `architecture` — файл архитектуры целиком, включая пустой корень, политику V2 и контрпримеры. На реальном дереве сверить все появившиеся модули.
- `registry` — ровно RUN-F4 с сохранёнными независимыми проверками состава и реальным малым прогоном.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] Проверены данные, пройден CS-00, представлены исходные результаты всех поведенческих проверок.
- [x] Для C1–C3 проверены конкретные выходы и отказы, состав выборки соответствует плану. Продуктовые файлы не изменены.
