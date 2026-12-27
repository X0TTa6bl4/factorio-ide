---
type: subtask
status: planned
priority: high
workflow: STANDARD
checks: test-controls
files: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-quality-transfer.md
created: 2026-12-27
updated: 2026-12-27
---

# 0100. TESTS — Выбирать лучшее качество источника и точный канал цели

[Контракт](./0000-quality-transfer.md#контракт) · [Порядок наблюдения](../0000-engine-corrections.md#наблюдение-результата)

## Сценарии

Профиль space-age. Каждая строка задаёт входы нового Constant или двух Constant для красного и зелёного. Цель по умолчанию — обычная медная плита. Переписать ожидания `KS-07` для A обычного=2 и редкого=5. При явном epic получаем A epic=2, при легендарном B и при двух B получаем A legendary=2. При обычном A=2 и редком A=−2 результат A legendary=2. Сохранить отсутствие A или B и добавить настоящее погашение одного ключа.

Для каждого нового ID использовать точное имя теста из таблицы. Последняя строка — интеграция через `test/contract/analyzer/configuration.test.mjs`, остальные — контракт Engine в `test/contract/engine/selector.test.mjs`. Существующие проверки менять только там, где заменено прежнее ожидание. Каждый вариант содержит подготовку, действие и проверку наблюдаемого результата.

| Критерий | ID | Подготовка и действие | Ожидаемый результат |
|---|---|---|---|
| C1 | QT43-01 | Медь обычная=200 и редкая=7. Явное epic, выбирать цель поочерёдно обычную, редкую и отсутствующую uncommon. Затем только обычная=−3 и явное normal. | Только медь epic=200, затем epic=7, затем пусто. В последнем опыте обычная медь=−3. Суммы 207 нет. |
| C2 | QT43-02 | Обычная медь=200. Железо обычное=100, редкое=50, эпическое=20 и легендарное=10. Источник железо. Повторить в обратном порядке, затем без легендарного. | Сначала только легендарная медь=200 в обоих порядках, затем эпическая медь=200. Проверить нормальное завершение. Уровни брать из Facts с пропуском уровня 4. |
| C1, C2 | QT43-03 | Железо редкое и легендарное, обычной меди нет, есть редкая медь=7. Затем только обычная медь=5 без железа. Затем R={медь=5, железо rare=2, железо legendary=1}, G={железо legendary=−1}. Затем добавить на G медь=−5. | Пусто дважды без ошибки. При погашении лучшего источника только редкая медь=5. При погашении точной цели пусто. Для явного epic при том же погашении тоже пусто. |
| C2 | QT43-04 | Источник железо, цель обычное железо. Подать только редкое железо=4, затем в новом прогоне добавить обычное железо=9. | Сначала пусто, затем только редкое железо=9. Не выдавать 13. Проверить отдельно от примера с разными предметами. |
| C3 | QT43-05 | Открыть код ниже. Затем заменить только source на {quality:epic} и повторить на свежем анализе. | В g.out только легендарная медь=200 от Transfer. После изменения только эпическая медь=200. Не должно быть ошибки шага. |

### Текст редактора

```text
Constant Src(output:[r.a],signals:[{signal:Item.ironPlate.rare,constant:50},{signal:Item.ironPlate.legendary,constant:10},{signal:Item.copperPlate,constant:200},{signal:Item.copperPlate.rare,constant:7}])
Selector Transfer(input:[r.a],output:[g.out],operation:QUALITY_TRANSFER,source:{signal:Item.ironPlate},destination:Item.copperPlate)
```

## До реализации

Контроль стенда `test-controls` должен пройти без исправления продукта.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/selector.test.mjs --name KS-00
```

Выполнить команду `cases` ниже до правки продукта. QT43-01 отдельно доказывает ложную сумму, QT43-02 — ошибку шага. Одной проверки без цели недостаточно. Проверить оба порядка строк до реализации, даже если KS-07 уже красный. По каждому ID сохранить реальный результат и причину в `media/0100/`. Ошибка запуска, отсутствие тестов и падение соседнего сценария не подтверждают дефект.

## Обязательные проверки для итогового GREEN

Для 0200 и корня выполнить из корня проекта. В первых двух командах проверить каждый файл целиком, включая ранее добавленные сценарии 0043 на этой версии. Отдельно проверить границы модулей и состав реестра. Пустая выборка и пропуски недопустимы.

```sh
# cases
./dev/f-logic --timeout 600 test:select --file test/contract/engine/selector.test.mjs --file test/contract/analyzer/configuration.test.mjs
# regression
./dev/f-logic --timeout 600 test:select --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/random-time.test.mjs
# architecture
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
# registry
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] C1. Все сценарии QT43 и изменённые прежние проверки выполнены на исходном продукте. Показано фактическое расхождение и сохранённые случаи.
- [ ] C2. Контроль KS-00 прошёл. ID, входы и команды перечислены в итоговом наборе. Производственный код на этом шаге не менялся.
