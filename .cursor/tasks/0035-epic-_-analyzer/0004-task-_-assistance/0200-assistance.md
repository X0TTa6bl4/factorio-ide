---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/module/analyzer/assistance.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, test/fixtures/engine-events, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-assistance.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-27
---

# 0200. Вернуть актуальное локальное решение

[Контракт](./0000-assistance.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После [0003](../0003-task-_-program/0000-program.md) и приёмки TESTS добавить методы в `src/analyzer/`. Использовать действующую грамматику и подтверждённые данные редактора. Не выполнять замену за пользователя и не вводить параллельный справочник полей.

## Критерии приёмки

- [x] C1. AH-01–06 показывают содержимое предложения и фактическую замену.
- [x] C2. AH-07–10 сохраняют суффикс и границы.
- [x] C3. AH-11–14 подтверждают неизменность смысла и отказ при синтаксической ошибке.

## Проверка

Выполнить cases AH-00–14, regression, architecture и registry. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.

## Контекст шага

- [Тест-кейсы](./0100-tests.md#тест-кейсы)
- [До реализации](./0100-tests.md#до-реализации)
- [Итоговый GREEN](./0100-tests.md#итоговый-green)
