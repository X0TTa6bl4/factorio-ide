---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture
tests: test/integration/visual-scheme/indication.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/integration/visual-scheme/background.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ../0000-visual-scheme.md
predecessor: ../0006-task-_-background/0000-background.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0007. Показывать собственный выход и свойства на выбранном тике

[Эпик](../0000-visual-scheme.md) · [Лампочки комбинаторов](../../../docs/v2/deferred/visual-representation.md#лампочки-комбинаторов) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0006](../0006-task-_-background/0000-background.md) на актуальной версии.

Получать от SimulationWorker по принятым границам состояние выбранного экземпляра и изменения собственных выходов устройств. Для Arithmetic, Decider и Selector сравнивать по ключу канала, включая качество, между t−1 и t. У Constant брать enabled из действующего описания. При Back требуется признак для восстановленного тика, сравнение с последним показанным кадром ошибочно. По [D2](../0000-visual-scheme.md#решения-для-проверки) показывать изменение ровно на одном тике и в Play, и при пошаговом просмотре. Для пакета нескольких тиков передавать признак только последнего завершённого тика. Если на нём выход не изменился, погасить предыдущую вспышку даже при отсутствии нового значения в пакете. Таймер экрана не нужен. Не вычислять заново операцию или событие для показа. Использовать изменения из публикации или истории у владельца, без сканирования всех устройств в каждом кадре.

Для событий передавать все сохраняемые поля экземпляра, включая унаследованные, fields и unset. Не предоставлять право записи в объект пользователя. Устаревшая ревизия, другой runId, отменённый или ошибочный шаг не могут обновить значения завершённого тика. Не менять правила вычисления Engine.

## Критерии приёмки

- [ ] C1. Выходы конкретных устройств при неизменной и изменённой сумме подтверждены на шаге 0200. Проверки VIT-01, VIT-02, VIT-03.
- [ ] C2. Вспышка на один тик в Play, поля, сброс и ошибки подтверждены на шаге 0200. Проверки VIT-04, VIT-05, VIT-06.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Показывать собственный выход и свойства на выбранном тике](./0200-indication.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
