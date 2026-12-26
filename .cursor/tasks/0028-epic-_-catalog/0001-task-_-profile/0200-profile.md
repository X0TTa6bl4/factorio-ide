---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: cases
files: src/catalog/profile.js, test/module/catalog/profile.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/fixtures/runner-acceptance/expected-cleaned-suite.mjs, dev/test-execution-reporter.mjs
parent: ./0000-profile.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Открыть один профиль и построить проверенные индексы

[Контракт](./0000-profile.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

Вход — подготовленные данные проекта. Предварительная генерация не требуется. После приёмки TESTS реализовать `src/catalog/profile.js`. Собрать записи и индексы за открытие, сохранить точную идентичность, неподтверждённые метки и отсутствующие свойства обработать по контракту. Не выдавать изменяемые ссылки на состояние. Доступность канала проверяет 0002.

## Критерии приёмки

- [x] C1. CP-01–CP-03 — целостная загрузка без чужого профиля и частичной выдачи.
- [x] C2. CP-04–CP-06 — отдельные ключи, поиск по идентичности и независимость чтения.
- [x] C3. CP-07–CP-10 — свойства, уровень локализации и исправность индексов.

## Проверка

Выполнить только cases из [выборки шага](./0100-tests.md#обязательные-проверки-для-итогового-green) на итоговом коде профиля. Остальные два результата ожидаются после 0300. Сверить все варианты, отчёты и независимые наблюдения по ID в `media/0200/`. Если требуется изменить принятые проверки, сначала повторить их приёмку.
