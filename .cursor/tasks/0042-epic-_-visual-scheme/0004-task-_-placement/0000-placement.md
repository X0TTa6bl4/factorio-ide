---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture
tests: test/module/visual-scheme/placement.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/contract/analyzer/topology.test.mjs, test/module/editor/history.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ../0000-visual-scheme.md
predecessor: ../0003-task-_-wires/0000-wires.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0004. Сохранить ручные позиции и историю раскладки

[Эпик](../0000-visual-scheme.md) · [Перемещение и повторная раскладка](../../../docs/v2/deferred/visual-representation.md#перемещение-и-повторная-раскладка) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0003](../0003-task-_-wires/0000-wires.md) на актуальной версии.

Начальное состояние дают 0001–0003. Перенос принимает блок, его раздел и целочисленную клетку начала. Проверить все клетки корпуса без его прежнего отпечатка. Допустим выход за старую границу области устройств, соседние разделы сдвигаются как целое. Не переносить блок между разделами. Возвращать единую раскладку с пересчитанными путями либо прежнее состояние при отказе. «Разложить заново» действует на выбранный раздел или весь проект.

Хранить в истории только принятые изменения координат. При обновлении сцены сопоставить устройства по ANL-004. При однозначном переименовании в том же разделе и типе перенести привязку. Сначала зарезервировать позиции сохранившихся устройств. Новые разместить в порядке исходника на первых подходящих свободных местах сетки их группы.

По [D4](../0000-visual-scheme.md#решения-для-проверки) при подтверждённом добавлении устройства, включая копию, принять полученную раскладку за исходную и очистить отмену и повтор для всей схемы. Само добавление не создаёт шага. Повторная выдача той же сцены не сбрасывает историю заново. Незавершённый ввод, комментарий и однозначное переименование историю сохраняют. При одном лишь удалении применять историю к сохранившимся блокам без восстановления удалённых. Блоки одного действия проверять вместе, пропускать записи без применимых изменений.

## Критерии приёмки

- [ ] C1. Перемещение, занятость и повторная раскладка подтверждены на шаге 0200. Проверки VP-01, VP-02, VP-03.
- [ ] C2. Сохранение позиций и сброс отмены и повтора при добавлении блока подтверждены на шаге 0200. Проверки VP-04, VP-05, VP-06.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Сохранить ручные позиции и историю раскладки](./0200-placement.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
