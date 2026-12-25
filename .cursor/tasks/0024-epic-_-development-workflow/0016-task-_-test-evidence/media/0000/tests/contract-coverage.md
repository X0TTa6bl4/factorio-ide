# Покрытие TESTS 0016 · launch 2

Попытка 1 / review 7: [7-w16/](runs/0100/7-w16/) (таблица не переписывалась).  
Попытка 2 / review 8: [8-w16/](runs/0100/8-w16/).  
Попытка 3 / review 9: [9-w16/](runs/0100/9-w16/).

## Попытка 1 (review 7, справка)

| Профиль | Итог | Лог |
|---------|------|-----|
| P(16) | exit 1, 29 FAIL | [p16.log](runs/0100/7-w16/p16.log) |
| W16-02 | exit 1, 10 FAIL | [w16-02-b4.log](runs/0100/7-w16/w16-02-b4.log) |
| P(06) | exit 1 | [p06.log](runs/0100/7-w16/p06.log) |
| P(07) | exit 1, 11 ERROR close | [p07.log](runs/0100/7-w16/p07.log) |
| P(15) | exit 1 | [p15.log](runs/0100/7-w16/p15.log) |
| BASE | exit 0 | [7-w16/](runs/0100/7-w16/) |

## Попытка 2 (review 8)

| Профиль | Команда | Лимит | Факт | Итог | Лог |
|---------|---------|-------|------|------|-----|
| P(16) | `discover -p test_w16.py -v` | 600 с | ~114 с | exit 1, 26 FAIL | [p16.log](runs/0100/8-w16/p16.log) |
| W16-02 ×2 | `unittest test_w16…test_W16_02 test_W16_02_repeat_clean_stand` из `.cursor/scripts/tests` | 600 с | ~81 с / прогон | exit 1, 10 FAIL | [w16-02-b4-r1.log](runs/0100/8-w16/w16-02-b4-r1.log), [r2](runs/0100/8-w16/w16-02-b4-r2.log) |
| P(06) | `-p test_w06.py` | 600 с | ~104 с | exit 1, 3 FAIL | [p06.log](runs/0100/8-w16/p06.log) |
| P(07) | `-p test_w07.py` | 600 с | ~9 с | exit 1, 1 FAIL (без ERROR close) | [p07.log](runs/0100/8-w16/p07.log) |
| P(15) | `-p test_w15.py` | 600 с | ~97 с | exit 1, 30 FAIL | [p15.log](runs/0100/8-w16/p15.log) |
| BASE manifest | `-p test_manifest.py` | 180 с | ~4 с | exit 0 | [base-manifest.log](runs/0100/8-w16/base-manifest.log) |
| BASE queue | `-p test_queue.py` | 180 с | ~3 с | exit 0 | [base-queue.log](runs/0100/8-w16/base-queue.log) |
| BASE workflow | `-p test_workflow.py` | 180 с | ~22 с | exit 0 | [base-workflow.log](runs/0100/8-w16/base-workflow.log) |

Preview (попытка 2): [runs/0100/8-w16/preview-includes.md](runs/0100/8-w16/preview-includes.md).

### Открытые ID → проверка

| ID | Статус попытки 2 | Примечание |
|----|------------------|------------|
| T16-B9 | Частично закрыт | `W16Stand.__enter__/__exit__`, finally restart; `W16-02-b` внутри `with`; P(07) без ERROR close |
| T16-B4 | Частично | Restart C, winner lock+owner; утечка слота снята; 10 FAIL в изолированном W16-02 |
| T16-B10 | В работе | `materialize_w16_assignment_plan`, step-start в `drive_assignment`; W16-03-a порядок; assign planPath |
| T16-B11 | В работе | FAST снят, submit+eventsPath; P(15) 30 FAIL |
| T16-B12 | Частично | Расширен `test_strict_epic_task_cli_protocol`; BASE workflow exit 0 |
| T16-B13 | Закрыт (состав) | Preview P(15) входы в `8-w16/preview-includes.md` |

## Попытка 3 (review 9)

| Профиль | Итог | Лог |
|---------|------|-----|
| P(16) | exit 1, 31 FAIL; мутации `W16-01-b-*` / `W16-03-b-*` в логе | [p16.log](runs/0100/9-w16/p16.log) |
| W16-02 ×2 | exit 1, 10 FAIL | [r1](runs/0100/9-w16/w16-02-b4-r1.log), [r2](runs/0100/9-w16/w16-02-b4-r2.log) |
| P(06) | **exit 0** | [p06.log](runs/0100/9-w16/p06.log) |
| P(07) | **exit 0** | [p07.log](runs/0100/9-w16/p07.log) |
| P(15) | **exit 0** | [p15.log](runs/0100/9-w16/p15.log) |
| P(02) | exit 1 | [p02.log](runs/0100/9-w16/p02.log) |
| P(04) | **exit 0** | [p04.log](runs/0100/9-w16/p04.log) |
| BASE manifest/queue | exit 0 | [base-*.log](runs/0100/9-w16/) |
| BASE workflow | exit 0 (check-commit до/после close) | [base-workflow.log](runs/0100/9-w16/base-workflow.log) |

Preview: [9-w16/preview-includes.md](runs/0100/9-w16/preview-includes.md).

## Попытка 4 (review 10)

Потребители изменённых помощников: `w16_support.py` → `test_w16.py`; `w15_support.py` → `test_w15.py`; `w06_support.py` → `test_w06.py`, `test_w16.py`.

| Профиль | Команда | Лимит | Факт | Итог | Лог |
|---------|---------|-------|------|------|-----|
| P(16) | `discover -p test_w16.py -v` | 600 с | 130.369 с | exit 1, 8 tests, 39 FAIL | [p16.log](runs/0100/10-w16/p16.log) |
| W16-02 ×2 | `discover -p test_w16.py -v -k test_W16_02` | 600 с | 81.415 с / 81.526 с | exit 1, 3 tests, 14 FAIL | [r1](runs/0100/10-w16/w16-02-b4-r1.log), [r2](runs/0100/10-w16/w16-02-b4-r2.log) |
| P(06) | `-p test_w06.py -v` | 600 с | 104.050 с | exit 1, 7 tests, 3 FAIL | [p06.log](runs/0100/10-w16/p06.log) |
| P(07) | `-p test_w07.py -v` | 600 с | 4.852 с | exit 1, 6 tests, 1 FAIL | [p07.log](runs/0100/10-w16/p07.log) |
| P(15) | `-p test_w15.py -v` | 600 с | 60.194 с | exit 1, 7 tests, 36 FAIL | [p15.log](runs/0100/10-w16/p15.log) |
| BASE manifest | `-p test_manifest.py -v` | 180 с | 4.245 с | exit 0, 13 OK | [base-manifest.log](runs/0100/10-w16/base-manifest.log) |
| BASE queue | `-p test_queue.py -v` | 180 с | 3.110 с | exit 0, 11 OK | [base-queue.log](runs/0100/10-w16/base-queue.log) |
| BASE workflow | `-p test_workflow.py -v` | 180 с | 23.470 с | exit 0, 24 OK | [base-workflow.log](runs/0100/10-w16/base-workflow.log) |

Preview: [10-w16/preview-includes.md](runs/0100/10-w16/preview-includes.md).

### Открытые ID → проверка попытки 4

| ID | Статус попытки 4 | Примечание |
|----|------------------|------------|
| T16-B14 | Прогоны исполнены | P(06)/P(07)/P(15) с `COMMAND:` и ненулевым `Ran N tests` |
| T16-B10 | RED продукта | Положительный `test` без `planPath`; CLI отвечает `test_plan_path` |
| T16-B4 | RED продукта | W16-02 с базы назначения; timeout/restart без старта тела, пока CLI требует `planPath` |
| T16-B11 | RED продукта | W15 не синтезирует отчёт при отказе назначенного `test` |
| T16-B12 | BASE зелёный | STRICT во временном каталоге; `test_workflow.py` 24 OK |

**TESTS: NOT_PASS** · `0100` / `0000`: **in-progress**

## Попытка 5 (review 11)

Потребители изменённых помощников: `w16_support.py` → `test_w16.py`; `w15_support.py` → `test_w15.py`; `w06_support.py` → `test_w06.py`, `test_w16.py`.

| Профиль | Команда | Лимит | Факт | Итог | Лог |
|---------|---------|-------|------|------|-----|
| P(16) | `discover -p test_w16.py -v` | 600 с | 131.007 с | exit 1, 8 tests, 39 FAIL | [p16.log](runs/0100/11-w16/p16.log) |
| W16-02 ×2 | `discover -p test_w16.py -v -k test_W16_02` | 600 с | 80.913 с / 80.497 с | exit 1, 3 tests, 14 FAIL | [r1](runs/0100/11-w16/w16-02-b4-r1.log), [r2](runs/0100/11-w16/w16-02-b4-r2.log) |
| P(06) | `-p test_w06.py -v` | 600 с | 99.951 с | exit 1, 7 tests, 3 FAIL | [p06.log](runs/0100/11-w16/p06.log) |
| P(07) | `-p test_w07.py -v` | 600 с | 4.305 с | exit 1, 6 tests, 1 FAIL | [p07.log](runs/0100/11-w16/p07.log) |
| P(15) | `-p test_w15.py -v` | 600 с | 55.250 с | exit 1, 7 tests, 36 FAIL | [p15.log](runs/0100/11-w16/p15.log) |
| BASE manifest | `-p test_manifest.py -v` | 180 с | 3.617 с | exit 0, 13 OK | [base-manifest.log](runs/0100/11-w16/base-manifest.log) |
| BASE queue | `-p test_queue.py -v` | 180 с | 2.761 с | exit 0, 11 OK | [base-queue.log](runs/0100/11-w16/base-queue.log) |
| BASE workflow | `-p test_workflow.py -v` | 180 с | 20.854 с | exit 0, 24 OK | [base-workflow.log](runs/0100/11-w16/base-workflow.log) |

Preview: [11-w16/preview-includes.md](runs/0100/11-w16/preview-includes.md).

### Открытые ID → проверка попытки 5

| ID | Статус попытки 5 | Примечание |
|----|------------------|------------|
| T16-B10 | RED продукта | После REVIEW_TESTS в коде есть save/check; шаги реализации сдают лог CLI; отдельно `SEL-W16-TASK`; смешанные варианты идут через ту же базу, что `W16-03-a`. Прогон обрывается на первом `test`: `test_plan_path`. Digest при отсутствии results не подставляется. |
| T16-B11 | RED продукта | Назначенный `test` W15 передаёт `scope` и `phase` текущего шага без `planPath`. Отказ без синтеза сохранён. LIGHT `W15-02-a-light-review` не в FAIL. P(15) повторён. |
| T16-B14 | Сохранён | P(06)/P(07)/P(15) с `COMMAND:` и ненулевым `Ran N tests` |
| T16-B4 | Сохранён, RED продукта | Два изолированных прохода W16-02; timeout/restart без старта тела, пока CLI требует `planPath` |
| T16-B12 | Сохранён, BASE зелёный | `test_workflow.py` 24 OK |
| T16-B9 / T16-B13 | Сохранены | Удаление контейнера только по ID |

**TESTS: NOT_PASS** · `0100` / `0000`: **in-progress**

## Попытка 6 (review 12, возврат после IMPLEMENTATION)

Потребитель изменённых проверок: `test_w16.py`. Помощники не менялись.

| Профиль | Команда | Лимит | Факт | Итог | Лог |
|---------|---------|-------|------|------|-----|
| P(16) | `discover -p test_w16.py -v` | 600 с | 165.510 с | exit 1, 8 tests, 2 FAIL | [p16.log](runs/0100/12-w16/p16.log) |
| W16-02 ×2 | `discover -p test_w16.py -v -k test_W16_02` | 600 с | 86.395 с / 89.087 с | exit 0, 3 tests, OK | [r1](runs/0100/12-w16/w16-02-b4-r1.log), [r2](runs/0100/12-w16/w16-02-b4-r2.log) |
| P(06) | `-p test_w06.py -v` | 600 с | 102.412 с | exit 0, 7 tests, OK | [p06.log](runs/0100/12-w16/p06.log) |
| P(07) | `-p test_w07.py -v` | 600 с | 8.468 с | exit 0, 6 tests, OK | [p07.log](runs/0100/12-w16/p07.log) |
| P(15) | `-p test_w15.py -v` | 600 с | 215.814 с | exit 0, 7 tests, OK | [p15.log](runs/0100/12-w16/p15.log) |
| BASE manifest | `-p test_manifest.py -v` | 180 с | 4.074 с | exit 0, 13 OK | [base-manifest.log](runs/0100/12-w16/base-manifest.log) |
| BASE queue | `-p test_queue.py -v` | 180 с | 3.069 с | exit 0, 11 OK | [base-queue.log](runs/0100/12-w16/base-queue.log) |
| BASE workflow | `-p test_workflow.py -v` | 180 с | 23.429 с | exit 0, 24 OK | [base-workflow.log](runs/0100/12-w16/base-workflow.log) |

Preview: [12-w16/preview-includes.md](runs/0100/12-w16/preview-includes.md).

### ID → проверка попытки 6

| ID | Статус попытки 6 | Примечание |
|----|------------------|------------|
| I16-B1 | Проверки исправлены | `W16-03-b-fail`/`skip` материализуют назначенную выборку, вызывают `test` с `selectionId`/`scope`/`phase` без `planPath`/`planEnv`, требуют терминальный FAIL/SKIP в событиях CLI |
| I16-B2 | RED продукта | После реального FAIL/SKIP `step-complete` возвращает OK |
| I16-B3 | Продукт не менялся | Отдельный RED в P(16) не проявился |
| I16-B4 | Продукт не менялся | Отдельный RED в P(16) не проявился |
| I16-B5 | Продукт не менялся | W16-02-b в P(16) и двух изолированных проходах прошёл; фикстуры удаляют контейнер по ID |
| W16-03-a / mixed / LIGHT | Сохранены | В P(16) не в списке FAIL; запрет синтеза при отсутствии файлов CLI сохранён |

**TESTS: NOT_PASS** · `0100` / `0000`: **in-progress**