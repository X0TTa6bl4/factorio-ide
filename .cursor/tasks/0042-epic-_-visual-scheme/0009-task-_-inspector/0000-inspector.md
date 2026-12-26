---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, ui/components, ui/assets, ui/styles, ui/scripts, ui/index.html, ui/README.md, index.html, pages
tests: test/ui-component/visual-scheme/inspector.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/integration/visual-scheme/indication.test.mjs, test/ui-component/visual-scheme/canvas.test.mjs, test/ui-component/ui/networks.test.mjs, test/integration/application/networks.test.mjs, test/viewmodel/ui/window.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures, ui/tests
parent: ../0000-visual-scheme.md
predecessor: ../0008-task-_-canvas/0000-canvas.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0009. Переиспользовать панель сетей и показать свойства события

[Эпик](../0000-visual-scheme.md) · [Панель выбранного устройства](../../../docs/v2/deferred/visual-representation.md#панель-выбранного-устройства) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0008](../0008-task-_-canvas/0000-canvas.md) на актуальной версии.

Развить [блок сети 0038](../../0038-epic-_-ui/0003-task-_-networks/0000-networks.md) и [UI-008–014](../../../docs/v2/modules/ui/networks.md#ui-008). Сохранить общий компонент и отдельные состояния вкладки «Сети» и панели устройства. Через Application запрашивать все сети выбранного устройства, включая межсекционные, и свойства из 0007. Состояние окна по viewId, границе данных и ключам строк. Смена цели не смешивает разные устройства. Вставлять пользовательские строки только как текст.

В каталоге использовать [пример подключений](../../../../ui/components/network-connections.html). Добавить общие именованные входы «нет подключений», «до запуска», «один сигнал», «два по сто», «итог ноль», «событие», «ошибка анализа». Предоставить обновление того же экземпляра без перезагрузки. Без игровых иконок, отдельных прокруток сети, переключателя проводов и таблицы сравнения.

## Критерии приёмки

- [ ] C1. Две сети, заголовки, раскрытия, фильтрация и вклады подтверждены на шаге 0200. Проверки VN-01, VN-02, VN-03.
- [ ] C2. События, телефон и целостность обновлений подтверждены на шаге 0200. Проверки VN-04, VN-05, VN-06.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Переиспользовать панель сетей и показать свойства события](./0200-inspector.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
