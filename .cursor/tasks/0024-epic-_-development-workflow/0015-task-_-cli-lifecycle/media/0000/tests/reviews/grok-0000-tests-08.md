Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0000-cli-lifecycle.md`
Этап TESTS · запуск 2 · попытка 2/6 · индекс 8 · исполнитель composer-2.5. Повтор после [grok-0000-tests-07.md](./grok-0000-tests-07.md). Открытые ID на входе: T15-B12..T15-B16.
Preview: review=8, 52 пути, SHA256=`4221f93dde94cf4b3a19aab8f277f1e4e6b1afc93a2b6223f12782089cbb05fc` совпал; продукт в preview нет. Манифест launch 1 сохранён.
Доказательства: [unittest.log](../runs/0100/8-w15-r2-l2/unittest.log), [p05.log](../runs/0100/8-w15-r2-l2/p05.log), [contract-coverage.md](../contract-coverage.md).
I15-B1 без регрессии: `S22_CORE` импортирован, P(05) OK, в логе `SUBTEST W05-02-b`. Продукт не менялся.
Закрыты наблюдатели: T15-B13 (STRICT d GREEN, один PASS), T15-B14 (CLI-контроль, в логе `SUBTEST W15-02-d-sensitivity-slug`). Slug `lifecycle-` после `next2` даёт REVIEW_COMBINED; `plain-`/`custom` — BLOCKED `ambiguous`.

## T15-B12. W15-02-d-lifecycle-no-evidence по-прежнему не снимает назначение

- Место: [test_w15.py](../../../../../../../scripts/tests/test_w15.py) `W15-02-d-lifecycle-no-evidence`; [W15-02.md](../../../../tests/W15-02.md) вариант d.
- Критерий: без обязательного доказательства назначения REVIEW_COMBINED нет даже при `lifecycle-`.
- Факт: после `step-start` без complete/submit повторный next получает WAIT при занятом резерве. Проверка `!= (REVIEW_COMBINED, reviewer)` зелёная и на продукте, который выдал бы reviewer после сдачи без evidence. `next2` не меняет это условие. В логе вариант GREEN.
- Причина: наблюдатель не доводит сценарий до свободного резерва без доказательства.
- Рекомендация: после `lifecycle-` завершить шаг/submit без обязательного evidence либо иным публичным путём освободить резерв и потребовать отсутствие REVIEW_COMBINED/reviewer. Сохранить отказ при активном WAIT отдельно. Проверять вместе с GREEN `lifecycle-` после полной сдачи и RED `plain-`/`custom`.
- Сохранить: `next2` после submit; slug-observed; STRICT d; T15-B13/B14.

## T15-B15. W15-03-d принимает BLOCKED `phase: TESTS` и не проверяет attempt назначения

- Место: [test_w15.py](../../../../../../../scripts/tests/test_w15.py) `W15-03-d-return-new-launch` после new-launch; [workflow.py](../../../../../../../scripts/workflow_v2/workflow.py) `evaluate_strict_next` (`tests_not_ready`, `phase: TESTS`); лог `0 != 1`; [contract-coverage.md](../contract-coverage.md).
- Критерий: после return и new-launch открывается только TESTS; launch 2, attempt 1, reviewIndex 7, новый чат ревьюера, передача обеих сводок; затем TESTS PASS и IMPLEMENTATION с попытки 2.
- Факт: return снимает `testsPass`. Следующий next при пустом резерве даёт BLOCKED `tests_not_ready` с `data.phase=TESTS` без пакета назначения. Тест не требует status OK и role executor, видит phase TESTS и падает на `attempt` 0≠1, потому что поля нет. Покрытие пишет «attempt L2: 0≠1 (дальше сценарий в логе)»; после этой строки сценарий не шёл. `reviewIndex == 7` не утверждается. Передача проверяет одно finding реализации. Сверка чата ревьюера условная. Цепочка L2 TESTS PASS, attempt 2, resume и replay в прогоне не исполнялись.
- Причина: наблюдатель принимает BLOCKED-ответ шлюза за выдачу TESTS; покрытие снова неверно читает лог.
- Рекомендация: после L2 next требовать OK, phase TESTS, role executor и attempt 1 из пакета назначения. Явно проверить reviewIndex 7, новый чат ревьюера и передачу сводок TESTS и IMPLEMENTATION. Не считать BLOCKED/`phase` достаточным открытием этапа. Совместно проверить отказ повторного new-launch.
- Сохранить: снимок бюджета после CHANGES_REQUIRED реализации; return не обнуляет счётчики; W15-03-c.

## T15-B16. W15-03-e-mid-tests-return требует отказ new-launch вне постановки

- Место: [test_w15.py](../../../../../../../scripts/tests/test_w15.py) `W15-03-e-mid-tests-return`; [W15-03.md](../../../../tests/W15-03.md) вариант e; лог FAIL new-launch OK L2.
- Критерий: возврат при оставшихся попытках TESTS внутри прежнего запуска без обнуления счётчиков.
- Факт: return OK, launch и счётчики сохранены — это требуемое наблюдение. Затем тест вызывает new-launch с `ownerDecision: true` и требует отказ. Постановка e этого не требует; new-launch с решением владельца — отдельный контракт c/d. RED вызван лишним ожиданием. e-no-owner / wrong-launch / bad-finding / bad-revision / active теперь строятся от цепочки d; предметный RED return без проверки finding/revision/активного назначения сохраняется.
- Причина: к возврату внутри launch добавлен запрет new-launch, которого нет в e.
- Рекомендация: после mid-tests return проверить тот же launch, неизменные счётчики, отсутствие выдачи IMPLEMENTATION и продолжение TESTS. Не требовать отказ new-launch, пока постановка e этого не говорит. Для отказов e сохранить проверку, что старый PASS не восстанавливается.
- Сохранить: копии d для e-no-owner и мутаций finding/revision/assignment; W15-02-c-return; W15-03-c.

Покрытие попытки 2 нельзя принимать: T15-B12/B15/B16 отмечены закрытыми при оставшихся пробелах наблюдателя; причина FAIL W15-03-d снова прочитана неверно. Противоречий W15-02-a и W15-02-d на slug `lifecycle-` нет: оба ждут REVIEW_COMBINED после submit.
