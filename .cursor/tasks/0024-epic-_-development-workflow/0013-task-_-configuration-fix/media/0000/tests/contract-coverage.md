# Покрытие WF-01 0013 → фактический журнал attempt 4

Источник: строки `SUBTEST` и `FAIL` в [p13-run-attempt4.log](p13-run-attempt4.log) и [p01-run-attempt4.log](p01-run-attempt4.log). Неисполненные ID не включены.

P(13): `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w13.py' -v` — FAILED, код 1, 9.64 с, 165 failures. Все `*_sensitivity` PASS.
P(01): `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w01.py' -v` — FAILED, код 1, 1.14 с, 11 failures. Все `*_sensitivity` PASS.

## P(13) subTest

| Пункт | AC | ID / subTest | Исход attempt 4 | Граница наблюдения | Команда |
|---|---|---|---|---|---|
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-base` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-b-senior` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-timeout-list-min` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-timeout-list-max` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-timeout-targeted-min` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-timeout-targeted-max` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-timeout-integration-min` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-timeout-integration-max` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-timeout-full-min` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 политика/типы, допуск базы | AC-01 | `W13-01-a-timeout-full-max` | FAIL/RED | OK/0, снимок без launch | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-policy-push-true` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-policy-arch-false` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-policy-localCommit-false` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-policy-parallel-2` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-policy-parallel-0` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-primary-1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-primary+1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-fallback-1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-fallback+1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-earlySwitch-1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-earlySwitch+1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-reviews-1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-reviews+1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-sameInfra-1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-limits-sameInfra+1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-list-bad--1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-list-bad-0` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-list-bad-61` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-list-bool` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-list-float` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-targeted-bad--1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-targeted-bad-0` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-targeted-bad-181` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-targeted-bool` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-targeted-float` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-integration-bad--1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-integration-bad-0` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-integration-bad-601` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-integration-bool` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-integration-float` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-full-bad--1` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-full-bad-0` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-full-bad-1801` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-full-bool` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-timeout-full-float` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-containers-equal` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-containers-tests-rename` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 запрещённая политика/limits/timeouts/containers | AC-01 | `W13-01-b-containers-server-rename` | FAIL/RED | INVALID/2, файл неизменён, без снимка | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-schema-true` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-schema-float` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-drop-schema` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-drop-roles` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-drop-models` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-drop-limits` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-drop-timeouts` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-drop-containers` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-drop-policy` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-unknown-top` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-role-as-modelId` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-empty-modelId` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-missing-model-key` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-roles-drop-executor` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-roles-type-executor` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-roles-drop-fallbackExecutor` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-roles-type-fallbackExecutor` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-roles-drop-reviewer` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-roles-type-reviewer` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-roles-drop-orchestrator` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-roles-type-orchestrator` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-roles-unknown-key` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-models-drop-C1` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-models-type-C1` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-models-drop-G1` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-models-type-G1` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-models-unknown-key` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-drop-primary` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-type-primary` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-drop-fallback` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-type-fallback` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-drop-earlySwitch` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-type-earlySwitch` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-drop-reviews` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-type-reviews` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-drop-sameInfra` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-type-sameInfra` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-limits-unknown-key` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-timeouts-drop-list` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-timeouts-type-list` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-timeouts-drop-targeted` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-timeouts-type-targeted` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-timeouts-drop-integration` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-timeouts-type-integration` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-timeouts-drop-full` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-timeouts-type-full` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-timeouts-unknown-key` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-containers-drop-tests` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-containers-type-tests` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-containers-drop-server` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-containers-type-server` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-containers-unknown-key` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-policy-drop-parallelTasks` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-policy-type-parallelTasks` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-policy-drop-localCommit` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-policy-type-localCommit` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-policy-drop-push` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-policy-type-push` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-policy-drop-architectureRequired` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-policy-type-architectureRequired` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 схема: drop/type/unknown, путь поля | AC-01 | `W13-01-c-policy-unknown-key` | FAIL/RED | INVALID/2, data.field/path | P(13) |
| A1 DENIED агента reviews=9 | AC-01 | `W13-01-c-agent-reviews-9` | FAIL/RED | DENIED/3 без снимка | P(13) |
| A1 capabilities и роли | AC-01 | `W13-01-d-missing-grok` | FAIL/RED | DENIED/3 либо OK с resumeUnavailable | P(13) |
| A1 capabilities и роли | AC-01 | `W13-01-d-resume-false` | FAIL/RED | DENIED/3 либо OK с resumeUnavailable | P(13) |
| A1 capabilities и роли | AC-01 | `W13-01-d-dup-capabilities` | FAIL/RED | DENIED/3 либо OK с resumeUnavailable | P(13) |
| A1 capabilities и роли | AC-01 | `W13-01-d-shared-model-roles` | FAIL/RED | DENIED/3 либо OK с resumeUnavailable | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `policy-push-true` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `policy-arch-false` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `policy-localCommit-false` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `policy-parallel-2` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `policy-parallel-0` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-primary-1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-primary+1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-fallback-1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-fallback+1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-earlySwitch-1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-earlySwitch+1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-reviews-1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-reviews+1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-sameInfra-1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `limits-sameInfra+1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-list-bad--1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-list-bad-0` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-list-bad-61` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-list-bool` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-list-float` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-targeted-bad--1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-targeted-bad-0` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-targeted-bad-181` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-targeted-bool` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-targeted-float` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-integration-bad--1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-integration-bad-0` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-integration-bad-601` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-integration-bool` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-integration-float` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-full-bad--1` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-full-bad-0` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-full-bad-1801` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-full-bool` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `timeout-full-float` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `containers-equal` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `containers-tests-rename` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A1 sensitivity ложного OK политики | AC-01 | `containers-server-rename` | PASS | assert_reject_envelope падает на mock OK | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-envelope-ok` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-drop-schema` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-drop-epic` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-drop-actor` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-drop-requestId` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-drop-expectedSeq` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-drop-payload` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-empty-request-id` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-actor-list` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-schema-bool` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-schema-float` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-expected-bool` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-expected-neg` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-expected-one` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-extra-task` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-extra-step` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-bad-epic` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-unknown-top` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-capabilities-drop-schema` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-capabilities-resume-str` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-capabilities-unknown-field` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-capabilities-schema-float` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-capabilities-schema-bool` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-dup-key` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-nan` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-utf8-broken` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-unknown-op` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-no-request` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-executor-denied` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A2 конверт запроса и один JSON | AC-02 | `W13-02-a-stdin` | FAIL/RED | INVALID/2 или DENIED/3 или OK/0 | P(13) |
| A4 прямой относительный configPath | AC-02 | `W13-02-b-good-relative` | FAIL/RED | OK/0 на `.cursor/wf-inner.json` | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-config-/etc/passwd` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-config-../outside.json` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-config-.cursor/escape/out.json` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-config-symlink-out` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-config-leak-target` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-config-symlink-in` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-config-symlink-dir-in` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-config-symlink-dir-out` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-request-absolute` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-request-parent` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-request-symlink-in` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-request-symlink-out` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-request-symlink-dir-in` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 граница путей и симлинков | AC-02 | `W13-02-b-request-symlink-dir-out` | FAIL/RED | INVALID/2 до чтения цели, без утечки | P(13) |
| A4 вне Git и симлинк предка | AC-02 | `W13-02-c-non-git` | FAIL/RED | ERROR/5 или INVALID/2, деревья неизменны | P(13) |
| A4 вне Git и симлинк предка | AC-02 | `W13-02-c-ancestor-symlink` | FAIL/RED | ERROR/5 или INVALID/2, деревья неизменны | P(13) |
| A3 config без записи launch | AC-03 | `W13-03-a-idempotent` | FAIL/RED | повтор идентичен, дерево неизменно | P(13) |
| A3 config без записи launch | AC-03 | `W13-03-a-w01-02-reject-tree` | FAIL/RED | повтор идентичен, дерево неизменно | P(13) |
| A3 наличие продуктовой фабрики | AC-03 | `W13-03-b-factory-entry` | FAIL/RED | вход create_context_from_snapshot; сейчас ModuleNotFound | P(13) |
| A3 независимые контексты A/B через фабрику | AC-03 | `W13-03-b-factory-isolation` | FAIL/RED | копия стенда, мутации исходника/файла/digest | P(13) |
| A6 сверка доказательств обвязки | AC-03 | `W13-03-c-evidence-reconcile` | PASS | контроль runId и потери варианта | P(13) |

## P(13) методы sensitivity

| ID | Исход | Команда |
|---|---|---|
| `test_W13_01_sensitivity` | PASS | P(13) |
| `test_W13_02_sensitivity` | PASS | P(13) |
| `test_W13_03_sensitivity` | PASS | P(13) |

## P(01)

| Пункт | AC | ID / subTest | Исход attempt 4 | Граница наблюдения | Команда |
|---|---|---|---|---|---|
| A2/A5 конверт и база | AC из 0001/0013 | `W01-01-base` | FAIL/RED | OK без launch | P(01) |
| A1 схема | AC из 0001/0013 | `W01-01-a` | FAIL/RED | INVALID | P(01) |
| A1 допуск B | AC из 0001/0013 | `W01-01-b` | FAIL/RED | OK | P(01) |
| A1 роль/модель | AC из 0001/0013 | `W01-01-c` | FAIL/RED | INVALID | P(01) |
| A1 limits | AC из 0001/0013 | `W01-02-base` | FAIL/RED | OK, limits на диске | P(01) |
| A1 limits± | AC из 0001/0013 | `W01-02-a` | FAIL/RED | INVALID | P(01) |
| A1 модель | AC из 0001/0013 | `W01-02-b` | FAIL/RED | DENIED/3 | P(01) |
| A1 агент reviews=9 | AC из 0001/0013 | `W01-02-c` | FAIL/RED | DENIED/3 без снимка, reviews=8 на диске | P(01) |
| A3 снимок A | AC из 0001/0013 | `W01-03-setup-A` | FAIL/RED | стенд A | P(01) |
| A3 независимость B | AC из 0001/0013 | `W01-03-a` | FAIL/RED | A не меняется | P(01) |
| A1/A3 DENIED без снимка | AC из 0001/0013 | `W01-03-b` | FAIL/RED | DENIED/3, стенд A цел | P(01) |
| чувствительность W01 | AC | `test_W01_01_sensitivity` | PASS | mock контроль | P(01) |
| чувствительность W01 | AC | `test_W01_02_sensitivity` | PASS | mock контроль | P(01) |
| чувствительность W01 | AC | `test_W01_03_sensitivity` | PASS | mock контроль | P(01) |
