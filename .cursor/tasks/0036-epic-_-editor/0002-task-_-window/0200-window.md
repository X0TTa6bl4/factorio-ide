---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, ui/index.html, ui/components, ui/scripts, ui/styles, ui/README.md, test/module/editor/history.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/browser/smoke.test.mjs, test/ui-component/editor/window.test.mjs, test/fixtures/editor, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-window.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Показать один модуль в каталоге и изолированном тесте

[Контракт](./0000-window.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Подключить публичный вход DOM и именованные состояния в [каталоге](./0000-window.md#каталог). Показать два экземпляра в изолированной проверке. Сохранить работающие правила доступности, фокуса и поведения библиотеки. Поддержать версионные обновления и освобождение ресурсов. Код настройки стенда и фикстур отделять от компонента.

## Критерии приёмки

- [ ] C1. EI-01–07 и EG-02 пройдены, старые проверки каталога не ослаблены.

## Проверка

Выполнить локальные cases, полные regression, architecture, registry и catalog. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.
