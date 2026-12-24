# WF-10 → AC → ID (0012)

| Пункт | AC | ID / вариант | Положительный исход | Отказ | Команда |
|---|---|---|---|---|---|
| Три режима | AC-01 | W12-01-a | close_ready STRICT | tests_not_ready | P(12) |
| STANDARD финал | AC-01 | W12-01-b | final_green_missing | — | P(12) |
| LIGHT доказательство | AC-01 | W12-01-c | missing_evidence → close_ready | — | P(12) |
| config без записи | AC-01 | W12-01-x | INVALID push, seq gate | — | P(12) |
| Обрыв register | AC-02 | W12-02-a | WAIT/BLOCKED, seq сохранён | — | P(12) |
| Повтор next | AC-02 | W12-02-b | WAIT replay | — | P(12) |
| Fix-up M-21 | AC-02 | W12-02-c | FIX | — | P(12) |
| Неизвестный исход | AC-02 | W12-02-d | BLOCKED/WAIT | — | P(12) |
| Устаревшая сводка | AC-02 | W12-02-x | decisionRefs сохранены | — | P(12) |
| Допуск после APPROVED | AC-03 | W12-03-a | dependent OK | ARCHITECTURE_REQUIRED | P(12) |
| Устаревший APPROVED | AC-03 | W12-03-b | approval None | — | P(12) |
| Снимок 0024 | AC-03 | W12-03-c | хеши совпали, нет 0023 | — | P(12) |
| Исторический 0023 | AC-03 | W12-03-d | abc на стенде | — | P(12) |
| Статистика в пакете | AC-03 | W12-03-x | JSON=Markdown | — | P(12) |
| A1/A3/A4 | — | P(01)+P(13) | GREEN | — | P(12) |
| A2/A5/A6 | — | P(14) sample | GREEN | — | P(12) |

Preview attempt 1: 30 файлов — [preview-includes.md](preview-includes.md).