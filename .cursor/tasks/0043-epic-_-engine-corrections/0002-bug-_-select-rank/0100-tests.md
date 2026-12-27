---
type: subtask
status: planned
priority: high
workflow: STANDARD
checks: test-controls
files: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-select-rank.md
created: 2026-12-27
updated: 2026-12-27
---

# 0100. TESTS — Применять сравнение ранга к единственному сигналу SELECT

[Контракт](./0000-select-rank.md#контракт) · [Порядок наблюдения](../0000-engine-corrections.md#наблюдение-результата)

## Сценарии

База — Constant на красном проводе, отдельный Selector и пустая выходная сеть. В `KS-02` у случая «один канал», A=10, индекс 7 изменить ожидание на пустое. Сохранить остальные строки и случай равных значений.

Для каждого нового ID использовать точное имя теста из таблицы. Последняя строка — интеграция через `test/contract/analyzer/configuration.test.mjs`, остальные — контракт Engine в `test/contract/engine/selector.test.mjs`. Существующие проверки менять только там, где заменено прежнее ожидание. Каждый вариант содержит подготовку, действие и проверку наблюдаемого результата.

| Критерий | ID | Подготовка и действие | Ожидаемый результат |
|---|---|---|---|
| C1 | SR43-01 | A=100. EQ, отдельно ASC и DESC. Индексы −2147483648, −1, 0, 1, 7, 2147483647. | Только при 0 ровно A=100. При каждом другом индексе пусто. На пустом входе с индексом 0 также пусто. |
| C2 | SR43-02 | A=100, DESC. Для каждого индекса −1, 0, 1 проверить по отдельности EQ, NEQ, LT, LTE, GT, GTE. | Сигнал проходит при −1 только для NEQ, GT, GTE. При 0 только для EQ, LTE, GTE. При 1 только для NEQ, LT, LTE. Все остальные выходы пустые. Прошедшее значение всегда 100. |
| C1 | SR43-03 | Индекс берётся из B, EQ. Сначала единственный A=100, B отсутствует. Затем единственный B=1, затем B=−1. | В первом случае отсутствующий B даёт индекс 0 и A=100. В двух последних единственный B задаёт индекс за пределами списка, оба выхода пусты. |
| C3 | SR43-04 | Выполнить пример ниже, заменить индекс 0 на 1, дождаться нового анализа и запустить новый прогон. | Первая схема после шага выдаёт A=100 от Pick, вторая после шага не выдаёт сигналов. Проверить отсутствие вклада Pick и ошибочного сохранения старого выхода. |

### Текст редактора

```text
Constant Src(output:[r.a],signals:[{signal:Signal.A,constant:100}])
Selector Pick(input:[r.a],output:[g.out],operation:SELECT,sort:DESC,compare:EQ,index:{constant:0})
```

## До реализации

Контроль стенда `test-controls` должен пройти без исправления продукта.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/selector.test.mjs --name KS-00
```

Выполнить команду `cases` ниже до правки продукта. SR43-01, SR43-02 и старый вход KS-02 с исправленным ожиданием выявляют безусловный пропуск A. Случай LT при 1 выявляет противоположную ошибку, когда все индексы вне диапазона отсекаются заранее. По каждому ID сохранить реальный результат и причину в `media/0100/`. Ошибка запуска, отсутствие тестов и падение соседнего сценария не подтверждают дефект.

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

- [ ] C1. Все сценарии SR43 и изменённые прежние проверки выполнены на исходном продукте. Показано фактическое расхождение и сохранённые случаи.
- [ ] C2. Контроль KS-00 прошёл. ID, входы и команды перечислены в итоговом наборе. Производственный код на этом шаге не менялся.
