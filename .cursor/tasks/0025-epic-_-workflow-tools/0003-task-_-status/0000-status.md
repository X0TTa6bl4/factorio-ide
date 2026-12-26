---
type: task
status: done
priority: high
created: 2026-12-26
updated: 2026-12-26
parent: ../0000-workflow-tools.md
predecessor: ../0002-task-_-context/0000-context.md
workflow: STRICT
checks: python
files: .cursor/scripts/lib/status.py
tests: .cursor/scripts/tests/test_status.py, .cursor/scripts/tests/support.py
---

# 0003. Безопасная смена статуса

По команде изменить статус и дату. Синхронизировать отметку шага в карте родителя.

## Критерии приёмки

- [x] Сохраняются текст, комментарии и переводы строк. При ошибке ни один документ не меняется. Для done всегда применяется тот же check.

## Проверка

Проверить отказ для чужого родителя, повтор, предварительный просмотр, сбой при второй записи и сохранение уникального текста.
