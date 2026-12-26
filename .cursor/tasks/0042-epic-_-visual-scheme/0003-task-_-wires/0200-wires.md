---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, test/module/visual-scheme/wires.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/contract/analyzer/topology.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ./0000-wires.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0003/0200. Проложить провода и выделить сети целиком

[Контракт](./0000-wires.md) · [Общий план TESTS](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход после принятия TESTS задачи 0042/0003. Построить геометрию и порядок рисования проводов. Проверить непрерывность каждого подключения от реального порта до нужной сети независимо от пикселей. Использовать назначение магистрали из 0002 и сверить его с фактическими отводами в VW-05.

## Критерии приёмки

- [ ] C1. Геометрия, ветвление и пересечения подтверждены на шаге 0200. Проверки VW-01, VW-02, VW-03.
- [ ] C2. Порядок слоёв и единственная магистраль справа среди участников сети подтверждены на шаге 0200. Проверки VW-04, VW-05.

## Проверка

Обязательна [итоговая выборка](./0100-tests.md#итоговый-green) без отбора удобных вариантов. Приложить результаты VW-00, VW-01, VW-02, VW-03, VW-04, VW-05, обязательную регрессию и журналы команд для этой версии в `media/0200/implementation/`. При изменении проверки повторить приёмку затронутых тестов.
