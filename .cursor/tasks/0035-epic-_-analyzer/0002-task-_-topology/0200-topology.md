---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/analyzer/configuration.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/analyzer/topology.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-topology.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-27
---

# 0200. Проверить идентичность и переходы

[Контракт](./0000-topology.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После [0001](../0001-task-_-configuration/0000-configuration.md) и приёмки TESTS завершить в `src/analyzer/` обработку подтверждённых изменений, разрешение обычных сетей, устойчивость ID и переходы по актуальной карте. Не создавать свою модель исполнения.

## Критерии приёмки

- [x] C1. AN-01–04, все пять состояний K05.
- [x] C2. AN-05–09, точный Source и преемственность.
- [x] C3. AN-10–12, отказ и восстановление на том же экземпляре.

## Проверка

Выполнить cases AN-00–12, regression, architecture и registry. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.

## Контекст шага

- [Тест-кейсы](./0100-tests.md#тест-кейсы)
- [Сценарии AN-01–AN-12](./0100-tests.md#сценарии-an-01an-12)
- [До реализации](./0100-tests.md#до-реализации)
- [Итоговый GREEN](./0100-tests.md#итоговый-green)
