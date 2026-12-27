---
type: subtask
status: planned
priority: high
workflow: STANDARD
checks: test-controls
files: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-each-wires.md
created: 2026-12-27
updated: 2026-12-27
---

# 0100. TESTS — Копировать Each с независимо выбранного провода

[Контракт](./0000-each-wires.md#контракт) · [Порядок наблюдения](../0000-engine-corrections.md#наблюдение-результата)

## Сценарии

База — два Constant из [воспроизведения](./0000-each-wires.md#шаги-воспроизведения), отдельная сеть O. В `DC-07` перенести только строку «разные маски» в положительную проверку. При отсутствии общего ключа получить пустой выход. Остальные отказы сохранить. Новые примеры запускаются независимо друг от друга.

Для каждого нового ID использовать точное имя теста из таблицы. Последняя строка — интеграция через `test/contract/analyzer/configuration.test.mjs`, остальные — контракт Engine в `test/contract/engine/decider.test.mjs`. Существующие проверки менять только там, где заменено прежнее ожидание. Каждый вариант содержит подготовку, действие и проверку наблюдаемого результата.

| Критерий | ID | Подготовка и действие | Ожидаемый результат |
|---|---|---|---|
| C1 | EW43-01 | Красные A=500, B=200, C=50. Зелёные A=15, B=25, C=35, D=99. Каждый красный >100. В одной активной ветви менять источник копии. | Истина с зелёного → A=15, B=25. Только ложная с зелёного → C=35. Истина с обоих → A=515, B=225. Лишнего D нигде нет. Для зеркального варианта поменять местами цвета входов и настроек, сохранить числа. |
| C1 | EW43-02 | Каждый красный >0, копировать зелёный. Варианты R={A=3}, G={B=9}, затем G={A=−4}. В Space Age отдельно R={обычная железная плита=3}, G={редкая железная плита=9}. | Пусто, A=−4, пусто соответственно. Для R={A=3}, G={A=−3} и копирования с обоих пусто. Одинаковое имя при разных качествах не даёт совпадения. |
| C2 | EW43-03 | R={A=3}, сравнить каждый красный > B зелёного, копировать красный. B=2 и 4. Затем отдельная схема R={A=3}, каждый красный >0, копировать зелёный A от Arithmetic (красный A × 2 → зелёный A). Сделать два шага. | Для порога выход A=3 и пусто. В отдельной схеме зелёный A=6 появляется на t1, у Decider пусто на t1 и A=6 на t2 при неизменном красном. С фиксированным Each=5 вместо копии на t1 получить A=5. |
| C3 | EW43-04 | Передать в Analyzer пример ниже. Нажать один шаг через публичный API. | Сборка успешна. В r.out ровно A=15 и B=25 от Check, C отсутствует. На входах исходные количества. |

### Текст редактора

```text
Constant Stock(output:[r.stock],signals:[{signal:Signal.A,constant:500},{signal:Signal.B,constant:200},{signal:Signal.C,constant:50}])
Constant Orders(output:[g.orders],signals:[{signal:Signal.A,constant:15},{signal:Signal.B,constant:25},{signal:Signal.C,constant:35}])
Decider Check(input:[r.stock,g.orders],output:[r.out],conditions:[{leftOperand:{signal:Signal.each,source:[r]},operation:GT,rightOperand:{constant:100}}],whenTrue:[{signal:Signal.each,source:[g]}],whenFalse:[])
```

## До реализации

Контроль стенда `test-controls` должен пройти без исправления продукта.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/decider.test.mjs --name DC-00
```

Выполнить команду `cases` ниже до правки продукта. EW43-01 и EW43-04 должны показать отказ разных масок. Проверка точных чисел ловит перенос прежнего значения даже после снятия запрета. По каждому ID сохранить реальный результат и причину в `media/0100/`. Ошибка запуска, отсутствие тестов и падение соседнего сценария не подтверждают дефект.

## Обязательные проверки для итогового GREEN

Для 0200 и корня выполнить из корня проекта. В первых двух командах проверить каждый файл целиком, включая ранее добавленные сценарии 0043 на этой версии. Отдельно проверить границы модулей и состав реестра. Пустая выборка и пропуски недопустимы.

```sh
# cases
./dev/f-logic --timeout 600 test:select --file test/contract/engine/decider.test.mjs --file test/contract/analyzer/configuration.test.mjs
# regression
./dev/f-logic --timeout 600 test:select --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs
# architecture
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
# registry
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] C1. Все сценарии EW43 и изменённые прежние проверки выполнены на исходном продукте. Показано фактическое расхождение и сохранённые случаи.
- [ ] C2. Контроль DC-00 прошёл. ID, входы и команды перечислены в итоговом наборе. Производственный код на этом шаге не менялся.
