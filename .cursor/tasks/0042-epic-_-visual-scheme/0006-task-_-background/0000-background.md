---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/deferred/visual-representation.md, .cursor/docs/v2/modules, .cursor/docs/v2/architecture
tests: test/integration/visual-scheme/background.test.mjs, test/contract/visual-scheme/scene.test.mjs, test/module/visual-scheme/grid.test.mjs, test/module/visual-scheme/wires.test.mjs, test/module/visual-scheme/placement.test.mjs, test/integration/visual-scheme/persistence.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/application/analysis.test.mjs, test/fixtures, dev/f-logic, dev/commands.mjs, dev/runner-acceptance.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/runner-cli.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/smoke, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/browser/playwright-test-setup.mjs, test/unit/architecture.test.mjs, test/integration/runner-acceptance.test.mjs, ui/fixtures
parent: ../0000-visual-scheme.md
predecessor: ../0005-task-_-persistence/0000-persistence.md
created: 2026-12-27
updated: 2026-12-27
---

# 0042/0006. Выполнять геометрию в фоне и отбрасывать устаревшие ответы

[Эпик](../0000-visual-scheme.md) · [Данные](../../../docs/v2/deferred/visual-representation.md#данные) · [Общие входы](../0000-visual-scheme.md#общие-входы) · [Условия проверок](../0000-visual-scheme.md#политика-тестирования)

## Контракт

Вход после приёмки [0042/0005](../0005-task-_-persistence/0000-persistence.md) на актуальной версии.

Разместить расчёты 0001–0004 у [AnalysisWorker](../../../docs/v2/modules/workers/roles.md#wrk-011) в рамках его жизненного цикла. ProjectWorker владеет сохранёнными позициями, Application принимает результат и связывает с командами 0005. Не отправлять документ на главный поток ради раскладки. Для чтения окна использовать индекс видимости в фоне. В запросе и ответе различать Scope, ревизию проекта, analysisId, schemeId, версию расположения, запрос видимой области и поколение исполнителя. При смене вида отменять старое разрешение на публикацию. Непринятый предварительный просмотр перемещения не пишет проект.

Не менять расписание полного анализа из [APP-008](../../../docs/v2/modules/application/runtime.md#app-008). Ошибка расчёта оставляет предыдущее согласованное состояние, доступен повтор с новым запросом. Показания тика поступают отдельно. Не создавать дополнительный постоянный Worker или второй вычислитель на главном потоке. Применять [D4](../0000-visual-scheme.md#решения-для-проверки) только при принятии актуальной сцены с добавленным блоком. Запоздалый ответ не может очистить историю раскладки или вернуть старые шаги.

## Критерии приёмки

- [ ] C1. Исполнитель, версии, порядок доставки и сроки анализа подтверждены на шаге 0200. Проверки VB-01, VB-02, VB-03.
- [ ] C2. Отмена, повтор, отсутствие лишней работы и освобождение вида подтверждены на шаге 0200. Проверки VB-04, VB-05.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Выполнять геометрию в фоне и отбрасывать устаревшие ответы](./0200-background.md)

## Проверка

До изменения продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Для 0200 и корня обязательна вся [итоговая выборка](./0100-tests.md#итоговый-green). Зафиксировать исполнения по ID и версиям в `media/0000/implementation/`. При изменении контракта обновить его документацию в том же шаге.
