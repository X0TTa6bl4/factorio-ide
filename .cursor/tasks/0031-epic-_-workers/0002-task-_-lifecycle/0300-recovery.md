---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-lifecycle.md
predecessor: ./0200-lifecycle.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Ограничить восстановление и остановить неподтверждённые операции

[Контракт](./0000-lifecycle.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После локального GREEN [0200](./0200-lifecycle.md). В том же менеджере обработать ошибку передачи, потерю исполнителя и разрыв базы. Базу и ожидающий ввод запрашивать у владельца. Остановить восстановление после одного неудачного повтора. Отвязать ресурсы завершённых попыток.

## Критерии приёмки

- [ ] C3. WL-07–10 подтверждают один повтор, последнюю версию и запрет подтверждений при потере владельца.
- [ ] C2. WL-11 подтверждает очистку после сбоя. WL-01–06 сохраняются.

## Проверка

Выполнить полные cases, regression, architecture и registry. [Команды и состав](./0100-tests.md#обязательные-проверки-для-итогового-green). Приложить фактические наблюдения по каждому ID в `media/0300/`.
