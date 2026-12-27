---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/project/document.test.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/document-expectations.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-document.md
predecessor: ./0200-document.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Проверить изоляцию Project

[Контракт](./0000-document.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После локального GREEN [0200](./0200-document.md) изменить `dev/architecture-import-boundaries.mjs` по [PA-01](./0100-tests.md#политика-импортов). Сверить полноту графа фактического src. Право прикладного запуска Project появится только в 0004.

## Критерии приёмки

- [ ] C3. PA-01 различает свой модуль, чужую зависимость и цикл. Граф действующего проекта проходит проверку.
- [ ] C1–C2. PD-00–13 и регрессия Catalog проходят, RUN-F4 видит новый путь.

## Проверка

Выполнить cases, regression, architecture и registry. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0300/`.
