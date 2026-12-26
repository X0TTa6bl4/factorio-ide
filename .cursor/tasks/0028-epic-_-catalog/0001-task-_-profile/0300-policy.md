---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, architecture, registry
files: src/catalog/profile.js, dev/architecture-import-boundaries.mjs, test/module/catalog/profile.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ./0000-profile.md
predecessor: ./0200-profile.md
created: 2026-12-26
updated: 2026-12-26
---

# 0300. Проверить границы первых модулей V2

[Контракт](./0000-profile.md) · [Кейсы C4](./0100-tests.md#политика-импортов-и-состав-прогона) · [ARCH-010](../../../docs/v2/architecture/dependencies.md#arch-010)

## Результат и границы

После 0200 в проекте впервые есть src/catalog. В dev/architecture-import-boundaries.mjs подключить проверку продуктового графа для src/catalog и src/engine. Каждая библиотека допускает только свои разрешимые локальные импорты. Проверять все JS-модули, реэкспорт, динамические импорты и циклы. Показывать проверенный состав, причину и нарушившую связь. Сохранять поведение для отсутствующего графа, режима pilot и неизвестной политики. До появления остальных модулей не выдавать им разрешений по умолчанию. Расширять правила вместе с владельцами модулей.

## Критерии приёмки

- [x] C4. CA-01–CA-04 и все прежние тесты архитектуры подтверждают границы. Наличие пустого отчёта или нарушения не даёт PASS.
- [x] Свежий список RUN-F4 содержит профиль, исходные файлы сохранились, CP-00–CP-10 зелёные.

## Проверка

Выполнить [все три команды](./0100-tests.md#обязательные-проверки-для-итогового-green). Сопоставить список проверенных модулей с содержимым src, состав прогона — с независимым перечнем. Результаты шага в `media/0300/`.
