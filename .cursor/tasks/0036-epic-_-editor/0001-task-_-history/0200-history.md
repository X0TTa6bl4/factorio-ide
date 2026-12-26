---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression
files: src/editor, src/project, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/editor/history.test.mjs, test/fixtures/editor, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-history.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Вести группы правок и сохранять позицию

[Контракт](./0000-history.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Подготовить чистый публичный вход, проверку диапазонов, управление View и независимые истории документов. Сохранить непрерывность местной последовательности при смене документа. Формирование сетевых пакетов и DOM в этот шаг не входят.

## Критерии приёмки

- [ ] C1. EH-01–05 и EH-12 пройдены с проверкой состояния после отказов.
- [ ] C2. EH-06–11 пройдены на прямом входе и точном эталоне групп.

## Проверка

Выполнить cases и regression. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.
