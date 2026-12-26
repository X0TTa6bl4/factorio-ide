---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog, full
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, ui/components, ui/assets, ui/styles, ui/scripts, ui/index.html, ui/README.md, index.html, pages, test, ui/tests, ui/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env
parent: ./0000-workspace.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0010/0200. Связать код, схему и сети на обоих рабочих адресах

[Контракт](./0000-workspace.md) · [Общий план TESTS](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход после принятия TESTS задачи 0042/0010. До подключения страниц обязателен [допуск UI](../0000-visual-scheme.md#доступ-к-интеграции). Включить первое рабочее представление в редакторе и провести сквозные маршруты с F, G, S и двумя заполненными входами. До подключения подтвердить допуск UI. Повторить проверки существующих страниц и полный прогон.

## Критерии приёмки

- [ ] C1. Оболочка, курсор и кнопка ◎ на обоих адресах подтверждены на шаге 0200. Проверки VX-01, VX-02, VX-03.
- [ ] C2. Сети, диагностика, смена целей и подтверждённый тик подтверждены на шаге 0200. Проверки VX-04, VX-05, VX-06, VX-07.

## Проверка

Обязательна [итоговая выборка](./0100-tests.md#итоговый-green) без отбора удобных вариантов. Приложить результаты VX-00, VX-01, VX-02, VX-03, VX-04, VX-05, VX-06, VX-07, обязательную регрессию и журналы команд для этой версии в `media/0200/implementation/`. При изменении проверки повторить приёмку затронутых тестов.
