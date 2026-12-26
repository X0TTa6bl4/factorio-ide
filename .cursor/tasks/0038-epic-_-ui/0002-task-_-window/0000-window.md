---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/ui, ui/index.html, ui/README.md, ui/components, ui/scripts, ui/styles
tests: test/ui-component/ui/shell.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/viewmodel/ui/window.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-ui.md
predecessor: ../0001-task-_-shell/0000-shell.md
created: 2026-12-26
updated: 2026-12-26
---

# 0038/0002. Применять одно согласованное окно сетей

## Контракт

Чистый вход `src/ui/viewmodel.js` по [UI-008–016](../../../docs/v2/modules/ui/networks.md#ui-008) принимает разрешение владельца подписки, Query и публикации. На странице проверяются контекст, целостность окна и изменённая часть. Порядок, значения и адреса готовит [0037/0006](../../0037-epic-_-application/0006-task-_-networks/0000-networks.md). Здесь достаточно независимых примеров того же контракта. Реальный обмен проверить в 0005.

До version сверять Scope, R, epoch и поколение получателя, viewId, analysisId, schemeId, runId и допустимое состояние. Полномочия меняет лишь Application. Первое разрешение, новая схема, запуск и Reset требуют Full. До его приёма прежние действия недоступны. Смена проекта или представления отзывает право завершить старый resync. Нельзя сбросить новую заявку старым ответом либо инициировать повтор от имени прежнего потока.

## Критерии приёмки

- [ ] C1. UV-01–04 проверяют порядок, разрывы и восстановление. Шаг 0200.
- [ ] C2. UV-05–08 проверяют итоговые связи, ключи и атомарность. Шаг 0200.
- [ ] C3. UV-09–13 подтверждают границы сессии и актуальности, UG-01 проверяет чистый вход. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Проверить и принять публикацию целиком](./0200-window.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
