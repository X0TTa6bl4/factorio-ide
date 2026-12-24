# Покрытие контракта TESTS 0005

Источник: `SUBTEST` / `test_w05.py`, сводка `p05-summary.json`.

| Пункт контракта | AC | ID / вариант | Положительный исход | Отказ | Команда |
|---|---|---|---|---|---|
| Назначение по режиму/этапу | AC-01 | W05-01-a | REVIEW_TESTS / reviewer | — | P(05) |
| Повторный next | AC-01 | W05-01-b | WAIT + replay | — | P(05) |
| Неверная роль | AC-01 | W05-01-c | DENIED role_mismatch | — | P(05) |
| Config/capabilities | AC-01 | W05-01-x | digest A; BLOCKED без модели | — | P(05) |
| STANDARD FIX | AC-01 | W05-01-m21 | FIX / C-21 | — | P(05) |
| Смена исполнителя | AC-02 | W05-02-a/b | C-new / R-22 | — | P(05) |
| register identity | AC-02 | W05-02-x | DENIED mismatch | — | P(05) |
| new-launch | AC-03 | W05-03-a/b/c | L2 новые чаты; reason; reuse DENIED | — | P(05) |
| recovery чата | AC-03 | W05-03-d | BLOCKED → OK | — | P(05) |