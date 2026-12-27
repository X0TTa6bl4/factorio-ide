---
type: subtask
status: planned
priority: high
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/analyzer, src/project, .cursor/docs/v2/factorio/selector.md, .cursor/docs/v2/modules/engine/circuit.md, .cursor/docs/v2/testing/cases.md, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-time-origin.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0200. IMPLEMENTATION — Начинать TIME с нулевого тика симуляции

## Контекст шага

- [Сценарии](./0100-tests.md#сценарии)
- [Итоговый GREEN](./0100-tests.md#обязательные-проверки-для-итогового-green)

## Результат и границы

После допуска [0100](./0100-tests.md) на согласованной версии выполнить [контракт](./0000-time-origin.md#контракт). Согласовать проверку начала в Circuit и Analyzer, расчёт TIME в Selector и доступность без world. Удалить устаревшее ожидание обязательного мира в ENG-016 и E07. Уточнить в справке Selector отсчёт и фазу публикации как решения V2. Проверить все выходные поля, повторы вызова и отсутствие изменений в RANDOM. Завершить совместной проверкой четырёх маршрутов эпика.

## Критерии приёмки

- [ ] C1. Выполнены все [критерии задачи](./0000-time-origin.md#критерии-приёмки), включая проверку через Analyzer.
- [ ] C2. [Четыре проверки](./0100-tests.md#обязательные-проверки-для-итогового-green) прошли на общей версии без смены принятых тестов 0100. Журналы и фактические результаты по ID сохранены в `media/0200/`.
