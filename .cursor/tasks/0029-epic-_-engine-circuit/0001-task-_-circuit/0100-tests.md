---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/engine/circuit.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js
parent: ./0000-circuit.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Проверить Definition и собрать неизменяемую топологию

[Контракт](./0000-circuit.md) · [Правила тестирования](../../../skills/testing-ru/SKILL.md)

## Тест-кейсы

Написать в `test/module/engine/circuit.test.mjs` (модуль). ID в таблице — полное имя отдельного статического test. Варианты одной строки проверять отдельно на свежем входе. Подготовить данные, выполнить действие, сверить непосредственно наблюдаемый результат. Не реализовывать проверяемую логику в тесте.

Исходное состояние — [цепочка A → B → C](../0000-engine-circuit.md#контрольная-схема) и фактические base Facts из [0028](../../0028-epic-_-catalog/0000-catalog.md). Один раз собрать исходную схему успешно. Для каждой отрицательной проверки брать отдельную изменённую копию исходного входа. Проверять отсутствие нового Circuit, точный код, исходный ID и прежние связи на сохранённом успешном экземпляре.

| Критерий | Имя | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `EC-01` | Контрольная схема в обоих профилях | Собрать, прочитать n1 и mul до запуска | Получены n1/red, mul с input=[n1], output=[n2], operation=MUL, leftOperand.source=[red]. Никаких тиков для чтения не требуется. |
| C1 | `EC-02` | У Definition отдельно заменить version на other или profile на space-age при базе base. Затем в копии Facts изменить только version | Собрать с исходной второй стороной | Расхождение версии даёт unsupported-version, несовпадение профиля — invalid-input. Исходная пара по-прежнему собирается. |
| C1 | `EC-03` | По одному добавить копию n1 в конец networks, повторить ID src у mul, заменить ID устройства на число или пустую строку, удалить schemeId или подставить не-UUID | Собрать каждую схему | Повтор внутри категории даёт duplicate-id, неверная форма ID — invalid-input. Равный ID сети и устройства при согласованных ссылках допустим в разных категориях. |
| C1 | `EC-04` | Сначала собрать вариант с item/iron-plate normal=10 вместо A у src. Затем заменить только тип этого сигнала на recipe. В отдельных исходных копиях Facts продублировать пару каналов, дать weight=0 или stackSize=0 | Собрать с допустимым предметом и каждым дефектом отдельно | Предмет принят. Пары рецепта нет в разрешённых Facts, отказ unknown-id. Повтор пары — duplicate-id, нулевые свойства — invalid-input без исправления. |
| C2 | `EC-05` | Только src.output[0] заменить на missing. Отдельно добавить в конец ещё один Constant (id=guard, enabled=true, пустые input и signals, output=[n3]), собрать, затем удалить output только у add | Собрать и сверить JSON Pointer | unknown-id у /devices/0/output/0, затем invalid-input у /devices/2/output. Поздняя ошибка не публикует частичную схему. |
| C2 | `EC-06` | Добавить второй выход src на n2. Отдельно использовать дважды n1, пару n1/n3, непустой input у src, color=blue или новую сеть без подключения | Собрать каждый вариант | Красный и зелёный выходы вместе допустимы. Каждый из пяти неверных вариантов даёт invalid-input. Отдельная сеть с единственной регистрацией через input допустима. |
| C2 | `EC-07` | В первом Count подставить −2147483648, 2147483647, затем значения на единицу вне границ, 0.5, строку "10", NaN, Infinity | Собрать по одному варианту | Граничные i32 приняты без округления. Каждый прочий вариант отклонён с invalid-input. |
| C2 | `EC-08` | У mul по одному применить ADD, повтор red, неизвестный цвет, source у числового операнда, пропуск quality, неизвестное поле. У src добавить sections к signals, пропустить enabled, подставить each вместо Channel | Вызвать сборку. Отдельно проверить допустимую пустую маску и корректную форму mul с SUB вместо MUL | Все девять нарушений дают invalid-input. Пустой source разрешён и не превращается в оба цвета. До расширения в 0030 допустимая форма SUB получает явный unsupported-case, без фиктивного нуля. |
| C2 | `EC-09` | Изменить только качество A на rare у источника. Затем отдельно заменить тип устройства на lamp | Собрать с base и space-age, для lamp использовать base | rare запрещено в base с unsupported-quality и разрешено в space-age. Неизвестный тип lamp даёт invalid-input. |
| C3 | `EC-10` | В контрольной схеме и отдельной [петле](../0000-engine-circuit.md#петля-и-изменение-вкладов) | Запросить getConnections для n2 и R | Для n2 сначала mul/out, затем add/in. Для R ровно одна строка X с directions=[in,out], остальные читатели идут в порядке объявления. В каждой строке верный networkId. |
| C3 | `EC-11` | Три сети и три устройства, диапазоны (0,1), (1,2), (3,1) | Запросить getNetworks и getCombinators. Отдельно неизвестный ID, offset=−1 или limit=0 | ID в массивах Net и Device по порядку [n1], [n2,n3], [] и [src], [mul,add], []. Неизвестный ID в запросе даёт unknown-id, неверные границы — invalid-input. |
| C3 | `EC-12` | Сохранённый Circuit, изменяемая копия входов и полученных сведений | После сборки попытаться изменить исходные output, signal и Facts, а также выданные directions и список сетей | Независимое чтение подтверждает прежние n1, n2, n3, A, порты и направления. Удаление данных клиентом не повреждает результат. |

## До реализации

Вместе с новым файлом внести его точный путь `test/module/engine/circuit.test.mjs` в независимый список EXPECTED_CLEANED_SUITE в `test/fixtures/runner-acceptance/expected-cleaned-suite.mjs`. Сохранить все ранее назначенные пути и сортировку итогового списка. Не строить ожидание по обнаруженным тестам, не добавлять будущие файлы. Проверить, что отсутствие нового пути при прежнем списке обнаруживается сравнением. Изменение этого общего входа учитывать по [правилам версии эпика](../0000-engine-circuit.md#версии-проверок).

Отдельный тест `EC-00` проверяет только исходные условия. Без Engine открыть оба профиля через Catalog.open, получить реальные Facts. Убедиться, что A, B, C есть и recipe/iron-plate отсутствует. Доказать различие двух water-barrel. Загружать будущий модуль внутри поведенческих тестов, чтобы этот контроль работал до появления реализации. Проверка `test-controls` требует один успешный тест.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/engine/circuit.test.mjs --name EC-00
```

Запустить также `cases` ниже. По каждому ID отделить отсутствие входа от фактического нарушения ожидания после подключения. Зафиксировать RED отдельно от контроля. Проверить, что подмена одного ожидаемого значения обнаруживается, восстановить правильное ожидание до ревью. Ошибку раннера или пустой запуск не принимать. Материалы — `media/0100/`.

## Обязательные проверки для итогового GREEN

- `cases` — весь файл, включая EC-00 и EC-01, EC-02, EC-03, EC-04, EC-05, EC-06, EC-07, EC-08, EC-09, EC-10, EC-11, EC-12. Всего 13 тестов без пропусков.
- `regression` — предыдущие файлы целиком, включая контроли. Сверить имена по их утверждённым планам.

```sh
./dev/f-logic --timeout 180 test:select --file test/module/engine/circuit.test.mjs
./dev/f-logic --timeout 600 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs
```

- `architecture` — файл архитектуры целиком, включая пустой корень, политику V2 и контрпримеры. На реальном дереве сверить все появившиеся модули.
- `registry` — ровно RUN-F4 с сохранёнными независимыми проверками состава и реальным малым прогоном.

```sh
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] Проверены данные, пройден EC-00, представлены исходные результаты всех поведенческих проверок.
- [x] Для C1–C3 проверены конкретные выходы и отказы, состав выборки соответствует плану. Продуктовые файлы не изменены.
