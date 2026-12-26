---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-simulation.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-27
---

# 0200. Загрузить Circuit и подтвердить шаг через рабочий Worker

[Контракт](./0000-simulation.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки TESTS и [0003](../0003-task-_-cancellation/0000-cancellation.md). До реализации сверить WS-00 на принятой версии 0028–0030. Подключить `src/application/simulation-worker.js` и разрешить только указанные в [контракте](./0000-simulation.md#операции-simulationworker) импорты в `dev/architecture-import-boundaries.mjs`. Удерживать потерянный прогон недоступным до reset. Шаги выполняет один Engine. Не добавлять подмену исполнителя или вычисление на странице. Для WS-11 разрешено точечно доработать менеджер в `src/workers/lifecycle.js` и его публичный вход. После сброса открывать только потерянную роль. Сохранить защиту от старых epoch и закрытых сессий.

## Критерии приёмки

- [ ] C1. WS-01, 05–06 и WA-02 подтверждают источник, атомарное принятие и границы.
- [ ] C2. WS-02–04, 07 показывают реальные значения и ошибки.
- [ ] C3. WS-08–11 сохраняют подтверждённые эффекты и отсекают потерянный прогон.

## Проверка

Выполнить cases, regression, architecture и registry. [Команды и состав](./0100-tests.md#обязательные-проверки-для-итогового-green). Приложить фактические наблюдения по каждому ID в `media/0200/`.
