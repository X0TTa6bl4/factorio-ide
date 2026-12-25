Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/0000-test-evidence.md`
Этап IMPLEMENTATION · запуск 1 · попытка 1/6 · review 1 · исполнитель composer-2.5.
Полное ревью шагов 0200 и 0300. Предыдущая сводка цикла: [grok-0000-tests-11.md](../../tests/reviews/grok-0000-tests-11.md). Открытых TESTS ID на входе не было.
Версия проверок: независимый `check` манифеста [manifest-launch-02.json](../../tests/manifest-launch-02.json) — `status=ok`, review 11, 75 файлов, SHA256 `b06d974cd753dc661052fa6397c5afa24e30fba94eddc1885d773d4f6a69fa3b`. Хеши `test_w16.py`, `w16_support.py`, `test_w06.py`, `w06_support.py`, `test_w07.py`, `test_w15.py`, `w15_support.py`, `test_workflow.py` совпали с манифестом.
Заявленный GREEN: [p16-green.json](../p16-green.json), [0200-green.json](../0200-green.json), [0300-green.json](../0300-green.json), логи [logs/](../logs/). По журналам verify: P(16,01+02) 5 OK; P(16) 8 OK; P(06) 7 OK; P(07) 6 OK; P(15) 7 OK; BASE 13/11/24 OK; RUN 46 pass; ARC 6 pass. Пустого `Ran 0 tests` в verify-логах нет. Самоотчёт GREEN не принят: ниже независимые контроли CLI.

I16-B1 · W16-03-b-fail и W16-03-b-skip не исполняют назначенный FAIL/SKIP
Место: [test_w16.py](../../../../../../../scripts/tests/test_w16.py) `W16-03-b-fail` и `W16-03-b-skip`; [W16-03.md](../../../../tests/W16-03.md) пункт b.
Критерий: перед `step-complete` заменить исход на FAIL или SKIP при неизменных ID; отказ должен относиться к этому исходу. Принятые проверки после IMPLEMENTATION должны наблюдать назначенный путь без `planPath`/`planEnv`.
Факт: оба варианта вызывают `prepare_strict_two_step_task` без `materialize_w16_assignment_plan`, затем `test` с `task`, `selectionId` `SEL-W16-03-FAIL`/`SEL-W16-03-SKIP`, чужим `planPath` и `planEnv`. В `plan.json` стенда остаются `SEL-W90-01` и `SEL-W90-02`. Независимый повтор запроса `W16-03-b-fail`: `BLOCKED`/`test_selection_unknown`, файлов events/results нет, finish FAIL нет. `guard_w16_cli` проверяет только конверт; `_refuse_progress` принимает любой не-OK `step-complete`. Поэтому [p16-full-verify.log](../logs/p16-full-verify.log) показывает subtest ok без реального FAIL/SKIP.
Причина: отрицательные комплекты W16-03-b остались на пути TESTS с `planPath`, тогда как продукт теперь выбирает план по назначению. Возврат на TESTS: материализовать назначенную выборку FAIL и SKIP, вызвать `test` с `selectionId`, `scope`, `phase` без подмены плана и окружения, потребовать терминальный FAIL/SKIP в событиях CLI и отказ `step-complete`/`submit` именно из-за этого исхода. Сохранить положительную цепочку W16-03-a, смешанные runId/eventsPath, LIGHT и запрет синтеза при отсутствии файлов CLI. После нового TESTS PASS повторить P(16) и обязательный GREEN.

I16-B2 · FAIL и SKIP закрывают шаг и принимаются submit
Место: [evidence.py](../../../../../../../scripts/workflow_v2/evidence.py) `validate_step_evidence`, `verify_results_report`, `reconcile_submit`, `handle_submit`; [journal_ops.py](../../../../../../../scripts/workflow_v2/journal_ops.py) `handle_step_complete`.
Критерий: [W16-03.md](../../../../tests/W16-03.md) b — нет ложного done; [stage-10-effects.md](../../../../../../../docs/v2/stage-10-effects.md) 10.4 — принимать только комплекты, где все исходы PASS; SKIP не закрывает обязательный кейс. [0300-boundary.md](../../../../0300-boundary.md) — сверить комплект до `step-complete` и `submit`.
Факт: независимый назначенный прогон `SEL-W16-FAIL` без `planPath`: CLI `FAILED`/`test_failed`, finish `W16-CTL-FAIL=FAIL`, results содержат outcome FAIL. Затем `step-complete` с полным комплектом CLI вернул `OK`/`accepted`, статус шага `done`. `submit` того же results вернул `OK`/`submitted`. Назначенный `SEL-W16-SKIP`: CLI `FAILED`/`test_terminal_skip_cancel`, finish SKIP; `step-complete` снова `OK`/`accepted`, шаг `done`. Сверка ключей не читает outcomes.
Причина: `verify_results_report` и `reconcile_submit` сравнивают мультимножества ключей и не требуют PASS. `handle_step_complete` принимает evidence при пустом списке issues.
Рекомендация: отклонять `step-complete` и `submit`, если любой терминальный исход не PASS, включая FAIL, SKIP, CANCELLED, MISSING. Сохранить отказ по digest, runId, assignment, смешанному комплекту и LIGHT без подтверждения. Совместно проверить I16-B1: реальный FAIL и SKIP с CLI-файлами не дают done и не назначают ревью; положительный PASS на той же базе проходит.

I16-B3 · test не связывает expectedSeq
Место: [workflow.py](../../../../../../../scripts/workflow.py) ветка `op == "test"`; [operations.py](../../../../../../../scripts/workflow_v2/operations.py) `handle_test_op`; [test_run.py](../../../../../../../scripts/workflow_v2/test_run.py) `handle_test`.
Критерий: [0200-core.md](../../../../0200-core.md) — вход test связывать с текущими seq; [stage-10-contract.md](../../../../../../../docs/v2/stage-10-contract.md) — устаревший expectedSeq не выполняет операцию.
Факт: `workflow.py` передаёт в `handle_test_op` actor, requestId, epic, task, step и payload; `expectedSeq` не передаётся. Независимый запрос назначенного `SEL-W16-01` с `expectedSeq=0` при текущем seq=4 выполнил прогон: ответ `FAILED`/`test_failed`, seq ответа 0, контейнерный запуск состоялся.
Причина: операция test не сверяет expectedSeq с журналом до эффекта.
Рекомендация: передавать expectedSeq из конверта в обработчик test и отклонять устаревшее значение до выбора плана и Docker. Сохранить текущий отказ BLOCKED при занятом замке и чужом владельце. Проверить повтор с актуальным seq на той же базе.

I16-B4 · test не сверяет выборку с активным шагом
Место: [test_context.py](../../../../../../../scripts/workflow_v2/test_context.py) `resolve_assigned_test_plan`; [w16_support.py](../../../../../../../scripts/tests/w16_support.py) `run_test_op` не кладёт `step` в конверт.
Критерий: [0200-core.md](../../../../0200-core.md) — связывать test с текущим шагом и разрешённой выборкой; молчаливое расширение запрещено.
Факт: при `step_id is None` код ищет шаг, в котором объявлена selectionId, и проверяет только этот шаг. Активный `activePackage.step` не сравнивается. `_step_allows_selection` при отсутствии совпавшего шага возвращает True. Запрос без step может исполнить выборку другого шага, пока открыт текущий.
Причина: разрешение выборки берётся из объявления selection, а не из активного шага назначения.
Рекомендация: требовать совпадение selection с активным шагом пакета; при отсутствии step в запросе брать шаг из назначения, а не из первого совпадения в plan.steps. Неизвестная или чужая шагу выборка — отказ до старта. Сохранить `scope=task` для итоговой выборки W16-03-a. Проверить отказ выборки шага 0300, пока активен 0200, и положительный прогон выборки текущего шага.

I16-B5 · продукт удаляет f-logic-tests по имени
Место: [test_run.py](../../../../../../../scripts/workflow_v2/test_run.py) `_cleanup_owned_container`.
Критерий: [W16-02.md](../../../../tests/W16-02.md) b — удалять только собственный контейнер по сохранённому ID после сверки владельца и runId; если имя занято заменой, её не трогать. 10.4 — подтверждать владение по runId, метке и Docker ID. Поручение ревью: удаление только по ID.
Факт: после inspect по имени `f-logic-tests` и совпадения `ownerRunId` код вызывает `docker rm -f` с именем контейнера, не с подтверждённым ID. Фикстуры [w06_support.py](../../../../../../../scripts/tests/w06_support.py) `dispose_tests_container_fixture` удаляют по ID; этот запрет сохранить. Restart в [test_w16.py](../../../../../../../scripts/tests/test_w16.py) останавливает свой контейнер по сохранённому `container_a_id`.
Причина: очистка продукта опирается на имя после проверки владельца и не использует ID из inspect/lock.
Рекомендация: после сверки владельца, runId и ID удалять только этот ID. Если имя уже указывает на другой ID, чужой контейнер не останавливать. Сохранить BLOCKED/`container_owner_mismatch` без старта и удаление фикстур только по ID. Совместно проверить W16-02-b, timeout-recovery и отсутствие своего контейнера после штатного завершения.
