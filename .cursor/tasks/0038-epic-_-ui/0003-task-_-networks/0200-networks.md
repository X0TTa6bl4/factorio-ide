---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/ui, ui/index.html, ui/README.md, ui/components, ui/scripts, ui/styles, test/ui-component/ui/shell.test.mjs, test/viewmodel/ui/window.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/ui-component/ui/networks.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-networks.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Связать окно с реальными строками

[Контракт](./0000-networks.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Подключить реальный виджет через публичную точку UI. В каталоге развить существующий пример network-connections-preview, сохранить его проверяемый вход и первоначальный вид для [smoke](../../../../test/browser/smoke.test.mjs). Сверить работающую загрузку и прежние тесты. Фикстуры и журнал стенда не импортировать в продукт.

Проверять применимость до обращения к DOM. Переносить разрешения, цели и числа только по принятому окну. При разрыве передать одно требование владельцу подписки. Привязать события к текущему ключу, не к номеру строки.

## Критерии приёмки

- [ ] C1. UN-01–04 проверяют состав, порядок, направления, доступность и суммы.
- [ ] C2. UN-05–08 подтверждают точечное обновление, фильтр, окно и фокус.
- [ ] C3. UN-09–11 проверяют поведение DOM, отказы и независимость экземпляров.

## Проверка

Выполнить cases, regression, architecture, registry, catalog. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.
