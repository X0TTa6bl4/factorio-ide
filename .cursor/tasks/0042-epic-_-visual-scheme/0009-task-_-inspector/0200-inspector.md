---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, ui/components, ui/assets, ui/styles, ui/scripts, ui/index.html, ui/README.md, index.html, pages, test/ui-component/visual-scheme/inspector.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/integration/visual-scheme/indication.test.mjs, test/ui-component/visual-scheme/canvas.test.mjs, test/ui-component/ui/networks.test.mjs, test/integration/application/networks.test.mjs, test/viewmodel/ui/window.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures, ui/tests
parent: ./0000-inspector.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0009/0200. Переиспользовать панель сетей и показать свойства события

[Контракт](./0000-inspector.md) · [Общий план TESTS](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход после принятия TESTS задачи 0042/0009. Подключить общий виджет к каталогу на широком экране и телефоне. Показать наблюдаемые действия поиска, раскрытия, перехода и регулировки высоты, обновление на действующих публикациях.

## Критерии приёмки

- [ ] C1. Две сети, заголовки, раскрытия, фильтрация и вклады подтверждены на шаге 0200. Проверки VN-01, VN-02, VN-03.
- [ ] C2. События, телефон и целостность обновлений подтверждены на шаге 0200. Проверки VN-04, VN-05, VN-06.

## Проверка

Обязательна [итоговая выборка](./0100-tests.md#итоговый-green) без отбора удобных вариантов. Приложить результаты VN-00, VN-01, VN-02, VN-03, VN-04, VN-05, VN-06, обязательную регрессию и журналы команд для этой версии в `media/0200/implementation/`. При изменении проверки повторить приёмку затронутых тестов.
