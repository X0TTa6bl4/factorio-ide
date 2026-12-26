---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, ui/components, ui/assets, ui/styles, ui/scripts, ui/index.html, ui/README.md, index.html, pages
tests: test/e2e/visual-scheme/interaction.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/integration/visual-scheme/indication.test.mjs, test/ui-component/visual-scheme/canvas.test.mjs, test/ui-component/visual-scheme/inspector.test.mjs, test/e2e/visual-scheme/workspace.test.mjs, test/e2e/ui/layout.test.mjs, test/e2e/ui/local.test.mjs, test/e2e/ui/drive.test.mjs, test/module/editor/history.test.mjs, test/integration/application/playback.test.mjs, test/contract/storage/codec.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures, ui/tests
parent: ../0000-visual-scheme.md
predecessor: ../0010-task-_-workspace/0000-workspace.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0011. Подключить перемещение, отмену и сохранение в редакторе

[Эпик](../0000-visual-scheme.md) · [Три независимые истории](../../../docs/v2/deferred/visual-representation.md#три-независимые-истории) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0010](../0010-task-_-workspace/0000-workspace.md) на актуальной версии.

На общей странице 0010 связать команды 0004–0006 с перетаскиванием, клавиатурой, касаниями и реальной записью. Фон сдвигает вид, мышь за корпус переносит блок. На телефоне короткое касание выбирает, движение до удержания сдвигает вид, удержание с движением переносит блок, два пальца меняют масштаб. Не принимать жест списка или ручки за команду холста.

«Разложить заново» для раздела и проекта действует сразу. Кнопки ↶ и ↷ в области схемы восстанавливают только позиции. Они доступны с клавиатуры, при пустой истории недоступны. При подтверждённом добавлении блока в коде применить [D4](../0000-visual-scheme.md#решения-для-проверки) из 0004. Обе кнопки сразу недоступны, следующий принятый перенос начинает новую историю. Правки Editor и шаги пульта остаются отдельными действиями. Координаты записывает Project, масштаб и область просмотра остаются на устройстве. Не допускать повторного применения указателя после окончания жеста.

## Критерии приёмки

- [ ] C1. Переносы, сенсорный ввод и повторная раскладка подтверждены на шаге 0200. Проверки VM-01, VM-02, VM-03.
- [ ] C2. Независимость историй, сброс истории раскладки при добавлении, запись и непрерывный прогон подтверждены на шаге 0200. Проверки VM-04, VM-05, VM-06.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Подключить перемещение, отмену и сохранение в редакторе](./0200-interaction.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
