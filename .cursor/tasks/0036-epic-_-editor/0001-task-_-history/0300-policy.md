---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/editor/history.test.mjs, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-history.md
predecessor: ./0200-history.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Ограничить связи редактора

[Контракт](./0000-history.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Добавить в политику собственные связи чистого Editor. Отдельный DOM-вход появится в 0002. Не ослаблять проверку любого прежнего модуля.

## Критерии приёмки

- [ ] C3. EG-01 пропускает текущий граф и отвергает каждую отдельную подмену с адресом зависимости.

## Проверка

Выполнить cases, regression, architecture и registry. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0300/`.
