---
type: bug
status: planned
priority: high
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/analyzer, src/project, .cursor/docs/v2/factorio/selector.md, .cursor/docs/v2/modules/engine/circuit.md, .cursor/docs/v2/testing/cases.md
tests: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-engine-corrections.md
predecessor: ../0002-bug-_-select-rank/0000-select-rank.md
created: 2026-12-27
updated: 2026-12-27
---

# 0043/0003. Выбирать лучшее качество источника и точный канал цели

## Наследуемый контекст

- [Воспроизведение](#шаги-воспроизведения)
- [Контракт](#контракт)
- [Критерии](#критерии-приёмки)
- [Проверка](#проверка)

## Шаги воспроизведения

Q40. [prepareTransfer и transferQuality](../../../../src/engine/selector.js) группируют цель по типу и имени без качества. Разные качества источника помечаются как ошибка шага. [KS-07](../../../../test/contract/engine/selector.test.mjs) ожидает и суммирование разных целей, и отказ.

1. Space Age. Подать обычную медь=200, редкую медь=7, редкое железо=50 и легендарное железо=10.
2. Выбрать перенос с железа на обычную медную плиту. Выполнить шаг. Вместо успешного результата текущая версия прерывает шаг.
3. Оставить только легендарное железо и те же два медных канала. Ошибочная сумма даёт 207 вместо 200.

## Контракт

Два режима [QUALITY_TRANSFER](https://wiki.factorio.com/Selector_combinator#Function). Цель `destination` выбирается по полному ключу type, name, quality. Берётся её собственное количество после объединения проводов. Отсутствующая или погасившаяся цель даёт пустой выход. Иные качества цели не добавляют количество.

1. При `source.quality` присвоить заданное качество.
2. При `source.signal` искать среди присутствующих каналов того же типа и имени наивысший уровень качества по Facts. Если их нет, выход пуст. Берётся только качество, величина источника на количество цели не влияет. [Пояснение разработчика Factorio](https://forums.factorio.com/viewtopic.php?t=128537) различает точную цель и лучшее качество источника.

Сверить отдельно две цели одного имени разных качеств и совпадение имён источника и цели на том же наборе сигналов. Это рабочие ожидания V2. Для игровой сверки записать версию, настройки, все входы и фактические выходы. Если сведений из игры недостаточно, оставить ограничение в Q40. При расхождении предъявить сценарий архитектору до смены ожидания. Режимы QUALITY_FILTER и QUALITY_SELECT, расширение цели до Each и правила доступности профилей вне изменения.

## Критерии приёмки

- [ ] C1. Фиксированное качество применяется к точному каналу, пустая цель даёт пустую сеть. QT43-01, QT43-03.
- [ ] C2. Выбор наивысшего уровня не зависит от порядка и численности, учитывает погашение и совпадение имён. QT43-02–04, KS-07.
- [ ] C3. Оба варианта работают из редактора в Space Age, ограничения base сохранены. QT43-05, KS-09, KS-10.

## План

- [ ] [0100. Проверки QT43](./0100-tests.md)
- [ ] [0200. Выбирать лучшее качество источника и точный канал цели](./0200-quality-transfer.md)

## Проверка

Вход — принятая [предыдущая задача](../0002-bug-_-select-rank/0000-select-rank.md). Написать и запустить [все кейсы](./0100-tests.md#сценарии). На 0200 и для корня обязательна [полная выборка задачи](./0100-tests.md#обязательные-проверки-для-итогового-green). Критерии C1–C3 относятся к одному исправлению. Логи по ID и решения хранить в `media/0000/`.
