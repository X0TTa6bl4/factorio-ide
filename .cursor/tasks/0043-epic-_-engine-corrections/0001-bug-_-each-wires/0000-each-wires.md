---
type: bug
status: planned
priority: high
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/analyzer, src/project, .cursor/docs/v2/factorio/decider.md, .cursor/docs/v2/factorio/meta-signals.md, .cursor/docs/v2/modules/engine/circuit.md, .cursor/docs/v2/testing/cases.md
tests: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-engine-corrections.md
created: 2026-12-27
updated: 2026-12-27
---

# 0043/0001. Копировать Each с независимо выбранного провода

## Наследуемый контекст

- [Воспроизведение](#шаги-воспроизведения)
- [Контракт](#контракт)
- [Критерии](#критерии-приёмки)
- [Проверка](#проверка)

## Шаги воспроизведения

Q35. В [decider.js](../../../../src/engine/decider.js) проверка `sameMask` отклоняет копирование Each с другого входа как `unsupported-case`. Простое снятие проверки оставит другую ошибку. В `produce` сейчас берётся количество из проверенного ряда. [DC-07](../../../../test/contract/engine/decider.test.mjs) требует старый отказ для разных масок.

1. В профиле base подать по красному проводу A=500, B=200, C=50, по зелёному A=15, B=25, C=35.
2. Условие «каждый красный больше 100», истинная ветвь копирует число с зелёного, ложная пуста.
3. Собрать Circuit и сделать один шаг. Должны остаться только A=15 и B=25. Отказ при сборке или A=500, B=200 воспроизводит дефект.

## Контракт

Для каждого присутствующего канала на проводах условия выбрать ветвь. При копировании Each прочитать **тот же полный ключ** на проводах, выбранных для выхода. Если ключа там нет или сумма 0, строки нет. Дополнительные каналы выходного источника не участвуют в отборе. Копирование обеих сетей использует обычную сумму Engine. Источники числового правого операнда выбираются независимо.

[Условия Decider](https://lua-api.factorio.com/latest/concepts/DeciderCombinatorCondition.html) · [Выбор сети для копирования](https://lua-api.factorio.com/latest/concepts/DeciderCombinatorOutput.html). Изменение касается проводов условия и копирования. Сохранять правила для нескольких Each в условиях, OR, фиксированных выходов, Anything, повторов и ошибочных портов.

## Критерии приёмки

- [ ] C1. Отбор по полному ключу и чтение количества с нужного провода в обеих ветвях. EW43-01, EW43-02.
- [ ] C2. Изменение только копируемой сети обновляет выход. Обычное сравнение и фиксированное количество сохранены. EW43-03, DC-03, DC-05, DC-07.
- [ ] C3. Настройка проходит от текста до двух вкладов. EW43-04.

## План

- [ ] [0100. Проверки EW43](./0100-tests.md)
- [ ] [0200. Копировать Each с независимо выбранного провода](./0200-each-wires.md)

## Проверка

Вход — [зависимости эпика](../0000-engine-corrections.md#границы). Написать и запустить [все кейсы](./0100-tests.md#сценарии). На 0200 и для корня обязательна [полная выборка задачи](./0100-tests.md#обязательные-проверки-для-итогового-green). Критерии C1–C3 относятся к одному исправлению. Логи по ID и решения хранить в `media/0000/`.
