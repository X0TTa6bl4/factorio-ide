---
type: task
status: done
priority: high
created: 2026-12-26
updated: 2026-12-26
parent: ../0000-workflow-tools.md
predecessor: ../0003-task-_-status/0000-status.md
workflow: STRICT
checks: python
files: .cursor/scripts/lib/check.py, .cursor/scripts/workflow.py
tests: .cursor/scripts/tests/test_check.py, .cursor/scripts/tests/support.py
---

# 0004. Обязательная проверка перед закрытием

Проверить подтверждения по явному плану, актуальность версии, завершение шагов и отсутствие открытых блокеров.

## Критерии приёмки

- [x] Один и тот же отказ в check и status done. Нет обхода, сетевых запросов, запуска агентов или изменения Git.

## Проверка

Потерять или подменить каждое доказательство по отдельности. Проверить актуальную и устаревшую версии, разные роли, возврат с ревью, все режимы и закрытие эпика.
