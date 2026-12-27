---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, ui/components, ui/assets, ui/styles, ui/scripts, ui/index.html, ui/README.md, index.html, pages
tests: test/ui-component/visual-scheme/canvas.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/integration/visual-scheme/indication.test.mjs, test/ui-component/ui/shell.test.mjs, test/ui-component/ui/workbench.test.mjs, test/viewmodel/ui/window.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures, ui/tests
parent: ../0000-visual-scheme.md
predecessor: ../0007-task-_-indication/0000-indication.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0008. Отрисовать схему и управление видом в каталоге UI

[Эпик](../0000-visual-scheme.md) · [Масштаб и положение](../../../docs/v2/deferred/visual-representation.md#масштаб-и-положение) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0007](../0007-task-_-indication/0000-indication.md) на актуальной версии.

Использовать [готовый фрагмент холста](../../../../ui/components/visual-representation.html), [компактные команды](../../../../ui/components/compact-workbench.html) и [образец с выделением](../../../../ui/assets/visual-representation-selected.svg). Реальный виджет в src/ui получает видимые блоки и пути 0006, показания 0007 и выделение. Передаёт намерения выбрать блок или провод, сдвинуть вид, изменить масштаб, показать всё. Виджет не строит граф. Для каталога передать те же подготовленные данные. Точки перехода в рабочие страницы — 0010.

Корпуса, метки, точки, подписи и легенда по спецификации. На дальнем масштабе оставить разделы, цветные корпуса и провода, на среднем добавить знаки, порты и узлы, на ближнем — лампочки и названия событий. Уровень определяется фактическим размером элемента. Пороги документировать при профилировании. Для команд использовать в первую очередь [значки с русскими доступными именами и подсказками](../../../docs/v2/deferred/visual-representation.md). Обеспечить выбор и управление без мыши. Размер окна, масштаб и тик не перемещают устройства.

## Критерии приёмки

- [ ] C1. Оформление, выделение, масштаб и отсечение по окну подтверждены на шаге 0200. Проверки VC-01, VC-02, VC-03.
- [ ] C2. Обновления, доступность и изоляция экземпляров подтверждены на шаге 0200. Проверки VC-04, VC-05.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Отрисовать схему и управление видом в каталоге UI](./0200-canvas.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
