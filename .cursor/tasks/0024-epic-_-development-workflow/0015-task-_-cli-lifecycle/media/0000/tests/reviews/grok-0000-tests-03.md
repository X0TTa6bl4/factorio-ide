Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0000-cli-lifecycle.md`
Этап: TESTS · запуск 1 · попытка 3/6 · сквозной индекс 3 · исполнитель composer-2.5
Предыдущая сводка: [grok-0000-tests-02.md](./grok-0000-tests-02.md). Открытые ID: T15-B1, B2, B3, B4, B5, B6, B7, B10. Закрытые ранее: T15-B8, T15-B9.
Объём: повтор после правки; методика W15 и переутверждение снова изменились, этап проверен полностью. Preview 52 пути, SHA256 `b15e425a50fc0bf82b2c78bc1f28f5b27f8decf4d522a25791031b7a1bc73dc3` совпал; продукт не входит. Входы P(08), включая фикстуры W08 и `w06_support.py`/`w07_support.py`, на месте.
Доказательства: [3-w15-r1/unittest.log](../runs/0100/3-w15-r1/unittest.log) (P(15), 23.996 с, exit 1, 51 FAIL), [3-reapprove](../runs/0100/3-reapprove/), [contract-coverage.md](../contract-coverage.md). RED approve без `planned` сохранён. T15-B8/B9 без регрессии: create, deny-etalon, `assert_cli`. Закрыты T15-B2 (register, digest байт, PASS только из admissions), T15-B4 (return после confirm PASS), T15-B5 (eventPublished и freeze проекции), T15-B10. Ниже — незакрытые ID: после 0015 часть утверждений не достигнет GREEN.

## T15-B7. PASS в W04/W05 подаётся неполной сводкой

- Место: `test_w04.py` `cli_review_pass`; `test_w05.py` W05-01-x; [p04b.log](../runs/0100/3-reapprove/p04b.log); [stage-10-effects.md](../../../../../../docs/v2/stage-10-effects.md) §0008; T15-B7
- Критерий: переутверждённый CLI review должен принимать ту же полную сводку, что W15-03-b; неполный PASS отклоняется. P(04) и P(05) входят в GREEN 0015.
- Факт: `cli_review_pass` и W05-01-x пишут `{schema, verdict, task[, phase]}` и требуют OK плюс запись PASS. Контракт требует поля schema, task, phase, launch, assignment, executorId, reviewerId, attempt, reviewIndex, revision, base, previous, verdict, filesChecked, omitted, criteria, cases, counts, findings. W15 для PASS использует полную фикстуру. Текущий RED — `unknown_command`. После появления `review` W04-01-c/e/x, W04-02-x и W05-01-x получат отказ комплектности, тогда как W15-03-b с полной сводкой ждёт PASS. W05-02-b после WAIT теперь делает submit — это согласовано с резервом.
- Причина: заглушку seed заменили вызовом review, но ожидание OK относится к сводке, которую контракт PASS принимать не должен.
- Рекомендация: для положительного CLI PASS в W04/W05 подавать полную сводку с фактическим digest, assignment и зарегистрированным вызовом; неполный PASS оставить отрицательным контролем. Seed в W04-01-d сохранить только если это явно отделённое условие запрещённых рёбер, не путь выдачи IMPLEMENTATION.
- Совместная проверка: P(15)+P(04)+P(05); W15-03-b-confirm, W04-01-c, W05-01-x.

## T15-B1. Серия review регистрирует ревьюера на FIX; REPAIR без вызова

- Место: `run_review_series`, `W15-02-b-repair-no-spend`; [W15-02](../../../../tests/W15-02.md); 7.6; T15-B1
- Критерий: серии 3+3/2+3/MISSED идут через CLI; после CHANGES_REQUIRED следующий вызов — FIX исполнителя; REPAIR до вызова не расходует ревью.
- Факт: после CR `next` при `status == OK` всегда вызывает `_register_reviewer`, даже если роль executor/FIX. Следующий review тогда не относится к назначенному ревьюеру. `repair-no-spend` вызывает review без register и требует reason из узкого списка; отказ может прийти из‑за неподтверждённого вызова, не из‑за комплектности. Сейчас RED на approve, серии не исполняются.
- Причина: помощник серии не различает назначение FIX и REVIEW; REPAIR не поставлен в состояние допущенного, но неполного пакета после register либо явно до вызова с верной причиной.
- Рекомендация: после CR регистрировать только фактическую роль из пакета; review слать лишь при role=reviewer. Для REPAIR: либо до вызова проверить неполный пакет без расхода, либо после register подать неполную сводку и сверить repair без роста reviewsConducted. Сохранить 6 CR для 3+3, 2+3, 8 MISSED, раздельный бюджет STRICT.
- Совместная проверка: W15-02-b и W08-03; W15-01-c (register не подменяет роль).

## T15-B3. STRICT/STANDARD submit требует `test`, стенд без `dev/f-logic`

- Место: `_drive_to_review`, `W15-02-a-review-implementation`; `handle_test`; W15Stand без `dev/f-logic`; [W15-02](../../../../tests/W15-02.md); задача 0015 (Docker — 0016); T15-B3
- Критерий: submit опирается на реальный результат действующего test либо ручной LIGHT. Проверка событий Docker принадлежит 0016.
- Факт: для не-LIGHT `_drive_to_review` вызывает `test` и требует существующий results.json. `handle_test` при отсутствии `dev/f-logic` возвращает ERROR `dev_entry_missing`. Временный Git W15Stand этот вход не копирует. После исправления approve сценарии W15-02-a/b/c и REVIEW_IMPLEMENTATION остановятся на test, не на submit. Вариант REVIEW_IMPLEMENTATION к тому же пишет PASS-сводку без task/assignment. LIGHT с ручным evidence допустим.
- Причина: выбран живой Docker-прогон в стенде, который его не содержит; 0015 не обязан исполнять Docker.
- Рекомендация: для STRICT/STANDARD подать согласованный файл результата с digest байт без обязательного Docker в этом стенде либо явно материализовать разрешённый вход test. В REVIEW_IMPLEMENTATION заполнить task/assignment как в confirm PASS. Сохранить REVIEW_TESTS / REVIEW_COMBINED / REVIEW_IMPLEMENTATION.
- Совместная проверка: W15-02-a с W05-02-b submit; LIGHT-ветка без test.

## T15-B6. Передача решений на new-launch проверяется на пустом значении

- Место: `W15-03-c-new-launch`; [W15-03](../../../../tests/W15-03.md); T15-B6
- Критерий: после остановки и ownerDecision сохранить историю, reviewIndex, передать решения и открытые замечания, обнулить локальные счётчики L2, не переиспользовать чат L1.
- Факт: `decisions_before` берётся из `decisions` или `openFindings` или `[]`. На L1 эти поля не заполняются. После new-launch сравнение с тем же пустым значением проходит без фактической передачи. L2, seq, reviewIndex, нулевые attemptsConsumed и отсутствие `C-l1` проверяются. Сейчас RED на approve.
- Причина: наблюдатель не создаёт решения/открытые ID до остановки, поэтому равенство пустых списков не подтверждает передачу.
- Рекомендация: до block зафиксировать известные решения или открытые ID публичным путём; после L2 сверить их наличие у нового запуска. Сохранить запрет чата L1 и replay.
- Совместная проверка: W15-03-c и W05-03-a.

Открытые ID: T15-B1, T15-B3, T15-B6, T15-B7. Закрыты на этой итерации: T15-B2, T15-B4, T15-B5, T15-B10. Без регрессии: T15-B8, T15-B9. Конфликта контракта 10.3–10.5 с кейсами W15 нет; расходятся полнота сводки W04/W05 и W15 и достижимость submit без Docker-стенда.
