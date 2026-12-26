---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, test/integration/visual-scheme/indication.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ./0000-indication.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0007/0200. Показывать собственный выход и свойства на выбранном тике

[Контракт](./0000-indication.md) · [Общий план TESTS](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход после принятия TESTS задачи 0042/0007. Связать выходы, снимок события и команды истории через SimulationWorker с моделью вида. Проверить выдачу вместе с текущими значениями и вкладами на реальном прогоне. В VIT-04 проверить индикацию одного тика при раздельной и объединённой доставке.

## Критерии приёмки

- [ ] C1. Выходы конкретных устройств при неизменной и изменённой сумме подтверждены на шаге 0200. Проверки VIT-01, VIT-02, VIT-03.
- [ ] C2. Вспышка на один тик в Play, поля, сброс и ошибки подтверждены на шаге 0200. Проверки VIT-04, VIT-05, VIT-06.

## Проверка

Обязательна [итоговая выборка](./0100-tests.md#итоговый-green) без отбора удобных вариантов. Приложить результаты VIT-00, VIT-01, VIT-02, VIT-03, VIT-04, VIT-05, VIT-06, обязательную регрессию и журналы команд для этой версии в `media/0200/implementation/`. При изменении проверки повторить приёмку затронутых тестов.
