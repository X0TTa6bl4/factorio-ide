# Покрытие контракта TESTS 0007

Источник: `SUBTEST` / `test_w07.py`, сводка [p07-summary.json](runs/0100/1-p07/p07-summary.json).

**RED (TESTS):** `W07-01-a` — отсутствует `workflow_v2.evidence` / `prove_tdd_red` (не ImportError как успех). Остальные ID на стенде support + адаптер 0006 (`test:plan`, JSONL) и `dev/architecture-import-boundaries.mjs`.

| Пункт контракта | AC | ID / вариант | Положительный исход | Отказ | Команда |
|---|---|---|---|---|---|
| TDD RED до IMP | AC-01 | W07-01-a | RED `evidence` missing | ложный PASS | P(07) |
| Чувствительность TDD | AC-01 | W07-01-b, sensitivity | paired PASS | — | P(07) |
| Инфра ≠ RED | AC-01 | W07-01-c | classify `infra` | contract RED | P(07) |
| Мутация байта | AC-01 | W07-01-d | JSON digest differs | — | P(07) |
| submit без preview/порта | AC-01 | W07-01-e | `unknown_command` / guard | — | P(07) |
| STANDARD 5 vs 6 | AC-01 | W07-01-f | sum paired | mutant fail | P(07) |
| Нормализация 0003 | AC-01 | W07-01-x | digest стабилен | — | P(07) |
| A/B multiset | AC-02 | W07-02-a | assigned=discovered=finished | mismatch | P(07) |
| Дубль A | AC-02 | W07-02-b | `assigned_vs_discovery` | — | P(07) |
| Неверный profile | AC-02 | W07-02-c | plan_discovery_mismatch | — | P(07) |
| REPAIR_EVIDENCE | AC-02 | W07-02-x | tamper detected, restore keys | — | P(07) |
| NOT_APPLICABLE | AC-03 | W07-03-a | scope + matrix | — | P(07) |
| Нет обяз. тестов | AC-03 | W07-03-b | FAIL missing_tests | — | P(07) |
| Запрещённое ребро | AC-03 | W07-03-c,d,x | violations / ok dynamic | ложный GREEN | P(07) |
| Ручной критерий | AC-03 | W07-03-e | PASS:manual / FAIL | BLOCKED config | P(07) |

| Критерий | Метод / ID | Исход attempt 1 | Наблюдение |
|---|---|---|---|
| AC-01 | test_W07_01 | 1 RED (`W07-01-a`) | product evidence port отсутствует |
| AC-01 | test_W07_01_sensitivity | PASS | TDD + STANDARD paired |
| AC-02 | test_W07_02 | PASS | ключи `\x00`→`|` из событий 0006 |
| AC-02 | test_W07_02_sensitivity | PASS | paired case keys |
| AC-03 | test_W07_03 | PASS | sample graph + applicability matrix |
| AC-03 | test_W07_03_sensitivity | PASS | paired keys |

Preview attempt 1: 23 файла — [preview-includes.md](preview-includes.md). Node внутри стенда через хостовый `node` / копию `dev/*` (образ f-logic без Python).