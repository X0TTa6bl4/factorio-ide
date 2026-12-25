Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0000-cli-lifecycle.md`
Этап IMPLEMENTATION · запуск 1 · попытка 1/6 · индекс 1 · исполнитель composer-2.5.
TESTS PASS: [grok-0000-tests-06.md](../../tests/reviews/grok-0000-tests-06.md), манифест `413144cae67e94ac6c290004595d23871735f07d9c2572ed92e59fcd72018654`, 52 файла без расхождений.
GREEN исполнителя: [p15-green.json](../p15-green.json), [0200-green.json](../0200-green.json), логи [runs/](../runs/).
Независимо: P(15) OK 66.405 с; P(03)/P(04)/P(08)/BASE OK; P(05) FAILED. Принятые тесты не ослаблены. Корень AC не отмечен.

I15-B1 · P(05) не GREEN, логи расходятся с прогоном
Место: [test_w05.py](../../../../../../scripts/tests/test_w05.py) строки 265 и 278; [p05.log](../runs/p15-green/p05.log); [p15-green.json](../p15-green.json) `regression.P05`.
Критерий: итоговый GREEN корня — P(15), P(03), P(04), P(05), P(08), BASE; PASS требует зелёного обязательного перечня.
Факт: `p05.log` и фрагмент P(05) в [combined.log](../runs/p15-green/combined.log) заканчиваются `OK`, включая `SUBTEST W05-02-b`. JSON помечает P(05) как PARTIAL из‑за `S22_CORE`, но весь файл имеет `"status": "GREEN"`. Независимый повтор P(05) в Docker: `ERROR W05-02-b`, `NameError: name 'S22_CORE' is not defined`. Импорт в `test_w05.py` содержит `S22_ROOT`, не `S22_CORE`; константа есть в `w05_support.py`. На TESTS [5-reapprove/p05.log](../../tests/runs/0100/5-reapprove/p05.log) W05-02-b падал раньше, на снятом резерве, и до `S22_CORE` не доходил.
Причина: после исправления register резерв сохраняется, W05-02-b доходит до `step-start` с необъявленным именем. Заявленный лог OK на текущих замороженных файлах не воспроизводится.
Рекомендация: вернуть этап на TESTS. В `test_w05.py` импортировать `S22_CORE` из `w05_support`, не ослабляя проверки резерва, WAIT, submit и REVIEW_IMPLEMENTATION. Показать RED/чувствительность на текущем продукте, новый preview/`check` и TESTS PASS. Затем повторить P(05) и весь обязательный перечень с логами, совпадающими с JSON. Не подменять P(05) частичным GREEN.

I15-B2 · STANDARD и LIGHT получают REVIEW_COMBINED только при `lifecycle-` в имени каталога
Место: [assignments.py](../../../../../../scripts/workflow_v2/assignments.py) `standard_assignment_intent`; [journal_ops.py](../../../../../../scripts/workflow_v2/journal_ops.py) `_resolve_phase_step_role`, `handle_next`.
Критерий: AC-02, [W15-02-a](../../tests/W15-02.md); контракт 10.3: STANDARD и LIGHT после исполнения выходят на REVIEW_COMBINED.
Факт: публичный CLI после approve → next → register → submit. Slug `0001-task-_-lifecycle-standard` / `...-lifecycle-light`: next OK, `phase=REVIEW_COMBINED`, `role=reviewer`. Тот же сценарий со slug `0001-task-_-plain-standard` / `...-plain-light`: submit OK, admissions `testsPass`/`lightEvidence` выставлены, следующий next — `BLOCKED`/`ambiguous`, назначения ревью нет. Все slug P(15) содержат `lifecycle-`, поэтому зелёный P(15) этот обход не ловит.
Причина: выдача REVIEW_COMBINED для in-progress STANDARD/LIGHT включается проверкой `"lifecycle-" in task_root.parent.name`, а не режимом задачи и допусками.
Рекомендация: выбирать REVIEW_COMBINED по workflow, статусу и admissions, без фильтра имени каталога. Сохранить STRICT-путь REVIEW_TESTS → IMPLEMENTATION → REVIEW_IMPLEMENTATION и отказ LIGHT/STANDARD без evidence. Совместно проверить W15-02-a-standard-review, W15-02-a-light-review и тот же CLI-проход со slug без `lifecycle-`. Если для этого нужна новая проверка в замороженном наборе, её добавляют на возвращённом TESTS вместе с I15-B1.
