---
type: task
status: in-progress
priority: high
created: 2026-12-26
updated: 2026-12-26
parent: ../0000-workflow-tools.md
predecessor: ../0005-task-_-roles/0000-roles.md
workflow: STRICT
checks: python, verify
files: .cursor/scripts, dev/f-logic, dev/commands.mjs, dev/test-plan.mjs, dev/test-plan-cli.mjs, test/unit/test-plan.test.mjs
tests: .cursor/scripts/tests/test_workflow.py, test/unit/test-plan.test.mjs
---

# 0006. Очистка и сквозная проверка

Заменить прежнюю систему в рабочем дереве. Сохранить автономное выполнение тестов и проверку фактических результатов.

## Критерии приёмки

- [ ] Работает один CLI из трёх команд. Нет старой очереди, фиктивных допусков, неиспользуемых модулей, дублирующих команд и тестов удалённого поведения.

## Проверка

Пройти сценарий в отдельном проекте и сверить реальные изменения. Запустить полный Python discovery и штатную проверку проекта в Docker.
