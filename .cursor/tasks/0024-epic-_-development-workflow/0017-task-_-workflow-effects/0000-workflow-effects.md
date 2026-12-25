---
type: task
status: done
priority: high
created: 2026-12-25
updated: 2026-12-26
module: development-workflow
workflow: STRICT
parent: ../0000-development-workflow.md
predecessor: ../0016-task-_-test-evidence/0000-test-evidence.md
---

# 0017. Коммит, архитектурный допуск и статистика

B2, B3, M3 · WF-08–09 и локальная фиксация WF-03 · [Предшественник](../0016-task-_-test-evidence/0000-test-evidence.md) · [Порядок исправлений](../0000-development-workflow.md#исправления-после-аудита)

На d99655c close заканчивается close_ready, architecture отсутствует, stats доверяет произвольному файлу. Подключить имеющиеся реализации к журналу эпика. В Git проверять только временный стенд. В рабочей очереди локальный коммит по-прежнему выполняет управляющий.

Область реализации относительно .cursor/scripts/ и корня проекта для dev/ — workflow.py, workflow_v2/{envelope,operations,journal_ops,journal,workflow,close_git,architecture,statistics,revision}.py. Сохранить действующую очередь. Отдельное задание на весь корень, собственные артефакты и две независимые проверки.

## Критерии приёмки

- [x] AC-01 — [W17-01 · Один коммит и восстановление](tests/W17-01.md) · 0200
- [x] AC-02 — [W17-02 · Версионный допуск в next](tests/W17-02.md) · 0300
- [x] AC-03 — [W17-03 · Статистика из журнала](tests/W17-03.md) · 0300

## План

- [x] [0100. Общий TESTS](./0100-tests.md)
- [x] [0200. Настоящий close и квитанция](./0200-core.md)
- [x] [0300. Зависимости и статистика](./0300-boundary.md)

Итоговый GREEN — P(17), P(15), P(16), P(04), P(09), P(10), P(11). Переход после сверки обоих PASS, close и локального коммита. Результат — NOT_RUN.

Приёмка 0000 — [TESTS](./media/0000/tests/reviews/grok-0000-tests-08.md) · [IMPLEMENTATION](./media/0000/implementation/reviews/grok-0000-implementation-01.md) · [GREEN](./media/0000/implementation/0300-green.json)
