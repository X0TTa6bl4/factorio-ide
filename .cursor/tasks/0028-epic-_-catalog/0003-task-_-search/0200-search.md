---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, test/contract/catalog/search.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/architecture-import-boundaries.mjs
parent: ./0000-search.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Подключить публичный Catalog и поиск по игровым группам

[Контракт](./0000-search.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Требуется [результат предыдущей задачи](../0002-task-_-channels/0000-channels.md) на принятой версии. После приёмки TESTS реализовать `src/catalog/index.js`. Собрать Catalog.open, подключить все методы одного экземпляра, обеспечить порядок по группе, рангу и ID. Проверять пагинацию после применения фильтров. Не дописывать недостающие поля в тестовом адаптере.

## Критерии приёмки

- [x] C1. CS-01–CS-03 — рабочий вход и общая допустимость.
- [x] C2. CS-04–CS-07 — детерминированные результаты поиска и пагинации.
- [x] C3. CS-08–CS-10 — группы, границы параметров и целостность выдачи.

## Проверка

Выполнить [полную выборку шага](./0100-tests.md#обязательные-проверки-для-итогового-green) на итоговом коде. Сверить все варианты, отчёты и независимые наблюдения по ID в `media/0200/`. Если требуется изменить принятые проверки, сначала повторить их приёмку.
