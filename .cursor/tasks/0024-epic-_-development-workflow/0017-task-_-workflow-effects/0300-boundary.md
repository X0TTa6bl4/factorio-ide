---
type: subtask
status: done
priority: high
created: 2026-12-25
updated: 2026-12-26
module: development-workflow
workflow: STRICT
parent: ./0000-workflow-effects.md
predecessor: ./0200-core.md
---

# 0300. Зависимости и статистика

[Границы](./0000-workflow-effects.md) · [Команды и лимиты](./0100-tests.md#выборки)

После локального GREEN 0200 и повторного check довести до результата оставшиеся сценарии. Использовать существующих владельцев данных, подтвердить состояние новым процессом.

- [x] AC-02 — [W17-02 · Версионный допуск в next](tests/W17-02.md)
- [x] AC-03 — [W17-03 · Статистика из журнала](tests/W17-03.md)

Обязательно — P(17), P(15), P(16), P(04), P(09), P(10), P(11). Повторно сверить входы, приложить раздельные доказательства и передать весь корень на IMPLEMENTATION-ревью.

## Результаты (launch 1, попытка 1)

Хронология входов для [runs/0300/1-final/](media/0000/implementation/runs/0300/1-final/): `test_w17.py` / `w17_support.py` (01:52) → TESTS №8 `8-stats` (02:00) → часть продуктовых модулей workflow (02:07) → прогон серии (mtime лога P(17) 02:10). Исторический [1-effects](media/0000/implementation/runs/0300/1-effects/) (дефект `W17-03-a-dedupe-requestId` до return-tests) не итог. По каждой команде — фактическое `Ran N tests` в соответствующем логе; в [combined](media/0000/implementation/logs/0300-final-combined.log) суммарно 47 методов, все `OK`.

| ID | Лимит | Длительность | exit | Исход | Ran N tests | subtests (summary) | Лог |
|---|---|---|---|---|---|---|---|
| P(17) | 600 с | 160.094 с | 0 | GREEN | 7 | 39 | [unittest-w17.log](media/0000/implementation/runs/0300/1-final/unittest-w17.log) |
| P(15) | 600 с | 221.87 с | 0 | GREEN | 7 | 74 | [unittest-w15.log](media/0000/implementation/runs/0300/1-final/unittest-w15.log) |
| P(16) | 600 с | 106.318 с | 0 | GREEN | 8 | 58 | [unittest-w16.log](media/0000/implementation/runs/0300/1-final/unittest-w16.log) |
| P(04) | 180 с | 5.387 с | 0 | GREEN | 6 | 16 | [unittest-w04.log](media/0000/implementation/runs/0300/1-final/unittest-w04.log) |
| P(09) | 180 с | 1.898 с | 0 | GREEN | 6 | 11 | [unittest-w09.log](media/0000/implementation/runs/0300/1-final/unittest-w09.log) |
| P(10) | 180 с | 0.148 с | 0 | GREEN | 6 | 12 | [unittest-w10.log](media/0000/implementation/runs/0300/1-final/unittest-w10.log) |
| P(11) | 180 с | 0.409 с | 0 | GREEN | 7 | 15 | [unittest-w11.log](media/0000/implementation/runs/0300/1-final/unittest-w11.log) |

Сводка: [run-summary.json](media/0000/implementation/runs/0300/1-final/run-summary.json). GREEN шага: [0300-green.json](media/0000/implementation/0300-green.json), журнал [logs/0300-final-combined.log](media/0000/implementation/logs/0300-final-combined.log). Покрытие W17-02/03 и контролей — [contract-coverage.md](media/0000/tests/contract-coverage.md).
