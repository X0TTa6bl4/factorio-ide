# Покрытие контракта TESTS 0008

Источник: `SUBTEST` / `test_w08.py`, сводка [p08-summary.json](runs/0100/1-p08/p08-summary.json).

**RED (TESTS):** `W08-01-a` — отсутствует `workflow_v2.review` / `prove_review_red` (не ImportError как успех). После IMPLEMENTATION тот же ID даёт контрактный RED `prove_review_red`. Остальные ID — support + фикстуры + журнал 0003–0007.

| Пункт контракта | AC | ID / вариант | Положительный исход | Отказ | Команда |
|---|---|---|---|---|---|
| Пакет и RED | AC-01 | W08-01-a | RED incomplete / port | ложный PASS | P(08) |
| CHANGES_REQUIRED | AC-01 | W08-01-b | BLOCKER открыт | PASS | P(08) |
| CONTRACT/BLOCKED | AC-01 | W08-01-c | два вердикта | смешение | P(08) |
| Чувствительность | AC-01 | W08-01-sensitivity | paired | — | P(08) |
| Полный PASS / охват | AC-01 | W08-01-x | relatedChecks + files | неполный PASS | P(08) |
| Два дефекта | AC-02 | W08-02-a | 2 BLOCKER | — | P(08) |
| Сохранение B | AC-02 | W08-02-b | merge OPEN | потеря ID | P(08) |
| MISSED | AC-02 | W08-02-c | proof / отказ | id-only | P(08) |
| Производные | AC-02 | W08-02-d | rebuild index/cards | правка сводок | P(08) |
| Δ review/attempt | AC-02 | W08-02-e | (1,0) vs (1,1) | — | P(08) |
| Конфликт / MISSED x | AC-02 | W08-02-x | CONTRACT_CONFLICT | — | P(08) |
| Последний PASS | AC-03 | W08-03-a | 6-е ревью PASS | stop | P(08) |
| 8 без PASS | AC-03 | W08-03-b | stopped | 9-е | P(08) |
| Инфра / 2+3 | AC-03 | W08-03-c | infra_repeat, earlySwitch | — | P(08) |
| Маршрут 3+2+PASS | AC-03 | W08-03-d | GREEN / fail last | stop | P(08) |
| 7 MISSED + PASS | AC-03 | W08-03-e | 8-е PASS / 8 MISSED stop | — | P(08) |
| MISSED пары / repair | AC-03 | W08-03-x | deltas, 0 spend | — | P(08) |

| Критерий | Метод / ID | Исход attempt 1 (TESTS) | Наблюдение |
|---|---|---|---|
| AC-01 | test_W08_01 | 1 RED (`W08-01-a`) | нет `workflow_v2.review` |
| AC-01 | test_W08_01_sensitivity | PASS | paired verdict |
| AC-02 | test_W08_02 | PASS | происхождение + rebuild |
| AC-02 | test_W08_02_sensitivity | PASS | paired origin |
| AC-03 | test_W08_03 | PASS | бюджет 8 / 3+3 / infra |
| AC-03 | test_W08_03_sensitivity | PASS | paired budget |

Preview attempt 1: 31 файл — [preview-includes.md](preview-includes.md).