---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-cancellation.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Остановить вычисление и ограничить очередь

[Контракт](./0000-cancellation.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS и [0002](../0002-task-_-lifecycle/0000-lifecycle.md). В `src/workers/cancellation.js` и канале 0001 реализовать замену и отдельную отмену для каждой полосы. Обеспечить проверку внутри работы и перед публикациями. Удалять сигнал между поколениями и освобождать ресурсы при release.

## Критерии приёмки

- [ ] C1. WC-01, 05–07 подтверждают ограничение 1+1 и сохранение записей.
- [ ] C2. WC-02–04, 08–09 обнаруживают полное выполнение, порчу кеша и позднее применение.

## Проверка

Выполнить cases, regression, architecture и registry. [Команды и состав](./0100-tests.md#обязательные-проверки-для-итогового-green). Приложить фактические наблюдения по каждому ID в `media/0200/`.
