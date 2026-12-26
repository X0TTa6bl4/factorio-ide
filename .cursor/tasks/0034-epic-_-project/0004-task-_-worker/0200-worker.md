---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-worker.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Подключить кандидата и команды клиента

[Контракт](./0000-worker.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После допуска [0031](../../0031-epic-_-workers/0000-workers.md), [0003](../0003-task-_-tree/0000-tree.md), подтверждения входов PW-00 и приёмки TESTS подключить [кандидата и клиентские команды](./0000-worker.md#кандидат-и-клиент) в `src/application/project-worker.js`. Расширить только его права в политике по [PA-02](./0100-tests.md#политика-импортов). Прямые зеркала и сбой после правки проверяются в 0300.

## Критерии приёмки

- [ ] C1. PW-01–04 и PA-02 проверяют права кандидата, сессии, источник данных и граф.
- [ ] C2. PW-05–07 проверяют действующие команды, повтор и отказы.

## Проверка

Выполнить локальные cases (PW-00–07) в обоих режимах, полные regression, architecture и registry. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.
