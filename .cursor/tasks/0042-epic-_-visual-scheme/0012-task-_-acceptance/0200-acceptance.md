---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog, full, series
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, ui/components, ui/assets, ui/styles, ui/scripts, ui/index.html, ui/README.md, index.html, pages, test, ui/tests, ui/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env
parent: ./0000-acceptance.md
predecessor: ./0100-tests.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0012/0200. Проверить сквозной сценарий и отзывчивость холста

[Контракт](./0000-acceptance.md) · [Общий план TESTS](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход после принятия TESTS задачи 0042/0012. Проверить фактическую сборку, полный набор, каталог и замеры. Приложить таблицу VA и K1–K5, версии, действия, логи, снимки, причины отказов и исходы повторов. Передать на независимый архитектурный аудит. Публикация вне задачи.

## Критерии приёмки

- [ ] C1. Реальные маршруты, повторное открытие и телефон подтверждены на шаге 0200. Проверки VA-01, VA-02, VA-03.
- [ ] C2. Нагрузка, актуальность и отсутствие влияния на симуляцию подтверждены на шаге 0200. Проверки VA-04, VA-05, VA-06.
- [ ] C3. Приложены полная матрица вариантов, результаты измерений и состав итогового прогона по VA-01–06. Подтверждены [D1–D4](../0000-visual-scheme.md#решения-для-проверки). Нет новых вопросов, ожидающих рассмотрения владельцем.

## Проверка

Обязательна [итоговая выборка](./0100-tests.md#итоговый-green) без отбора удобных вариантов. Приложить результаты VA-00, VA-01, VA-02, VA-03, VA-04, VA-05, VA-06, обязательную регрессию и журналы команд для этой версии в `media/0200/implementation/`. При изменении проверки повторить приёмку затронутых тестов.
