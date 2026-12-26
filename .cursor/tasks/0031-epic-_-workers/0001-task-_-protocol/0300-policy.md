---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/contract/workers/protocol.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-protocol.md
predecessor: ./0200-protocol.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Закрепить изоляцию транспорта

[Контракт](./0000-protocol.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После локального GREEN [0200](./0200-protocol.md). В `dev/architecture-import-boundaries.mjs` разрешить собственные связи Workers. Сохранить запреты и контроль библиотек по [WA-01](./0100-tests.md#политика-импортов).

## Критерии приёмки

- [ ] C3. WA-01 различает разрешённое ребро, чужой модуль и цикл. Граф полный.
- [ ] C1–C2. WP-00–12 и CA сохранены, RUN-F4 видит новый файл.

## Проверка

Выполнить cases, architecture и registry. [Команды и состав](./0100-tests.md#обязательные-проверки-для-итогового-green). Приложить фактические наблюдения по каждому ID в `media/0300/`.
