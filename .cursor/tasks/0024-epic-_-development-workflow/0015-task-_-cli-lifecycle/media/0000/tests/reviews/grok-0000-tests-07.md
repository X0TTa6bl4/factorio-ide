Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0000-cli-lifecycle.md`
Этап TESTS · запуск 2 · попытка 1/6 · индекс 7 · исполнитель composer-2.5. Полное ревью после new-launch.
Предыдущая сводка TESTS: [grok-0000-tests-06.md](./grok-0000-tests-06.md). Отказ IMPLEMENTATION: [grok-0000-implementation-01.md](../../implementation/reviews/grok-0000-implementation-01.md). Открытые ID на входе: I15-B1, I15-B2.
Preview: review=7, 52 пути, SHA256=`d9e39b5c4da750341f6c1d93f2dc617bd3f26662d4225e14c1eac377f07435c6` совпал с текущими файлами; продукт в preview нет. Манифест launch 1 сохранён (`413144cae67e94ac6c290004595d23871735f07d9c2572ed92e59fcd72018654`).
Доказательства: [unittest.log](../runs/0100/7-w15-r2/unittest.log), [p05.log](../runs/0100/7-w15-r2/p05.log), [contract-coverage.md](../contract-coverage.md).
I15-B1 на TESTS закрыт: в [test_w05.py](../../../../../../../scripts/tests/test_w05.py) импортирован `S22_CORE`; P(05) целиком OK, в логе есть `SUBTEST W05-02-b`.
I15-B2 остаётся открытым: новые проверки не наблюдают выдачу REVIEW_COMBINED после submit.

## T15-B12. W15-02-d STANDARD/LIGHT повторяет первый next и не проверяет slug

- Место: [test_w15.py](../../../../../../../scripts/tests/test_w15.py) `_drive_to_review` (`request_id=f"{variant_id}-next"`) и цикл W15-02-d (`request_id=f"{variant_id}-next"`); [W15-02.md](../../../../tests/W15-02.md) вариант d; лог FAIL `W15-02-d-standard-*` / `light-*`.
- Критерий: после принятой сдачи next выдаёт REVIEW_COMBINED с ролью reviewer при slug `lifecycle-<режим>`, `plain-<режим>` и произвольном корректном имени; без доказательства назначения нет даже при `lifecycle-`. RED должен быть предметным.
- Факт: шесть вариантов падают одинаково: `'TESTS' != 'REVIEW_COMBINED'`. В ответе `replay: True`, `assignment: A1`, `seq: 2`, `reason: reserved`. Это квитанция первого next из `_drive_to_review`, а не фаза после submit. Принятый `W15-02-a-standard-review` / `light-review` вызывает следующий next с `{variant_id}-next2` и на том же продукте проходит. Все шесть d-slug дают один и тот же ложный RED, поэтому фильтр `"lifecycle-"` в `assignments.py` / `journal_ops.py` не наблюдается. `W15-02-d-lifecycle-no-evidence` зелёный при ещё активном назначении и не доказывает отказ без submit.
- Причина: повтор `requestId` первого next. Replay не исполняет правило выдачи ревью.
- Рекомендация: после submit вызывать next с новым `requestId`, как в W15-02-a. Сохранить три slug, роль reviewer, отказ без evidence и STRICT-путь. Совместно проверить, что `lifecycle-` и `plain-`/`custom` расходятся именно по фазе после submit, а не по replay.
- Сохранить: закрытые T15-B1–B11; GREEN `W15-02-a-*-review` на slug с `lifecycle-`.

## T15-B13. W15-02-d STRICT регистрирует ревьюера дважды и не доходит до раздельных ревью

- Место: [test_w15.py](../../../../../../../scripts/tests/test_w15.py) цикл `W15-02-d-strict-*`: `_register_reviewer`, затем `_confirm_review_pass`; [lifecycle.py](../../../../../../../scripts/workflow_v2/lifecycle.py) `validate_review_submission`; лог `revision_mismatch` на `*-tpass`.
- Критерий: в STRICT сохранить REVIEW_TESTS → IMPLEMENTATION → REVIEW_IMPLEMENTATION при обоих именах.
- Факт: после первого next уже подтверждены `REVIEW_TESTS` и reviewer, ревьюер зарегистрирован. `_confirm_review_pass` снова делает next. При активном назначении ответ WAIT без поля `revision`. Сводка берёт `stand-admission-v1`, активный пакет хранит digest конфигурации, review отвечает DENIED `revision_mismatch`. До IMPLEMENTATION и REVIEW_IMPLEMENTATION сценарий не доходит. `W15-02-a-review-implementation` регистрирует один раз и на том же продукте проходит дальше.
- Причина: повторный вход в `_confirm_review_pass` после уже выполненных next и register.
- Рекомендация: после первого REVIEW_TESTS либо один раз вызвать `_confirm_review_pass`, либо зарегистрировать ревьюера и подать PASS по данным того же пакета с фактической `revision`. Сохранить оба slug и оба раздельных ревью. Проверять вместе с T15-B12.
- Сохранить: отказ review при чужой ревизии из W15-02-a-deny-revision.

## T15-B14. W15-02-d-sensitivity-slug не вызывает CLI и отсутствует в логе

- Место: [w15_support.py](../../../../../../../scripts/tests/w15_support.py) `run_slug_naming_paired_control`; вызов из `test_W15_02_sensitivity`; [contract-coverage.md](../contract-coverage.md); [unittest.log](../runs/0100/7-w15-r2/unittest.log).
- Критерий: контроль чувствительности — рабочая база и заведомо дефектный вариант с отказом нужной проверки на реальном входе. Пустой или тавтологичный контроль не является RED/GREEN наблюдателя. В логе должен быть виден исполненный ID.
- Факт: функция сравнивает три кортежа Python и не вызывает CLI. `test_W15_02_sensitivity` завершается `ok`. Строки `W15-02-d-sensitivity-slug` в логе P(15) нет: helper не печатает `SUBTEST`. Покрытие помечает ID как GREEN «парный контроль slug/evidence».
- Причина: контроль не подключён к публичному next после submit.
- Рекомендация: строить контроль на двух стендах CLI: после submit slug с `lifecycle-` и без него должны различаться наблюдаемой фазой/ролью; отдельно показать отказ той же проверки на ответе без REVIEW_COMBINED. Печатать ID в лог. Не считать успехом сравнение литералов.
- Сохранить: существующие `run_approve_effect_paired_control` / `run_register_reserve_paired_control`, которые отвергают фиктивный эффект.

## T15-B15. W15-03-d сравнивает бюджет до ревью реализации и не доходит до launch 2

- Место: [test_w15.py](../../../../../../../scripts/tests/test_w15.py) `W15-03-d-return-new-launch`, снимок `before_budget` сразу после TESTS PASS и assert `reviewsConducted` после return; [W15-03.md](../../../../tests/W15-03.md) вариант d; лог `AssertionError: 7 != 6` на этой строке.
- Критерий: исчерпать TESTS 3+3 с PASS на шестой попытке; на первой реализации зарегистрировать CHANGES_REQUIRED; return не обнуляет счётчики; new-launch открывает TESTS с launch 2, attempt 1, reviewIndex 7, новым чатом ревьюера и передачей обеих сводок.
- Факт: после шести ревью TESTS `reviewsConducted` равен 6. Затем тест сам регистрирует CHANGES_REQUIRED реализации, счётчик становится 7. После return assert требует прежние 6. Падение 7 != 6 означает, что седьмое ревью учтено и return его не стёр. Покрытие ошибочно пишет «reviewIndex нового launch: ожид. 7, факт. 6». Цепочка new-launch, attempt 1, reviewIndex 7, новый чат, IMPLEMENTATION с попытки 2 и обе версии в этом прогоне не исполнялись. Даже после этой строки тест читает `attempt` и `reviewIndex` из `data` new-launch; ответ `handle_new_launch_intent` этих полей не содержит. W15-03-c сверяет reviewIndex через `budget_view`.
- Причина: снимок бюджета взят до обязательного ревью реализации; покрытие неверно прочитало лог.
- Рекомендация: снимать бюджет после CHANGES_REQUIRED реализации и после return требовать те же ненулевые значения. Дальше читать launch/attempt/reviewIndex из состояния и следующего назначения, проверять новый чат ревьюера и передачу обеих сводок. Совместно проверить отказ повторного new-launch.
- Сохранить: W15-03-c (передача finding с `location`, reviewIndex, запрет чата L1).

## T15-B16. W15-03-e не копирует d и пропускает возврат при оставшихся попытках TESTS

- Место: [test_w15.py](../../../../../../../scripts/tests/test_w15.py) `W15-03-e-*`; [W15-03.md](../../../../tests/W15-03.md) вариант e.
- Критерий: независимые копии d; по одному убрать ownerDecision, заменить ссылку на отказ/версию/ID замечания, оставить активное назначение; при отказе нет нового бюджета и старый PASS не восстанавливается. Отдельно возврат при оставшихся попытках TESTS внутри прежнего запуска без обнуления.
- Факт: e-no-owner и e-wrong-launch стартуют с `_drive_to_review` + TESTS PASS, без исчерпания 3+3, без CHANGES_REQUIRED реализации и без return из d. GREEN этих двух вариантов не воспроизводит отказ на копии d. e-bad-finding / e-bad-revision / e-active-assignment дают RED: return отвечает OK. Это согласуется с тем, что `handle_return` не сверяет finding, revision и активное назначение, но предусловие всё ещё не копия d. Варианта возврата при оставшихся попытках TESTS в файле нет.
- Причина: отрицательные случаи поставлены на укороченный стенд; обязательный положительный возврат внутри launch пропущен.
- Рекомендация: каждый отказ e готовить полной цепочкой d и менять ровно одно условие. Добавить возврат при неизрасходованном бюджете TESTS: счётчики launch 1 сохраняются, IMPLEMENTATION не выдаётся, new-launch не открывается. После отказа проверять бюджет и сохранность/потерю PASS по постановке.
- Сохранить: W15-02-c-return после изменения принятого входа; W15-03-c-no-owner / wrong-previous на своём сценарии c.

Покрытие запуска 2 нельзя принимать: ложные RED T15-B12/B13/B15, тавтология T15-B14, неверная расшифровка `7 != 6`, утверждение что ID launch 1 остаются RED при GREEN `test_W15_01` и старых вариантах W15-02/03 на сохранённой реализации launch 1. Противоречий ожиданий W15-02-a и W15-02-d при одинаковом slug нет: a вызывает next с новым requestId, d — нет. После исправления T15-B12 оба должны требовать REVIEW_COMBINED для `lifecycle-` и ловить отсутствие этой фазы для прочих slug.
