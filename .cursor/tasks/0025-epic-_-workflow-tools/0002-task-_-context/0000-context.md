---
type: task
status: done
priority: high
created: 2026-12-26
updated: 2026-12-26
parent: ../0000-workflow-tools.md
predecessor: ../0001-task-_-inventory/0000-inventory.md
workflow: STRICT
checks: python
files: .cursor/scripts/lib/tasks.py, .cursor/scripts/lib/context.py
tests: .cursor/scripts/tests/test_context.py, .cursor/scripts/tests/support.py
---

# 0002. Контекст задания

Собрать JSON с путями и фактами по эпику, задаче или шагу.

## Критерии приёмки

- [x] Сохраняются порядок карты, предшественник, статусы, файлы проверок, история ревью и номера попыток. Команда не меняет данные и не выбирает исполнителя.

## Проверка

Проверить разные номера и имена, неоднозначный путь, выход из репозитория, повтор вызова и отсутствие записей.
