# Покрытие WF-01 0014 → журнал TESTS attempt 2

Источник: логи и summary в `runs/0100/2-p01/`, `2-p13/`, `2-p14/`. Команды P(NN) с watchdog 180 с. Исправление T14-1: путь W13-01-c берётся из таблицы.

- P(01): `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w01.py' -v` — GREEN, код 0, 1.157 с. Методы 6/6 PASS.
- P(13): `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w13.py' -v` — FAILED, код 1, 9.997 с. 166 основных, 114 контролей. FAIL: W13-01-c-drop-containers, W13-01-c-drop-limits, W13-01-c-drop-models, W13-01-c-drop-policy, W13-01-c-drop-roles, W13-01-c-drop-schema, W13-01-c-drop-timeouts, W13-01-c-schema-float, W13-01-c-schema-true, W13-01-c-unknown-top, W13-02-a-nan.
- P(14): `python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_w14.py' -v` — FAILED, код 1, 2.158 с. RED W14-01 сохранён; sensitivity PASS. `W14-02-d-ref-w13-negatives` PASS.

Ожидания причин и путей — [expected-reasons.json](fixtures/expected-reasons.json), не ответ CLI.

## P(14) основные варианты

| Пункт | AC | ID | Наблюдение | Исход attempt 2 | Команда |
|---|---|---|---|---|---|
| A2 UTF-8 и requestId | AC-01 | `W14-01-a-file-stdin` | OK/0 оба транспорта, digest независимый, деревья неизменны | PASS | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-b-ff-file` | INVALID/2 request_parse, next=[] | PASS | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-b-ff-stdin` | INVALID/2 request_parse, next=[] | FAIL/RED | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-b-d0-file` | INVALID/2 request_parse, next=[] | PASS | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-b-d0-stdin` | INVALID/2 request_parse, next=[] | FAIL/RED | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-c-config-ff` | INVALID/2 config_parse, next=[config], без утечки | FAIL/RED | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-c-executor-damaged` | DENIED/3 agent_limit_override_denied до чтения | PASS | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-d-empty-file` | INVALID/2 request_id для пустого/пробельного; один непробельный OK | PASS | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-d-spaces-file` | INVALID/2 request_id для пустого/пробельного; один непробельный OK | FAIL/RED | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-d-escapes-file` | INVALID/2 request_id для пустого/пробельного; один непробельный OK | FAIL/RED | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-d-one-char-file` | INVALID/2 request_id для пустого/пробельного; один непробельный OK | PASS | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-d-empty-stdin` | INVALID/2 request_id для пустого/пробельного; один непробельный OK | PASS | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-d-spaces-stdin` | INVALID/2 request_id для пустого/пробельного; один непробельный OK | FAIL/RED | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-d-escapes-stdin` | INVALID/2 request_id для пустого/пробельного; один непробельный OK | FAIL/RED | P(14) |
| A2 UTF-8 и requestId | AC-01 | `W14-01-d-one-char-stdin` | INVALID/2 request_id для пустого/пробельного; один непробельный OK | PASS | P(14) |
| A5 причина отказа | AC-02 | `W14-02-a-ref-w13-01-b` | ссылка на 38 усиленных W13-01-b без повторного CLI | PASS | P(14) |
| A5 причина отказа | AC-02 | `W14-02-b-dup-schema` | INVALID/2 duplicate_key, затем OK после восстановления | PASS | P(14) |
| A5 причина отказа | AC-02 | `W14-02-b-dup-resume` | INVALID/2 duplicate_key без схлопывания байтов | PASS | P(14) |
| A5 причина отказа | AC-02 | `W14-02-b-nan` | INVALID/2 request_parse | FAIL/RED | P(14) |
| A5 причина отказа | AC-02 | `W14-02-b-expected-bool` | INVALID/2 request_seq на валидном JSON | PASS | P(14) |
| A5 причина отказа | AC-02 | `W14-02-c-agent-reviews-9` | DENIED/3 только agent_limit_override_denied | PASS | P(14) |
| A5 причина отказа | AC-02 | `W14-02-c-missing-grok` | DENIED/3 model_unavailable, один ID | PASS | P(14) |
| A5 причина отказа | AC-02 | `W14-02-d-drop-schema` | INVALID/2 role_model_missing, field=schema | FAIL/RED | P(14) |
| A5 причина отказа | AC-02 | `W14-02-d-schema-2` | INVALID/2 schema_version, field=schema | FAIL/RED | P(14) |
| A5 причина отказа | AC-02 | `W14-02-d-ref-w13-negatives` | таблица: reason, next и путь поля для каждого W13-01-c | PASS | P(14) |
| A6 связь попытки | AC-03 | `W14-03-a-consistent` | сверка попытки/runId/версии/пути; подмена обнаруживается | PASS | P(14) |
| A6 связь попытки | AC-03 | `W14-03-a-swap-log` | сверка попытки/runId/версии/пути; подмена обнаруживается | PASS | P(14) |
| A6 связь попытки | AC-03 | `W14-03-a-reverse-ok` | сверка попытки/runId/версии/пути; подмена обнаруживается | PASS | P(14) |
| A6 связь попытки | AC-03 | `W14-03-a-version` | сверка попытки/runId/версии/пути; подмена обнаруживается | PASS | P(14) |
| A6 связь попытки | AC-03 | `W14-03-a-lost-id` | сверка попытки/runId/версии/пути; подмена обнаруживается | PASS | P(14) |
| A6 связь попытки | AC-03 | `W14-03-a-reuse-path` | сверка попытки/runId/версии/пути; подмена обнаруживается | PASS | P(14) |
| A6 связь попытки | AC-03 | `W14-03-c-w13-control` | сверка попытки/runId/версии/пути; подмена обнаруживается | PASS | P(14) |

## P(14) контроли

| Пункт | AC | ID | Наблюдение | Исход attempt 2 | Команда |
|---|---|---|---|---|---|
| чувствительность W14 | AC-01..03 | `W13-01-b-policy-push-true-reason-swap` | подмена reason/path/ссылки обнаруживается | PASS | P(14) |
| чувствительность W14 | AC-01..03 | `W13-01-b-policy-push-true-field-swap` | подмена reason/path/ссылки обнаруживается | PASS | P(14) |
| чувствительность W14 | AC-01..03 | `W13-01-b-timeout-list-bool-reason-swap` | подмена reason/path/ссылки обнаруживается | PASS | P(14) |
| чувствительность W14 | AC-01..03 | `W13-01-b-timeout-list-bool-field-swap` | подмена reason/path/ссылки обнаруживается | PASS | P(14) |
| чувствительность W14 | AC-01..03 | `W13-01-c-agent-reviews-9-reason-swap` | подмена reason/path/ссылки обнаруживается | PASS | P(14) |
| чувствительность W14 | AC-01..03 | `W13-01-d-missing-grok-reason-swap` | подмена reason/path/ссылки обнаруживается | PASS | P(14) |
| чувствительность W14 | AC-01..03 | `W14-02-c-reason-swap-denied` | подмена reason/path/ссылки обнаруживается | PASS | P(14) |
| чувствительность W14 | AC-01..03 | `test_W14_01_sensitivity` | контроль метода | PASS | P(14) |
| чувствительность W14 | AC-01..03 | `test_W14_02_sensitivity` | контроль метода | PASS | P(14) |
| чувствительность W14 | AC-01..03 | `test_W14_03_sensitivity` | контроль метода | PASS | P(14) |

## P(13) основные 166

| Пункт | AC | ID | Наблюдение | Исход attempt 2 | Команда |
|---|---|---|---|---|---|
| A1/A5 политика и схема | AC-01 | `W13-01-a-base` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-a-b-senior` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-a-timeout-list-min` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-a-timeout-list-max` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-a-timeout-targeted-min` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-a-timeout-targeted-max` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-a-timeout-integration-min` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-a-timeout-integration-max` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-a-timeout-full-min` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-a-timeout-full-max` | OK/0, снимок без launch | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-policy-push-true` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-policy-arch-false` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-policy-localCommit-false` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-policy-parallel-2` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-policy-parallel-0` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-primary-1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-primary+1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-fallback-1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-fallback+1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-earlySwitch-1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-earlySwitch+1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-reviews-1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-reviews+1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-sameInfra-1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-limits-sameInfra+1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-list-bad--1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-list-bad-0` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-list-bad-61` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-list-bool` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-list-float` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-targeted-bad--1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-targeted-bad-0` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-targeted-bad-181` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-targeted-bool` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-targeted-float` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-integration-bad--1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-integration-bad-0` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-integration-bad-601` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-integration-bool` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-integration-float` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-full-bad--1` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-full-bad-0` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-full-bad-1801` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-full-bool` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-timeout-full-float` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-containers-equal` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-containers-tests-rename` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-b-containers-server-rename` | INVALID/2, точная reason и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-schema-true` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-schema-float` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-drop-schema` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-drop-roles` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-drop-models` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-drop-limits` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-drop-timeouts` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-drop-containers` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-drop-policy` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-unknown-top` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | FAIL/RED | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-role-as-modelId` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-empty-modelId` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-missing-model-key` | INVALID/2, reason и data.field из expected-reasons.json, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-roles-drop-orchestrator` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-roles-type-orchestrator` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-roles-drop-reviewer` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-roles-type-reviewer` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-roles-drop-executor` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-roles-type-executor` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-roles-drop-fallbackExecutor` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-roles-type-fallbackExecutor` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-roles-unknown-key` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-models-drop-C1` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-models-type-C1` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-models-drop-G1` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-models-type-G1` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-models-unknown-key` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-drop-primary` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-type-primary` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-drop-fallback` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-type-fallback` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-drop-earlySwitch` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-type-earlySwitch` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-drop-reviews` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-type-reviews` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-drop-sameInfra` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-type-sameInfra` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-limits-unknown-key` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-timeouts-drop-list` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-timeouts-type-list` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-timeouts-drop-targeted` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-timeouts-type-targeted` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-timeouts-drop-integration` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-timeouts-type-integration` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-timeouts-drop-full` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-timeouts-type-full` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-timeouts-unknown-key` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-containers-drop-tests` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-containers-type-tests` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-containers-drop-server` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-containers-type-server` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-containers-unknown-key` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-policy-drop-parallelTasks` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-policy-type-parallelTasks` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-policy-drop-localCommit` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-policy-type-localCommit` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-policy-drop-push` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-policy-type-push` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-policy-drop-architectureRequired` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-policy-type-architectureRequired` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-policy-unknown-key` | INVALID/2, одна reason ветки и data.field из таблицы, next=[config] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-c-agent-reviews-9` | DENIED/3, только agent_limit_override_denied | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-d-missing-grok` | DENIED/3, model_unavailable, unavailableModels=[grok] | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-d-resume-false` | контракт capabilities/ролей | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-d-dup-capabilities` | контракт capabilities/ролей | PASS | P(13) |
| A1/A5 политика и схема | AC-01 | `W13-01-d-shared-model-roles` | контракт capabilities/ролей | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-envelope-ok` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-drop-schema` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-drop-epic` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-drop-actor` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-drop-requestId` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-drop-expectedSeq` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-drop-payload` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-empty-request-id` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-actor-list` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-schema-bool` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-schema-float` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-expected-bool` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-expected-neg` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-expected-one` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-extra-task` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-extra-step` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-bad-epic` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-unknown-top` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-capabilities-drop-schema` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-capabilities-resume-str` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-capabilities-unknown-field` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-capabilities-schema-float` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-capabilities-schema-bool` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-dup-key` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-nan` | INVALID/2, request_parse на стадии разбора | FAIL/RED | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-utf8-broken` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-unknown-op` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-no-request` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-executor-denied` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-a-stdin` | одна reason отказа, согласованный exit | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-good-relative` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-config-/etc/passwd` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-config-../outside.json` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-config-.cursor/escape/out.json` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-config-symlink-out` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-config-leak-target` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-config-symlink-in` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-config-symlink-dir-in` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-config-symlink-dir-out` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-request-absolute` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-request-parent` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-request-symlink-in` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-request-symlink-out` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-request-symlink-dir-in` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-b-request-symlink-dir-out` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-c-non-git` | конверт CLI / граница Git | PASS | P(13) |
| A2/A4 конверт и Git | AC-02 | `W13-02-c-ancestor-symlink` | конверт CLI / граница Git | PASS | P(13) |
| A3 снимки | AC-03 | `W13-03-a-idempotent` | неизменность снимка / сверка runId | PASS | P(13) |
| A3 снимки | AC-03 | `W13-03-a-w01-02-reject-tree` | неизменность снимка / сверка runId | PASS | P(13) |
| A3 снимки | AC-03 | `W13-03-b-factory-entry` | неизменность снимка / сверка runId | PASS | P(13) |
| A3 снимки | AC-03 | `W13-03-b-factory-isolation` | неизменность снимка / сверка runId | PASS | P(13) |
| A3 снимки | AC-03 | `W13-03-c-evidence-reconcile` | неизменность снимка / сверка runId | PASS | P(13) |

## P(13) контроли 38 политики + swap

| Пункт | AC | ID | Наблюдение | Исход attempt 2 | Команда |
|---|---|---|---|---|---|
| чувствительность W13 | AC-01 | `policy-push-true` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-push-true-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-push-true-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-arch-false` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-arch-false-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-arch-false-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-localCommit-false` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-localCommit-false-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-localCommit-false-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-parallel-2` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-parallel-2-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-parallel-2-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-parallel-0` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-parallel-0-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `policy-parallel-0-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-primary-1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-primary-1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-primary-1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-primary+1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-primary+1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-primary+1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-fallback-1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-fallback-1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-fallback-1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-fallback+1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-fallback+1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-fallback+1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-earlySwitch-1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-earlySwitch-1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-earlySwitch-1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-earlySwitch+1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-earlySwitch+1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-earlySwitch+1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-reviews-1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-reviews-1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-reviews-1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-reviews+1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-reviews+1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-reviews+1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-sameInfra-1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-sameInfra-1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-sameInfra-1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-sameInfra+1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-sameInfra+1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `limits-sameInfra+1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bad--1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bad--1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bad--1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bad-0` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bad-0-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bad-0-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bad-61` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bad-61-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bad-61-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bool` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bool-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-bool-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-float` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-float-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-list-float-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bad--1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bad--1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bad--1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bad-0` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bad-0-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bad-0-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bad-181` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bad-181-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bad-181-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bool` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bool-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-bool-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-float` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-float-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-targeted-float-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bad--1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bad--1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bad--1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bad-0` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bad-0-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bad-0-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bad-601` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bad-601-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bad-601-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bool` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bool-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-bool-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-float` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-float-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-integration-float-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bad--1` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bad--1-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bad--1-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bad-0` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bad-0-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bad-0-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bad-1801` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bad-1801-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bad-1801-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bool` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bool-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-bool-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-float` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-float-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `timeout-full-float-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `containers-equal` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `containers-equal-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `containers-equal-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `containers-tests-rename` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `containers-tests-rename-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `containers-tests-rename-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `containers-server-rename` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `containers-server-rename-reason-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |
| чувствительность W13 | AC-01 | `containers-server-rename-field-swap` | подмена OK/reason/field обнаруживается | PASS | P(13) |

## P(01) регрессия

| Пункт | AC | ID | Наблюдение | Исход attempt 2 | Команда |
|---|---|---|---|---|---|
| регрессия W01 | 0001/0013 | `W01-01-base` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-01-a` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-01-b` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-01-c` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-01-base-retry` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-02-base` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-02-a` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-02-b` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-02-c` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-03-setup-A` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-03-a` | принятый исход W01 | PASS | P(01) |
| регрессия W01 | 0001/0013 | `W01-03-b` | принятый исход W01 | PASS | P(01) |
| чувствительность W01 | 0001/0013 | `test_W01_01_sensitivity` | mock контроль | PASS | P(01) |
| чувствительность W01 | 0001/0013 | `test_W01_02_sensitivity` | mock контроль | PASS | P(01) |
| чувствительность W01 | 0001/0013 | `test_W01_03_sensitivity` | mock контроль | PASS | P(01) |

## Ручная сверка

- W14-03-b: [w14-03-b-0013-discrepancy.md](w14-03-b-0013-discrepancy.md)
- W14-03-c: каталоги `runs/0100/2-p01`, `2-p13`, `2-p14`; GREEN только у P(01). Попытка 1 сохранена.
- Сверка 30 входов 0013: [0013-inputs-check.md](0013-inputs-check.md)
- T14-1: верхние W13-01-c требуют `data.field` из таблицы; attempt 2 RED на отсутствии или несовпадении пути.

