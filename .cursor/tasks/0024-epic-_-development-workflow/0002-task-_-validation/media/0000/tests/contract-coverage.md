# Покрытие WF-02 → фактический журнал P(02) attempt 5

Источник: `SUBTEST` и `FAIL` в [p02.log](runs/0100/5-p02/p02.log), сводка [p02-summary.json](runs/0100/5-p02/p02-summary.json). Preview review 4: SHA-256 **`c783218852daaf626edc50d407fb234a5c5bad5d57f3b017a4219829f1e119f9`**. Digest review 5 считает управляющий по итоговым 11 входам после этой таблицы. Локальный `manifest.json` не используется как digest preview. Список входов — [preview-includes.md](preview-includes.md).

P(02): `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w02.py' -v` — **FAILED**, код 1, в логе 4.648 с (wall 4.722 с), лимит 180 с. 6 методов; **41** подтест (38 FAIL/RED, **3** PASS — admission mock: `W02-01-b-admission`, `W02-02-x-admission-deny`, `W02-02-x-admission-allow`); 3 `*_sensitivity` **PASS**.

## Сводка по AC

| AC | Метод | Подтестов | Sensitivity | Исход attempt 5 |
|---|---|---:|---|---|
| AC-01 | test_W02_01 | 20 | PASS | RED create unknown_command (19); PASS admission paired mock (1) |
| AC-02 | test_W02_02 | 8 | PASS | RED validate unknown_command (6); PASS admission paired mock (2) |
| AC-03 | test_W02_03 | 13 | PASS | RED validate unknown_command (12); RED scenarioKey/actor без продукта (1) |

## Пункт контракта → AC → ID → исход (журнал attempt 5)

| Пункт | AC | ID | Факт attempt 5 | Граница | Команда |
|---|---|---|---|---|---|
| create шаблонов | AC-01 | `W02-01-base-epic` | FAIL/RED unknown_command create | INVALID/2, data.op=create | P(02) |
| create STRICT | AC-01 | `W02-01-base-task-strict` | FAIL/RED unknown_command | то же | P(02) |
| create STANDARD | AC-01 | `W02-01-base-task-standard` | FAIL/RED unknown_command | то же | P(02) |
| create LIGHT | AC-01 | `W02-01-base-task-light` | FAIL/RED unknown_command | то же | P(02) |
| create step | AC-01 | `W02-01-base-step` | FAIL/RED unknown_command | то же | P(02) |
| create fix-up | AC-01 | `W02-01-base-fixup` | FAIL/RED unknown_command | то же | P(02) |
| create tests-step | AC-01 | `W02-01-base-tests-step` | FAIL/RED unknown_command | то же | P(02) |
| повтор / replay | AC-01 | `W02-01-a` | FAIL/RED unknown_command (first create) | байты маркера не достигнуты | P(02) |
| bug/matrix/validate | AC-01 | `W02-01-b-validate` | FAIL/RED unknown_command create | validate не вызван | P(02) |
| draft→planned | AC-01 | `W02-01-b-admission` | **PASS** | paired mock allow внутри варианта; продукт читается после IMPLEMENTATION | P(02) |
| kind epic | AC-01 | `W02-01-x-epic` | FAIL/RED unknown_command | то же | P(02) |
| kind task | AC-01 | `W02-01-x-task` | FAIL/RED unknown_command | то же | P(02) |
| kind bug | AC-01 | `W02-01-x-bug` | FAIL/RED unknown_command | то же | P(02) |
| kind step | AC-01 | `W02-01-x-step` | FAIL/RED unknown_command | то же | P(02) |
| kind tests-step | AC-01 | `W02-01-x-tests-step` | FAIL/RED unknown_command | то же | P(02) |
| kind fix-up | AC-01 | `W02-01-x-fix-up` | FAIL/RED unknown_command | то же | P(02) |
| kind test-case | AC-01 | `W02-01-x-test-case` | FAIL/RED unknown_command | то же | P(02) |
| kind test-matrix | AC-01 | `W02-01-x-test-matrix` | FAIL/RED unknown_command | то же | P(02) |
| parent symlink | AC-01 | `W02-01-x-parent-symlink` | FAIL/RED unknown_command | байты дерева задачи (ожид.) | P(02) |
| slug traversal | AC-01 | `W02-01-x-slug-traversal` | FAIL/RED unknown_command | байты дерева задачи (ожид.) | P(02) |
| validate база | AC-02 | `W02-02-base` | FAIL/RED unknown_command validate | data.op=validate | P(02) |
| карта шага MD | AC-02 | `W02-02-a` | FAIL/RED unknown_command | MAP-STEP (ожид.) | P(02) |
| битая ссылка | AC-02 | `W02-02-b` | FAIL/RED unknown_command | LINK-MD (ожид.) | P(02) |
| нет файла шага | AC-02 | `W02-02-c` | FAIL/RED unknown_command | FILE-STEP (ожид.) | P(02) |
| три нарушения | AC-02 | `W02-02-x-validate` | FAIL/RED unknown_command | MAP-STEP, CONTRACT-ANCHOR, WRITE-SCOPE (ожид.) | P(02) |
| допуск deny | AC-02 | `W02-02-x-admission-deny` | **PASS** | paired mock deny внутри варианта | P(02) |
| repair validate | AC-02 | `W02-02-x-repair-validate` | FAIL/RED unknown_command | OK (ожид.) | P(02) |
| допуск allow | AC-02 | `W02-02-x-admission-allow` | **PASS** | paired mock allow внутри варианта | P(02) |
| validate база | AC-03 | `W02-03-base` | FAIL/RED unknown_command | OK (ожид.) | P(02) |
| дубликат ID | AC-03 | `W02-03-a` | FAIL/RED unknown_command | DUP-CASE (ожид.) | P(02) |
| критерий без кейса | AC-03 | `W02-03-b` | FAIL/RED unknown_command | CRIT-UNCOVERED (ожид.) | P(02) |
| цикл | AC-03 | `W02-03-c` | FAIL/RED unknown_command | DEP-CYCLE (ожид.) | P(02) |
| таймаут | AC-03 | `W02-03-d` | FAIL/RED unknown_command | TIMEOUT-MISSING (ожид.) | P(02) |
| R2+тест+выборка | AC-03 | `W02-03-x-drop-R2-with-test` | FAIL/RED unknown_command | REQ-R2 (ожид.) | P(02) |
| только negative | AC-03 | `W02-03-x-drop-negative` | FAIL/RED unknown_command | REQ-R1-NEG (ожид.) | P(02) |
| только positive | AC-03 | `W02-03-x-drop-positive` | FAIL/RED unknown_command | REQ-R2-POS (ожид.) | P(02) |
| только selection | AC-03 | `W02-03-x-drop-selection` | FAIL/RED unknown_command | REQ-R2-SEL (ожид.) | P(02) |
| opposite scenarioKey | AC-03 | `W02-03-x-opposite` | FAIL/RED unknown_command | REQ-R2 (ожид.) | P(02) |
| scenarioKey × actor | AC-03 | `W02-03-x-scenarioKey-actors` | FAIL/RED | mock эталона и glued-контроль прошли; без validate/admission явный RED, не PASS. На GREEN: opposite при той же роли INVALID/deny, при другой роли OK/allow | P(02) |
| actor orchestrator | AC-03 | `W02-03-x-actor-orchestrator` | FAIL/RED unknown_command | DENIED/3 (ожид. после CLI) | P(02) |
| actor executor | AC-03 | `W02-03-x-actor-executor` | FAIL/RED unknown_command | DENIED/3 (ожид. после CLI) | P(02) |

Исправление T02-6 (попытка 5): на GREEN `W02-03-x-scenarioKey-actors` добавляет opposite probe с той же и с другой ролью; склейка без actor даёт INVALID/deny там, где ожидается OK/allow. На TESTS RED — явный fail. DENIED для orchestrator/executor сохранён.
