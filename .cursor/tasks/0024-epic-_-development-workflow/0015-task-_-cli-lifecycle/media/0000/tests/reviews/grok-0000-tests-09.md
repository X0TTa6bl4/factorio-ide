Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0000-cli-lifecycle.md`
Этап TESTS · запуск 2 · попытка 3/6 · индекс 9 · исполнитель composer-2.5. Повтор после [grok-0000-tests-08.md](./grok-0000-tests-08.md). Открытые ID на входе: T15-B12, T15-B15, T15-B16.
Preview: review=9, 52 пути, SHA256=`7c50f8aec6cafa4369de036b342df3e5ab476799a00bc43b2e3fa52866191f24` совпал; продукт в preview нет.
Доказательства: [unittest.log](../runs/0100/9-w15-r2-l3/unittest.log), [p05.log](../runs/0100/9-w15-r2-l3/p05.log), [contract-coverage.md](../contract-coverage.md).
Без регрессии: I15-B1 (P(05) OK, `S22_CORE`, `SUBTEST W05-02-b`), T15-B13 (STRICT d GREEN), T15-B14 (`SUBTEST W15-02-d-sensitivity-slug`).
Закрыты наблюдатели: T15-B15 (L2 next требует OK, RED `BLOCKED tests_not_ready`; `reviewIndex == 7` и оба finding в transfer), T15-B16 (`W15-03-e-mid-tests-return` GREEN, без запрета new-launch).

## T15-B12. Неполный submit требует снятия резерва вопреки repair

- Место: [test_w15.py](../../../../../../../scripts/tests/test_w15.py) `W15-02-d-lifecycle-no-evidence` (`assertFalse(reserved)`); тот же неполный пакет в `W15-02-b-repair-no-spend`; [journal_ops.py](../../../../../../../scripts/workflow_v2/journal_ops.py) submit при `status != OK` выходит до снятия `assignment`; лог FAIL резерв A1 занят; [contract-coverage.md](../contract-coverage.md).
- Критерий: без обязательного доказательства нет REVIEW_COMBINED даже при `lifecycle-`. Контракт submit: неполный пакет → REPAIR_EVIDENCE, резерв сохраняется до принятой сдачи. Согласованность с W15-02-b.
- Факт: после WAIT тест подаёт `{schema: 1, status: RED}` — тот же вход, что W15-02-b. Submit не OK. Затем тест требует пустой резерв. Лог: `activePackage` A1 остаётся. W15-02-b на том же неполном submit GREEN и лишь запрещает role reviewer. Проверка отсутствия REVIEW_COMBINED после освобождения резерва не исполнилась. Покрытие называет занятый резерв RED продукта.
- Причина: наблюдатель смешал отказ evidence с успешным submit, который снимает резерв.
- Рекомендация: после неполного submit требовать не-OK / REPAIR_EVIDENCE, сохранить резерв либо WAIT, и next без REVIEW_COMBINED/reviewer — как W15-02-b. Не требовать пустой `activePackage` после отклонённой сдачи. Сохранить GREEN `lifecycle-` после полной сдачи и RED `plain-`/`custom`.
- Сохранить: закрытые T15-B13–B16; WAIT при активном назначении до submit.

Покрытие попытки 3 нельзя принимать: T15-B12 отмечен как RED продукта при противоречии с W15-02-b. Противоречий W15-02-a и W15-02-d на полной сдаче `lifecycle-` нет.
