---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/analyzer/program.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, test/fixtures/engine-events, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-program.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-27
---

# 0200. Подготовить нативный код и обратную карту без запуска

[Контракт](./0000-program.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS, [0002](../0002-task-_-topology/0000-topology.md) и AP-00 расширить `src/analyzer/`. Один статический разбор обеих ветвей, проверка всех доступов, подготовленная карта. Не создавать экземпляры событий и загрузчик.

## Критерии приёмки

- [x] C1. AP-01–05 и 13 подтверждают привязки и исходники.
- [x] C2. AP-06–11 подтверждают границы языка и запрет адресов.
- [x] C3. AP-12, 14 подтверждают учёт значимого изменения и отказ потребителя.

## Проверка

Выполнить cases AP-00–14, regression, architecture и registry. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.

## Контекст шага

- [Тест-кейсы](./0100-tests.md#тест-кейсы)
- [Сценарии AP-01–AP-14](./0100-tests.md#сценарии-ap-01ap-14)
- [До реализации](./0100-tests.md#до-реализации)
- [Итоговый GREEN](./0100-tests.md#итоговый-green)
