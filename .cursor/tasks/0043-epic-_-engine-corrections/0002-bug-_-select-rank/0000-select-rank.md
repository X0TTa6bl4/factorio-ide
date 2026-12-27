---
type: bug
status: planned
priority: high
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/analyzer, src/project, .cursor/docs/v2/factorio/selector.md, .cursor/docs/v2/modules/engine/circuit.md, .cursor/docs/v2/testing/cases.md
tests: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-engine-corrections.md
predecessor: ../0001-bug-_-each-wires/0000-each-wires.md
created: 2026-12-27
updated: 2026-12-27
---

# 0043/0002. Применять сравнение ранга к единственному сигналу SELECT

## Наследуемый контекст

- [Воспроизведение](#шаги-воспроизведения)
- [Контракт](#контракт)
- [Критерии](#критерии-приёмки)
- [Проверка](#проверка)

## Шаги воспроизведения

Q39. В [selectRank](../../../../src/engine/selector.js) единственный канал сразу проходит при любом ненулевом индексе. В [KS-02](../../../../test/contract/engine/selector.test.mjs) это закреплено для 7.

1. В base подать ровно A=100. Выбрать SELECT, порядок DESC, сравнение EQ.
2. Выполнить по одному шагу в независимых схемах с индексами 0 и 1.
3. Текущая ветвь выдаёт A=100 в обеих. Владелец дважды проверил в игре, что при 0 проходит A=100, при 1 выход пуст.

## Контракт

Применять общее сравнение позиции с индексом и при одном входе. Ранг единственного сигнала равен 0. При EQ вне диапазона выход пуст. При других операторах результат даёт именно сравнение ранга. Не отсекать весь диапазон заранее. Наблюдение владельца для EQ 0 и 1 приоритетно при расхождении с [Wiki](https://wiki.factorio.com/Selector_combinator#Function). Остальные примеры следуют [ENG-016](../../../docs/v2/modules/engine/circuit.md#eng-016) и правилам рангов V2. Порядок равных значений, набор входов и другие операции не менять.

## Критерии приёмки

- [ ] C1. EQ выбирает только существующий ранг с постоянным или сигнальным индексом. SR43-01, SR43-03, KS-02.
- [ ] C2. Все сравнения применяются к рангу 0. Сохранены пустой вход, обычная сортировка и обработка равенства значений. SR43-02, KS-01, KS-02.
- [ ] C3. В конфигурации смена индекса меняет видимый выход. SR43-04.

## План

- [ ] [0100. Проверки SR43](./0100-tests.md)
- [ ] [0200. Применять сравнение ранга к единственному сигналу SELECT](./0200-select-rank.md)

## Проверка

Вход — принятая [предыдущая задача](../0001-bug-_-each-wires/0000-each-wires.md). Написать и запустить [все кейсы](./0100-tests.md#сценарии). На 0200 и для корня обязательна [полная выборка задачи](./0100-tests.md#обязательные-проверки-для-итогового-green). Критерии C1–C3 относятся к одному исправлению. Логи по ID и решения хранить в `media/0000/`.
