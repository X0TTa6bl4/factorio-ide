---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, ui/components, ui/assets, ui/styles, ui/scripts, ui/index.html, ui/README.md, index.html, pages, test/e2e/visual-scheme/interaction.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/integration/visual-scheme/indication.test.mjs, test/ui-component/visual-scheme/canvas.test.mjs, test/ui-component/visual-scheme/inspector.test.mjs, test/e2e/visual-scheme/workspace.test.mjs, test/e2e/ui/layout.test.mjs, test/e2e/ui/local.test.mjs, test/e2e/ui/drive.test.mjs, test/module/editor/history.test.mjs, test/integration/application/playback.test.mjs, test/contract/storage/codec.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures, ui/tests
parent: ./0000-interaction.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0011/0200. Подключить перемещение, отмену и сохранение в редакторе

[Контракт](./0000-interaction.md) · [Общий план TESTS](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход после принятия TESTS задачи 0042/0011. Соединить ввод, предварительную подсветку, подтверждённое размещение и сохранение в реальном редакторе. Сопоставить результат в текущей сцене, новом открытии и прогоне. Подготовить интерактивный пример команд в каталоге. По VM-04 и VM-05 сверить состояние обеих кнопок для комментария, переименования, добавления копии и первого переноса после него.

## Критерии приёмки

- [ ] C1. Переносы, сенсорный ввод и повторная раскладка подтверждены на шаге 0200. Проверки VM-01, VM-02, VM-03.
- [ ] C2. Независимость историй, сброс истории раскладки при добавлении, запись и непрерывный прогон подтверждены на шаге 0200. Проверки VM-04, VM-05, VM-06.

## Проверка

Обязательна [итоговая выборка](./0100-tests.md#итоговый-green) без отбора удобных вариантов. Приложить результаты VM-00, VM-01, VM-02, VM-03, VM-04, VM-05, VM-06, обязательную регрессию и журналы команд для этой версии в `media/0200/implementation/`. При изменении проверки повторить приёмку затронутых тестов.
