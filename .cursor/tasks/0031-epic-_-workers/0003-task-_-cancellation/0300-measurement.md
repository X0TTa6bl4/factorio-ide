---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: timing
files: src/workers, dev/architecture-import-boundaries.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-cancellation.md
predecessor: ./0200-cancellation.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Измерить реакцию занятого исполнителя

[Контракт](./0000-cancellation.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После локального GREEN [0200](./0200-cancellation.md). На той же версии и после WC-02 и WC-09 провести [WM-01](./0100-tests.md#отдельный-замер-p05) без барьера. Рабочий код и условия серий сохранять.

## Критерии приёмки

- [ ] C3. Оба режима измерены с фактической сменой работы, сохранены исходные серии и параметры.
- [ ] Временные наблюдения отделены от счётчиков, нет пропавших либо недоказанных обязательных случаев.

## Проверка

Выполнить timing отдельно от функционального прогона. [Команды и состав](./0100-tests.md#обязательные-проверки-для-итогового-green). Приложить фактические наблюдения по каждому ID в `media/0300/`.
