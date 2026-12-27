---
type: subtask
status: planned
priority: high
workflow: STANDARD
checks: test-controls
files: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-time-origin.md
created: 2026-12-27
updated: 2026-12-27
---

# 0100. TESTS — Начинать TIME с нулевого тика симуляции

[Контракт](./0000-time-origin.md#контракт) · [Порядок наблюдения](../0000-engine-corrections.md#наблюдение-результата)

## Сценарии

База — Selector без входов на сети O с gameTick=A, dayTick=B, dayLength=C. Убрать неявное origin=5 в тестовом конструкторе. Исправить KT-06 и KT-07, сохранив варианты с одним выходом, повтором канала, отсутствием всех выходов, нулевой длиной, отрицательным origin и атомарным отказом. Номер после t обозначает завершённый шаг, в квадратных скобках приведены чтения A, B, C. Нули проверять также по отсутствию вклада.

Для каждого нового ID использовать точное имя теста из таблицы. Последняя строка — интеграция через `test/contract/analyzer/configuration.test.mjs`, остальные — контракт Engine в `test/contract/engine/random-time.test.mjs`. Существующие проверки менять только там, где заменено прежнее ожидание. Каждый вариант содержит подготовку, действие и проверку наблюдаемого результата.

| Критерий | ID | Подготовка и действие | Ожидаемый результат |
|---|---|---|---|
| C1 | TM43-01 | Без world проверить t0, три одиночных шага и новый прогон того же Circuit. Отдельно оставить только gameTick. | t0 пусто. Затем [0,0,25000], [1,1,25000], [2,2,25000]. В новом прогоне t0 и первый шаг совпадают с исходными. При одном gameTick после первого шага пусто, после второго A=1. |
| C1 | TM43-02 | origin=0, dayLength=2. Три шага по одному, затем в новом прогоне step(3). Проверить также длину 1. | При длине 2 последовательно [0,0,2], [1,1,2], [2,0,2]. Пакет даёт тот же t3, completed=3. При длине 1 на t3 [2,0,1]. Время прогона продолжает расти при переходе суток. |
| C2 | TM43-03 | Прямой Engine. От корректного world менять одно поле. origin=−1, 1, 5. Длина 0, −1, 1.5, 9007199254740992. Отдельно оставить dayTick с длиной 9007199254740991. | invalid-input с /world/origin либо /world/dayLength соответственно. Для максимальной безопасной длины без выдачи длины второй шаг даёт B=1. Удаление world целиком разрешено. Повтор канала отвергнуть по /devices/0/dayTick. |
| C2 | TM43-04 | Длины 2147483647 и 2147483648 с выдачей C. В схему со второй длиной добавить независимый Arithmetic 2×3 на другой выход. Проверить до и после шага. Для самого счётчика см. отдельную проверку границы ниже. | Первая длина выходит в C на t1. Вторая даёт stop=error, completed=0, тик остаётся 0, прежние выходы и вклады неизменны, 6 не опубликовано. С тем же N без C шаг успешен. |
| C3 | TM43-05 | TM43-05 через пример ниже и обычный createAnalyzer({catalog}). Повторить с явным origin=0, dayLength=2. Проверить создание анализатора с origin=1 или dayLength=0 по отдельности. | Действительный анализ и те же t1–t3, что в TM43-01 и TM43-02. Каждый некорректный вариант даёт invalid-input до анализа. Сравнить повторный запуск из той же definition с первым без переноса системного времени. |

Для TM43-04 дополнительно вызвать настоящий вычислитель TIME на границе в изолированной проверке модуля. На текущем коде доступен `selectorForm([]).variants`, найти TIME, подготовить реальный план через `prepare` с Facts и нулевым origin. В `select` дать пустой список входов и чтение tick=2147483647, затем 2147483648. В первом случае с одним A проверить значение 2147483647, во втором отказ `null` с A и с одним B. Не менять run действующей симуляции, не копировать формулу в тест. Атомарность отдельно подтверждает отказ из публичного шага.

### Текст редактора

```text
Selector Clock(output:[g.out],operation:TIME,gameTick:Signal.A,dayTick:Signal.B,dayLength:Signal.C)
```

## До реализации

Контроль стенда `test-controls` должен пройти без исправления продукта.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/random-time.test.mjs --name KT-00
```

Выполнить команду `cases` ниже до правки продукта. При отсутствии world должны упасть TM43-01 и маршрут TM43-05. При положительном origin должен упасть контроль отказа TM43-03. Задержку результата подтвердить по первым трём границам, чтобы увидеть сдвиг на один тик. По каждому ID сохранить реальный результат и причину в `media/0100/`. Ошибка запуска, отсутствие тестов и падение соседнего сценария не подтверждают дефект.

## Обязательные проверки для итогового GREEN

Для 0200 и корня выполнить из корня проекта. В первых двух командах проверить каждый файл целиком, включая ранее добавленные сценарии 0043 на этой версии. Отдельно проверить границы модулей и состав реестра. Пустая выборка и пропуски недопустимы.

```sh
# cases
./dev/f-logic --timeout 600 test:select --file test/contract/engine/random-time.test.mjs --file test/contract/analyzer/configuration.test.mjs
# regression
./dev/f-logic --timeout 600 test:select --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs
# architecture
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
# registry
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] C1. Все сценарии TM43 и изменённые прежние проверки выполнены на исходном продукте. Показано фактическое расхождение и сохранённые случаи.
- [ ] C2. Контроль KT-00 прошёл. ID, входы и команды перечислены в итоговом наборе. Производственный код на этом шаге не менялся.
