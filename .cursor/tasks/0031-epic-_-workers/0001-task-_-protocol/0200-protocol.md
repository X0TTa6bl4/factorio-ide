---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases
files: src/workers, dev/architecture-import-boundaries.mjs, test/contract/workers/protocol.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-protocol.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Проверить порядок запросов и решений

[Контракт](./0000-protocol.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS и [приёмки 0030](../../0030-epic-_-engine-devices/0000-engine-devices.md). В `src/workers/protocol.js` и `src/workers/index.js` связать обе стороны порта. Разделить решение владельца, доставку и применение. Хранить одно неподтверждённое изменение. Запуск ролей остаётся в 0002.

## Критерии приёмки

- [ ] C1. WP-01–05, 11–12 подтверждают форму, корреляцию, Fault и transfer.
- [ ] C2. WP-06–10 обнаруживают gap, повторный эффект и ранний Ack.

## Проверка

Выполнить cases, WP-00–12. [Команды и состав](./0100-tests.md#обязательные-проверки-для-итогового-green). Приложить фактические наблюдения по каждому ID в `media/0200/`.
