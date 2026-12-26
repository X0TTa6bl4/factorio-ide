---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-lifecycle.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Связать роли и освобождать сессию

[Контракт](./0000-lifecycle.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS и [0001](../0001-task-_-protocol/0000-protocol.md). В `src/workers/lifecycle.js` и публичном входе реализовать acquire, connect, release и связь с каналом 0001. Сохранять границу активного Scope и отдельную корреляцию bootstrap. Не реализовывать бизнес-операции четырёх ролей.

## Критерии приёмки

- [ ] C1. WL-01–03, 06 подтверждают запуск и направления связей.
- [ ] C2. WL-04–05 обнаруживают применение старого ответа и раннюю замену.

## Проверка

Выполнить локальные cases и всю регрессию, architecture и registry. [Команды и состав](./0100-tests.md#обязательные-проверки-для-итогового-green). Приложить фактические наблюдения по каждому ID в `media/0200/`.
