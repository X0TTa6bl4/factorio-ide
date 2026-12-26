---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/ui, ui/index.html, ui/README.md, ui/components, ui/scripts, ui/styles, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-shell.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Смонтировать общие контролы и диалоги

[Контракт](./0000-shell.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

В [каталоге](../../../../ui/index.html) подключить оболочку и общий показ действий через публичный `src/ui/index.js`. Сохранить имеющиеся общие контролы. Обеспечить [единый жизненный цикл](../0000-ui.md#границы-компонентов). Не копировать разметку или стили пульта, диалога и меню в страницы приложения.

Проверки и минимальную раздачу [сервера каталога](../../../../ui/tests/server.mjs) подготовить в TESTS. Для загрузки модулей UI разрешить только необходимые статические файлы под /src/ui/ и /factorio-ide/src/ui/, сохранив ранее принятые маршруты. На этом шаге подключить правила графа для публичной точки и её библиотечных зависимостей. Подтвердить фактическую загрузку. Для передачи в 0039 описать поля выбора, ID, отмену и отказ на текущей версии [контракта](../../../docs/v2/modules/ui/README.md).

## Критерии приёмки

- [ ] C1. UH-01–03 проверяют доступность и независимость экземпляров.
- [ ] C2. UH-04–07 подтверждают единственность выбора и возврат фокуса.
- [ ] C3. UH-08–09 и UG-01 подтверждают изолированную раздачу и границы компонента.

## Проверка

Выполнить cases, regression, architecture, registry, catalog. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.
