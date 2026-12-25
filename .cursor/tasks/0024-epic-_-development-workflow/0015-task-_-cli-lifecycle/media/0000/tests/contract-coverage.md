# Покрытие контракта TESTS 0015 (launch 2, попытка 4)

Прогоны: `runs/0100/10-w15-r2-l4/` (review 10, первая попытка Grok в launch 2). Продукт не менялся.

## P(05) / I15-B1

**4.56 с, exit 0, GREEN.** Лог: `runs/0100/10-w15-r2-l4/p05.log`. В логе есть `SUBTEST W05-02-b`; `S22_CORE` импортирован в `test_w05.py`.

## P(15)

**114.50 с, exit 1, 10 субтест-FAIL.** Лог: `runs/0100/10-w15-r2-l4/unittest.log`. Сводка: `runs/0100/10-w15-r2-l4/summary.json`.

### Замечание review 9

| ID | Наблюдатель | Исход прогона |
|---|---|---|
| T15-B12 | WAIT при активном назначении до submit; неполный submit → не-OK / `repair_evidence`; резерв сохранён либо WAIT; next без REVIEW_COMBINED/reviewer, как W15-02-b; пустой `activePackage` после отклонённой сдачи не требуется | **GREEN** `W15-02-d-lifecycle-no-evidence`. Согласовано с GREEN `W15-02-b-repair-no-spend` |

### Закрытые ID без регрессии

| ID | Исход |
|---|---|
| I15-B1 | P(05) OK, `SUBTEST W05-02-b` |
| T15-B13 | GREEN `W15-02-d-strict-lifecycle` / `strict-plain` |
| T15-B14 | GREEN `W15-02-d-sensitivity-slug` |
| T15-B15 | наблюдатель L2 next требует OK; продукт RED `BLOCKED tests_not_ready` |
| T15-B16 | GREEN `W15-03-e-mid-tests-return` |

### Ключевые ID

| ID | Исход |
|---|---|
| W15-02-d-lifecycle-no-evidence | GREEN — неполный submit отклонён, REVIEW_COMBINED нет |
| W15-02-b-repair-no-spend | GREEN |
| W15-02-d-standard/light-lifecycle после полной сдачи | GREEN |
| W15-02-d-plain/custom, slug-observed | RED продукта — `ambiguous` vs lifecycle |
| W15-02-d-sensitivity-slug | GREEN |
| W15-03-d-return-new-launch | RED продукта — `tests_only.status` BLOCKED≠OK (`tests_not_ready`) |
| W15-03-e-mid-tests-return | GREEN |
| W15-03-e-no-owner/wrong-launch | GREEN |
| W15-03-e-bad-finding/revision/active | RED продукта — return без валидации |

Противоречий W15-02-a / W15-02-b / W15-02-d на неполной сдаче нет: неполный пакет не снимает резерв и не выдаёт reviewer.
