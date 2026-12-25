Verdict: CHANGES_REQUIRED
Executor: grok

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0000-cli-lifecycle.md`
Этап: TESTS · запуск 1 · попытка 4/6 · сквозной индекс 4 · исполнитель grok
Предыдущая сводка: [grok-0000-tests-03.md](./grok-0000-tests-03.md). Открытые ID: T15-B1, T15-B3, T15-B6, T15-B7. Ранее закрытые: T15-B2, B4, B5, B8, B9, B10.
Объём: повтор после правки `test_w15.py`, `w15_support.py`, `test_w04.py`, `test_w05.py`, `w04_support.py`; затронутые ID и регрессия закрытых проверены по текущим файлам. Preview 52 пути, SHA256 `7625949f8db5eef883006ac69ae77fdc5819a55c87ec6fb4cba218877257fcf1` совпал; продукт не входит.
Доказательства: [4-w15-r1/unittest.log](../runs/0100/4-w15-r1/unittest.log) (P(15), 23.832 с, exit 1, 51 FAIL), [4-reapprove](../runs/0100/4-reapprove/), [contract-coverage.md](../contract-coverage.md). P(02)/P(08) в этой попытке не перезапускались; файлы `test_w02.py`/`test_w08.py` не менялись. RED approve без `planned` сохранён. Без регрессии: create, deny-etalon, `assert_cli`, PASS из admissions, return после confirm, interrupt с `eventPublished`, состав preview. Закрыты T15-B3 (согласованный results.json без Docker) и T15-B7 (полная сводка W04/W05). После 0015 серии MISSED и new-launch не запишут замечания: в findings нет `location`.

## T15-B1. Серия MISSED требует FIX; findings без location

- Место: `run_review_series`, `W15-02-b-eight-missed`; `full_review_summary`; [stage-10-effects.md](../../../../../../docs/v2/stage-10-effects.md) §0008; 7.6; T15-B1
- Критерий: восемь ревью только с MISSED без PASS останавливают этап; MISSED не расходует попытку исполнителя. Сводка findings содержит id, severity, origin, requirement, location, state.
- Факт: при `miss=True` вердикт всё равно `CHANGES_REQUIRED`, и после каждого непоследнего события серия требует `next` с ролью executor/fallbackExecutor и повторный submit. Для MISSED исполнитель не виноват: следующий вызов — снова reviewer, не FIX. Findings серии и one-id не содержат `location`. Текущий `validate_summary_shape` отвергает finding без `location`. Сейчас RED на approve, серии не исполняются. После 0015 `W15-02-b-eight-missed` остановится на отказе формы или на ожидании FIX.
- Причина: MISSED обработан как обычный CR исполнителя; обязательное поле finding не заполнено.
- Рекомендация: для MISSED после review запрашивать следующее назначение reviewer без FIX/submit; в каждое finding добавить `location`. Сохранить 6 CR с FIX своей роли для 3+3, 2+3, REPAIR через неполный submit, раздельный бюджет STRICT.
- Совместная проверка: W15-02-b-eight-missed, W15-02-b-3plus3, W08-02-c/e, W08-03-e.

## T15-B6. Передача new-launch опирается на finding без location; W05-03-a сеет state

- Место: `W15-03-c-new-launch`; `test_w05.py` W05-03-a; [W15-03](../../../../tests/W15-03.md); T15-B6
- Критерий: после публичного CHANGES_REQUIRED и остановки new-launch передаёт непустые решения/открытые ID; журнал — источник состояния.
- Факт: W15 записывает `F-W15-NL-1` через review, но finding без `location`. Текущая проверка формы сводки такое замечание не примет, `recorded_transfer_state` останется пустым, `assertTrue(recorded)` не выполнится. W05-03-a дописывает `decisions`/`openFindings` в state через `save_state` и на текущем new-launch уже GREEN. После перевода new-launch на журнал посев state не подтвердит передачу. Сейчас W15 RED на approve.
- Причина: публичная запись замечания не проходит контрактную форму; W05 подтверждает перенос правкой проекции.
- Рекомендация: в finding new-launch добавить `location`; W05-03-a получить D-L1/F-L1 тем же публичным review/журналом, что W15, без `save_state`. Сохранить L2, reviewIndex, запрет чата L1 и replay.
- Совместная проверка: W15-03-c и W05-03-a на одной передаче F-W15-NL-1 / F-L1.

Открытые ID: T15-B1, T15-B6. Закрыты на этой итерации: T15-B3, T15-B7. Без регрессии: T15-B2, T15-B4, T15-B5, T15-B8, T15-B9, T15-B10. Конфликта контракта 10.3–10.5 с кейсами W15 нет; серии MISSED и форма findings расходятся с 7.6 и §0008.
