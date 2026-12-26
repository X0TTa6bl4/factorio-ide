---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, test/module/catalog/channels.test.mjs, test/module/catalog/profile.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/architecture-import-boundaries.mjs
parent: ./0000-channels.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Проверить допустимость сигнала и передать Facts

[Контракт](./0000-channels.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Требуется [результат предыдущей задачи](../0001-task-_-profile/0000-profile.md) на принятой версии. После приёмки TESTS реализовать `src/catalog/channels.js`. Формировать Facts из одного проверенного профиля. Использовать одну проверку разрешённой пары для validateSignal, Facts и будущего поиска. Внешнее перечисление *-paths.json допускается только в проверках. Проверка целостности пары при открытии принадлежит 0001.

## Критерии приёмки

- [x] C1. CC-01–CC-03 — качества профиля и корректная форма DTO.
- [x] C2. CC-04–CC-06 — состав каналов согласован с проверенным снимком.
- [x] C3. CC-07–CC-08 — facts сохраняют все доступные факты без утечек и подмен.

## Проверка

Выполнить [полную выборку шага](./0100-tests.md#обязательные-проверки-для-итогового-green) на итоговом коде. Сверить все варианты, отчёты и независимые наблюдения по ID в `media/0200/`. Если требуется изменить принятые проверки, сначала повторить их приёмку.
