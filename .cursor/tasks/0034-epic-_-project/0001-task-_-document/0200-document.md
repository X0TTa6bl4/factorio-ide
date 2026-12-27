---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: cases, regression
files: src/project, src/catalog, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/project/document.test.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/document-expectations.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-document.md
predecessor: ./0100-tests.md
created: 2026-12-26
updated: 2026-12-26
---

# 0200. Открыть сессию и выдать проверяемые данные

[Контракт](./0000-document.md) · [Проверки](./0100-tests.md#тест-кейсы)

## Результат и границы

После приёмки [TESTS](./0100-tests.md) и сверки принятого Catalog реализовать в `src/project/` публичный вход, проверку всего кандидата и чтения. Не импортировать соседние модули. Получение версии проверяет реальный вызывающий. До 0300 у нового корня ещё нет допуска политики импортов.

## Критерии приёмки

- [ ] C1. PD-01–07 подтверждают старт и сохранение прежней сессии при отказе.
- [ ] C2. PD-08–13 подтверждают границы и отсутствие изменяемой ссылки на состояние.

## Проверка

Выполнить cases (PD-00–13) и regression. Проверки architecture с PA-01 и registry обязательны с 0300. [Команды и точный состав](./0100-tests.md#итоговый-green). Сохранить исходы по ID и вариантам в `media/0200/`.
