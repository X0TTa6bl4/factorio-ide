Verdict: CHANGES_REQUIRED
Executor: grok

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/0000-test-evidence.md`
Этап: TESTS · запуск 1 · попытка 4/6 · сквозной индекс 4 · исполнитель grok
Объём: повтор после [grok-0000-tests-03.md](./grok-0000-tests-03.md); открытые T16-B3..B7 и регрессия T16-B1/B2/B8; логи [p16.log](../runs/0100/4-w16-r3/p16.log) 21 FAIL, [p06.log](../runs/0100/4-w16-r3/p06.log) 3 FAIL, [p07.log](../runs/0100/4-w16-r3/p07.log) 1 FAIL.
Версия: preview 39 файлов, каталог `samples` раскрыт; SHA256 `099e79ad9f7afc7c2e28fc741211cd52a9c6208e3d1144df2fd73972b339944d` совпал; продукт исключён.
Закрыты: T16-B1 — `W16-01-a` доходит до CLI, маркеры A/B, ключи assigned-файла. T16-B2 — `W16-x-fake-test-ok` на месте. T16-B6 — `W16-02-b`/`W06-03-b` без `foreignContainerCheck`, RED `FAILED`≠`BLOCKED`. T16-B7 — 12 файлов samples в digest. T16-B8 без регрессии. Сохранить эти проверки. T16-B5: мутации `W16-03-b-*` и LIGHT на месте, RED на ложном OK `step-complete`; `W16-03-a` RED на отметке 0200.

## T16-B3. Подмена плана через payload зелёная из‑за отсутствия MARKER_DIR

- Место: `W16-01-c-plan-env-substitute`; [W16-01](../../../../tests/W16-01.md); [grok-0000-tests-03.md](./grok-0000-tests-03.md) T16-B3
- Критерий: детерминированно отклонять подмену плана через payload. Приёмочный GREEN без обхода.
- Факт: лог r3: `W16-01-a`, skip=`PASS`, cancel=`FAIL`, exit-no-pass=`PASS`, чужая selection=`OK` — RED этих ID годный, сохранить. `plan-env-substitute` не в списке FAIL. Вариант передаёт `planPayloadPath`, но `planEnv` без `F_LOGIC_PLAN_MARKER_DIR`. Маркерные тела падают, статус не OK, `assertNotEqual(..., "OK")` проходит. После появления маркеров канонический план без подмены всё ещё упадёт без каталога маркеров, отказ подмены не наблюдается.
- Причина: отрицательный исход получен отказом маркеров, не отказом payload.
- Рекомендация: тот же маркерный план и `marker_plan_env`, что у `W16-01-a`; требовать отказ подмены при успешных маркерах канона. Сохранить RED skip/cancel/wrong-plan.
- Совместная проверка: `W16-01-a` и `W16-01-c-plan-env-substitute` на одном плане с MARKER_DIR.

## T16-B4. Таймаут, перезапуск и Docker не воспроизводят условия кейса

- Место: `W16-02-c-timeout-recovery`, `W16-02-c-restart`, `W16-02-c-id-mismatch`, `W16-02-c-docker-unavailable`; [W16-02](../../../../tests/W16-02.md); прежний T16-B4
- Критерий: внешний таймаут своего запуска; до очистки новый старт закрыт, в том числе после перезапуска; несовпадение ID и недоступный Docker защиту не снимают; повтор после очистки проходит.
- Факт: `W16-02-a` дошёл до BLOCKED второго запроса и упал на отсутствии контейнера `f-logic-tests` — RED имени годный, сохранить. `timeout-recovery` снова `test_failed`, не `test_external_timeout`. `restart` пишет lock и вызывает `test` в том же процессе, без перезапуска управляющего. `id-mismatch` и `docker-unavailable` тоже кладут lock; текущий продукт отвечает BLOCKED `test_run_in_progress` по lock, не по ID контейнера и не по недоступному Docker. Эти три варианта зелёные на стенде stale-lock.
- Причина: таймаут не отличается от обычного FAIL; restart/mismatch/docker не создают заявленное условие и проходят из‑за уже существующей блокировки lock.
- Рекомендация: таймаут подтверждать `test_external_timeout` и очисткой своего контейнера, повтор — OK с маркерами. Restart — новый процесс после обрыва. ID mismatch — чужой/свой контейнер без опоры только на lock. Docker unavailable — lock своего незавершённого запуска и недоступный Docker, отказ не из‑за заранее записанного stale-lock без контейнера. Сохранить RED `W16-02-a`/`W16-02-b`.
- Совместная проверка: `W16-02-a/b/c` вместе с `W06-03-b` на одном Docker-стенде.

Открытые ID: T16-B3, T16-B4. Закрыты T16-B1, T16-B2, T16-B5, T16-B6, T16-B7, T16-B8. Конфликта контракта 10.3–10.5 и кейсов W16 нет.
