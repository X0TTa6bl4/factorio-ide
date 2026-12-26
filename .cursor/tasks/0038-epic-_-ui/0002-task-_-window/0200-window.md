---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/ui, ui/index.html, ui/README.md, ui/components, ui/scripts, ui/styles, test/ui-component/ui/shell.test.mjs, test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/viewmodel/ui/window.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-window.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Проверить и принять публикацию целиком

[Контракт](./0000-window.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Расширить UG-01 чистым входом и запретом DOM, вызовов сессии и скрытого доступа к данным. Ввести проверку текущего разрешения до проверки version. Для Delta проверить базу, ключи, изменённые связи и зависимых потомков до применения. Не пересобирать полную модель по каждой порции. Разрыв сообщать через один результат resync владельцу подписки. Связать ожидание с породившим его разрешением.

Протокол и малые примеры опубликовать у [владельца](../../../docs/v2/modules/ui/networks.md). Подготовленную ViewModel использовать непосредственно в 0003.

## Критерии приёмки

- [ ] C1. UV-01–04 проверяют порядок, разрывы и восстановление.
- [ ] C2. UV-05–08 проверяют итоговые связи, ключи и атомарность.
- [ ] C3. UV-09–13 подтверждают границы сессии и актуальности, UG-01 проверяет чистый вход.

## Проверка

Выполнить cases, regression, architecture, registry, catalog. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.
