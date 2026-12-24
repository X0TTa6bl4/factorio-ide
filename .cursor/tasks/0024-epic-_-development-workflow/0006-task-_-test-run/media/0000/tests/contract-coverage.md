# Покрытие контракта TESTS 0006

Источник: `SUBTEST` / `test_w06.py`, сводка [p06-summary.json](runs/0100/1-p06/p06-summary.json).

**RED (TESTS):** осмысленный RED до реализации не зафиксирован: до появления `workflow.py test`, `dev/test-plan*` и `F_LOGIC_WORKSPACE_ROOT` отсутствующая реализация давала бы `unknown_command` / отсутствие файлов, а не контрактный отказ плана. Первый прогон P(06) в этой ветке — уже с реализацией (GREEN).

| Пункт контракта | AC | ID / вариант | Положительный исход | Отказ | Команда |
|---|---|---|---|---|---|
| План 150 / прогресс 125 | AC-01 | W06-01-a/b | 150/150, 125/150 на I-005 | mismatch | P(06) |
| Дубль завершения | AC-01 | W06-01-c | DUPLICATE / fail run | — | P(06) |
| Поля плана × discovery | AC-01 | W06-01-x | plan_discovery_mismatch | GREEN при совпадении | P(06) |
| FAIL продолжает план | AC-02 | W06-02-a | finished ≥ 2 | — | P(06) |
| TIMEOUT / heartbeat | AC-02 | W06-02-b..f | TIMEOUT, heartbeat 5/10 | — | P(06) |
| Замок / владение | AC-03 | W06-03-a/c/x | BLOCKED | — | P(06) |
| dev/f-logic test:plan | AC-01..03 | W06-f-logic-plan | exit 0, 150 FAST | — | P(06) |

Preview attempt 1: 20 файлов — [preview-includes.md](preview-includes.md).