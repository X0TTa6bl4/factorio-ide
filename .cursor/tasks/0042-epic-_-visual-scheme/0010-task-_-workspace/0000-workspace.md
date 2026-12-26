---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog, full
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, ui/components, ui/assets, ui/styles, ui/scripts, ui/index.html, ui/README.md, index.html, pages
tests: test, ui/tests, ui/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env
parent: ../0000-visual-scheme.md
predecessor: ../0009-task-_-inspector/0000-inspector.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0010. Связать код, схему и сети на обоих рабочих адресах

[Эпик](../0000-visual-scheme.md) · [Выбор устройства и навигация](../../../docs/v2/deferred/visual-representation.md#выбор-устройства-и-навигация) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0009](../0009-task-_-inspector/0000-inspector.md) на актуальной версии. До подключения страниц обязателен [допуск UI](../0000-visual-scheme.md#доступ-к-интеграции).

Подключить 0006–0009 к общей оболочке [UI-001](../../../docs/v2/modules/ui/README.md#ui-001) на обоих адресах. Использовать единый Workspace, дерево, диагностику, статус, пульт и существующую навигацию [APP-004](../../../docs/v2/modules/application/session.md#app-004). Добавить «Схема» после «События» и пункт меню «Визуальное представление». До 900 CSS px включительно одна область, с 901 доступен разделитель между кодом слева и схемой справа. Не подключать отдельную страницу, второй редактор или пульт.

Вариант В. Для подсветки по каретке использовать диапазон всего объявления. Кнопка ◎ с доступным именем «Показать на схеме» относится к первой строке конкретного объявления. Перед переходом проверить актуальность диапазона и ID. Выбор на схеме открывает объявление по правилам спецификации без взаимного запуска переходов. Для сети перейти к исходнику можно только по конкретной строке подключения или вклада. В этой задаче включить реальные просмотр, симуляцию, панель и навигацию. Перестановка блоков подключается в 0011.

## Критерии приёмки

- [ ] C1. Оболочка, курсор и кнопка ◎ на обоих адресах подтверждены на шаге 0200. Проверки VX-01, VX-02, VX-03.
- [ ] C2. Сети, диагностика, смена целей и подтверждённый тик подтверждены на шаге 0200. Проверки VX-04, VX-05, VX-06, VX-07.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Связать код, схему и сети на обоих рабочих адресах](./0200-workspace.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
