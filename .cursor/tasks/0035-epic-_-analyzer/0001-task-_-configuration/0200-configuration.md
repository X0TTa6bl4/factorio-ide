---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression
files: src/analyzer, src/catalog, src/engine, src/project, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/configuration.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-configuration.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-27
---

# 0200. Собрать первую проверенную Definition

[Контракт](./0000-configuration.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS и подтверждения AC-00 реализовать [контракт](./0000-configuration.md#контракт) в `src/analyzer/`. Дать настоящий вход для дальнейшего разрешения областей. Не выпускать частичную схему.

## Критерии приёмки

- [x] C1. AC-01–05, 10–12 подтверждают форму и ошибки до запуска.
- [x] C2. AC-06–09 различают типы и допустимые значения.

## Проверка

Выполнить cases AC-00–12 и regression. Граф и registry обязательны в 0300. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.
