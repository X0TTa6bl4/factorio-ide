# Покрытие контракта TESTS 0004 (попытка 1)

Источник: `SUBTEST` и `FAIL` в [p04.log](runs/0100/1-p04/p04.log), сводка [p04-summary.json](runs/0100/1-p04/p04-summary.json).

CLI RED до реализации 0004: `next` не маршрутизирует in-progress STRICT/LIGHT — `BLOCKED`/`reason=ambiguous` вместо gate (`tests_not_ready`, `manifest_not_checked`, …); STANDARD `planned` стартует как W03 (`OK`/`reserved`) вместо снимка/фазы; `close`, `new-launch` — `INVALID`/`unknown_command`. Sensitivity: три `*_sensitivity` PASS (paired helpers).

| Пункт контракта | AC | ID / вариант | Положительный исход | Отказ | Наблюдаемая граница | Команда |
|---|---|---|---|---|---|---|
| STRICT: TESTS до IMPLEMENTATION | AC-01 | `W04-01-a` | gate `tests_not_ready` | premature impl | `next` | P(04) |
| STRICT: манифест save/check | AC-01 | `W04-01-b` | gate `manifest_not_checked` | без check | `next` | P(04) |
| STRICT: полный допуск | AC-01 | `W04-01-c` | `EXECUTE`/`IMPLEMENTATION`/`0200` | — | `next` data.action/phase | P(04) |
| Запрещённые рёбра | AC-01 | `W04-01-d-*` | DENIED без seq | чужая роль/ревизия | CLI | P(04) |
| Смена принятой фикстуры | AC-01 | `W04-01-e` | return TESTS, бюджеты | — | admissions + `next` | P(04) |
| Факт TESTS PASS (0003) | AC-01 | `W04-01-x-*` | IMPLEMENTATION без re-review; смена проверки → TESTS | digest | revision 0003 | P(04) |
| STANDARD: снимок RED | AC-02 | `W04-02-a` | gate snapshot | старт задачи | `next` | P(04) |
| STANDARD: локальный vs итоговый GREEN | AC-02 | `W04-02-b/c` | close/next gate | локальный GREEN | `close`/`next` | P(04) |
| STANDARD: два RED / return | AC-02 | `W04-02-x` | отзыв final GREEN | неверный снимок | `next` | P(04) |
| LIGHT: доказательство/close | AC-03 | `W04-03-a` | `missing_evidence` | `close` | `close` CLI | P(04) |
| BLOCKED/resume | AC-03 | `W04-03-b` | `blocked` затем OK resume | история | events | P(04) |
| new-launch | AC-03 | `W04-03-c` | новый launch | `unknown_command` | `new-launch` | P(04) |
| LIGHT: manual vs programmatic | AC-03 | `W04-03-x-*` | TDD gate | ручное без TDD | `next` | P(04) |

| Критерий | Метод / ID | Исход attempt 1 | Наблюдение |
|---|---|---|---|
| AC-01 | test_W04_01 | 7 RED | `ambiguous` вместо gate; `step-start` revision → `ambiguous` |
| AC-01 | test_W04_01_sensitivity | PASS | paired gate/assignment/close |
| AC-01 | `W04-01-d-orchestrator-approve`, `W04-01-d-executor-next` | FAIL/RED | `unknown_command` или guard |
| AC-02 | test_W04_02 | 4 RED | W04-02-a `OK/reserved`; остальные gate/`close` unknown |
| AC-02 | test_W04_02_sensitivity | PASS | paired gate/assignment |
| AC-03 | test_W04_03 | 5 RED | `close`/`new-launch` unknown; `ambiguous` vs gate |
| AC-03 | test_W04_03_sensitivity | PASS | paired close/gate |

Preview attempt 1: 19 файлов — [preview-includes.md](preview-includes.md).