---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog, full, series
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, ui/components, ui/assets, ui/styles, ui/scripts, ui/index.html, ui/README.md, index.html, pages
tests: test, ui/tests, ui/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env
parent: ../0000-visual-scheme.md
predecessor: ../0011-task-_-interaction/0000-interaction.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0012. Проверить сквозной сценарий и отзывчивость холста

[Эпик](../0000-visual-scheme.md) · [Ориентиры для приёмки](../../../docs/v2/deferred/visual-representation.md#ориентиры-для-приёмки) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0011](../0011-task-_-interaction/0000-interaction.md) на актуальной версии.

Принять на одной версии исходников и тестов все 0001–0011, публичные маршруты, работу в фоне и сохранность проекта. За исходный состав взять [проверенную поставку 0041](../../0041-epic-_-acceptance/0011-task-_-release/0000-release.md). Сопоставить её с текущим RUN-F4 и фактическими результатами полного прогона. Объяснить каждое изменение состава, включая проверки формата файла. При пропуске обязательного сценария приёмку остановить. На итоговом шаге новых возможностей не вводить. При дефекте привязать исправление к владельцу и повторить затронутые проверки и итоговую матрицу. Внести результаты в подкаталог media текущего шага. Сохранить доказательства и нерешённые вопросы отдельно от кода.

Для производительности повторить [протокол P06](../../0038-epic-_-ui/0008-task-_-performance/0100-tests.md#тест-кейсы) на принятой версии без холста и на текущей с открытой схемой. Сравнивать одинаковые входы, устройство и режим. Замеры отдельно от test:full. Не считать эмуляцию проверкой на физическом телефоне. Отдельно приложить измеренные пороги детализации и снимки непосредственно до, на и после каждого. Не заявлять ускорение только по статистике тестового раннера.

## Критерии приёмки

- [ ] C1. Реальные маршруты, повторное открытие и телефон подтверждены на шаге 0200. Проверки VA-01, VA-02, VA-03.
- [ ] C2. Нагрузка, актуальность и отсутствие влияния на симуляцию подтверждены на шаге 0200. Проверки VA-04, VA-05, VA-06.
- [ ] C3. Приложены полная матрица вариантов, результаты измерений и состав итогового прогона по VA-01–06. Подтверждены [D1–D4](../0000-visual-scheme.md#решения-для-проверки). Нет новых вопросов, ожидающих рассмотрения владельцем.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Проверить сквозной сценарий и отзывчивость холста](./0200-acceptance.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
