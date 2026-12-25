---
type: subtask
status: done
priority: high
created: 2026-12-25
updated: 2026-12-26
module: development-workflow
workflow: STRICT
parent: ./0000-cli-lifecycle.md
predecessor: ./0200-core.md
---

# 0300. Ревью, возвраты и восстановление

[Границы](./0000-cli-lifecycle.md) · [Команды и лимиты](./0100-tests.md#выборки)

После локального GREEN 0200 и повторного check довести до результата оставшиеся сценарии. Использовать существующих владельцев данных, подтвердить состояние новым процессом.

- [x] AC-02 — [W15-02 · Бюджет и независимое решение](tests/W15-02.md)
- [x] AC-03 — [W15-03 · Восстановление без повторной выдачи](tests/W15-03.md)

Обязательно — P(15), P(03), P(04), P(05), P(08), BASE. Итог launch 2 (IMPLEMENTATION, attempt 2) — [p15-green-launch-02.json](media/0000/implementation/p15-green-launch-02.json), [combined.log](media/0000/implementation/runs/attempt-2/p15-green/combined.log), [p15.log](media/0000/implementation/runs/attempt-2/p15-0300/p15.log). IMPLEMENTATION PASS review 2. Исторический результат попытки 1, отклонён — [p15-green.json](media/0000/implementation/p15-green.json).

При повторе закрыть I15-B2 на основании режима, состояния и допусков. Проверить все ветви выдачи в assignments.py и journal_ops.py. Реализовать W15-03-d/e через общий журнал и бюджет V2. По I15-B1 приложить полный P(05) на исправленной версии и повторный итоговый GREEN без PARTIAL.
