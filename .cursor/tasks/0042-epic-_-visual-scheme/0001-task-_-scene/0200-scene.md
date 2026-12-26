---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, test/contract/visual-scheme/scene.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/engine/circuit.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ./0000-scene.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0001/0200. Построить схему по принятому анализу

[Контракт](./0000-scene.md) · [Общий план TESTS](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход после принятия TESTS задачи 0042/0001. Собрать одну проекцию из реальных источников и проверить переходы по опубликованным адресам. Геометрию, сохранение и вызов пользовательского кода исключить из этой задачи.

## Критерии приёмки

- [ ] C1. Точные концы портов, область и идентичность сетей подтверждены на шаге 0200. Проверки VS-01, VS-02, VS-03.
- [ ] C2. Экземпляры событий, актуальные диапазоны и отказ при ошибке подтверждены на шаге 0200. Проверки VS-04, VS-05.

## Проверка

Обязательна [итоговая выборка](./0100-tests.md#итоговый-green) без отбора удобных вариантов. Приложить результаты VS-00, VS-01, VS-02, VS-03, VS-04, VS-05, обязательную регрессию и журналы команд для этой версии в `media/0200/implementation/`. При изменении проверки повторить приёмку затронутых тестов.
