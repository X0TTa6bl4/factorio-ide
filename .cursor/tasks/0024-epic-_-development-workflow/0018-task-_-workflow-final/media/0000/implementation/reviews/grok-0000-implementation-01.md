Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0018-task-_-workflow-final/0000-workflow-final.md` · IMPLEMENTATION · запуск 1 · попытка 1/6 · индекс 1 · исполнитель composer-2.5
Объём: полное первое ревью IMPLEMENTATION корня 0000. Предыдущая сводка цикла: [grok-0000-tests-06.md](../../tests/reviews/grok-0000-tests-06.md).
Версия: TESTS PASS SHA256=`a3ddd4f45f29327f3e4fed6093f6f0220241a5f1fbefb36f9d894981d0051014`, 140 файлов. Сверил хеши сам: тесты и помощники совпали; у `0100-tests.md` сменились только YAML `status`/`updated`. Check управляющего не подменял. Продукт: `acceptance.py`, `envelope.py`, `journal_ops.py`, `lifecycle.py`, `workflow.py`. Leftover `14276485aaa1490e` и исторический `3e0a52705df8490d` на месте, 15 файлов media 0012.
Доказательства: последний лог [5-20261226024007](../runs/0200/5-20261226024007/unittest-p18-01-02.log) — `Ran 3 tests in 162.946s` / `FAILED (failures=2)`; `.exitcode` пуст. GREEN JSON нет. 0200 in-progress, AC без галочек, 0300 planned. FINAL/ALL/verify не выполнялись. Docker пуст. Таблицу исполнителя не принимал.

Открытые блокеры, по зависимости исправлений:

**I18-T1** — принятый W18-02-b требует выдачи зависимой A при занятом резерве B. Вернуть на TESTS.
Место: `.cursor/scripts/tests/w18_support.py` `run_w18_02_b_architecture_gate`; стенд `prepare_closed_module_and_package` / `w17_support.py`.
Критерий: 10.3 «Активная работа возвращает WAIT»; W17-02-a — до допуска next может выдать независимую B, не A; на независимом стенде исключить занятый резерв. W18-02-b требует next до и после допуска, затем после рестарта задачу A.
Факт: после пакета `before_admit` — ещё один `next`. По W17-02-a-reserve-isolation этот вызов выдаёт B и занимает резерв; следующий `next` даёт WAIT. Тест запрещает только выдачу A и не освобождает B. После APPROVED, resume и рестарта он требует A.
Пара контролей без нового прогона:
- занятый резерв: TESTS [попытка 6](../../tests/runs/0100/6-20261226050349/unittest-w18.log) — после рестарта `WAIT`/`active`, assignment `A5`, phase `TESTS`/`0100`, не `0003`. Это сохранение активной работы.
- свободный резерв: W17-02-b и W12-03 не вызывают `next` между пакетом и architecture; после APPROVED A доступна. W12-03 на TESTS упал иначе: рестарт восстановил назначение ревью M `A4`.
На прогонах IMPLEMENTATION 1–4 зависимость не открывалась (`tests_not_ready`). На прогоне 5 W18-02-b не попал в FAIL только вместе с I18-B1.
Зачем менять принятые тесты: текущее ожидание A сразу после занятого B противоречит 10.3 и W17-02. Нужны раздельные стенды: свободный резерв — выдача A после допуска и рестарта; занятый — WAIT, пока B активна. Контроль TESTS 6 воспроизводит дефект ожидания. После нового TESTS PASS повторить P(18,01+02).

**I18-B1** — вне области 0018 сняты активный резерв и `tests_not_ready` по произвольному прошлому APPROVED.
Место: `journal_ops._reconcile_active_after_architecture` вызывается из `handle_next` и `handle_resume` до проверки WAIT; `dependent_task_after_architecture` переставляет кандидатов и обнуляет чужой focus; `workflow._architecture_approved_in_journal` в `evaluate_transition_gate` гасит `tests_not_ready`.
Критерий: 10.3 сохраняет активное назначение; W17-02-c отзывает допуск при смене контракта, входа или реализации M; `architecture.gate_approved` сверяет модуль, digest пакета и файл решения. Область 0018 — только `acceptance.py` и пакет приёмки.
Факт: reconcile снимает `assignment`, если есть planned, пакет задачи не равен первому planned и у какого-либо закрытого модуля `gate_approved`. `_architecture_approved_in_journal` возвращает true по последнему architecture APPROVED, если файл решения существует: без модуля, revision, packageDigest и текущего пакета. `dependent_task_after_architecture` так же берёт последний APPROVED без сверки текущей версии. Из-за этого прогон 5 мог открыть A при незавершённой B и обойти `tests_not_ready`.
Причина: обход занятого резерва и STRICT-допуска TESTS, чтобы удовлетворить I18-T1. Контроль не ослаблять. Убрать эти правки из 0018; корректный W17-02/W12-03 оставить владельцу 0017 с доказательством. Совместно проверить: занятый B → WAIT; свободный резерв → A один раз; смена версии M снова закрывает A.

**I18-B2** — close после сохранённого CHANGES_REQUIRED даёт `review_not_complete`. Владелец 0008/0015, не `acceptance.py`.
Место: `workflow.close_inputs` строки 486–490; `journal_ops.handle_review` пишет в событие `openFindings`; `review.merge_open_findings` не снимает прежние OPEN, если PASS пришёл с пустым `findings`.
Критерий: W18-02-a — закрыть самостоятельный fix-up и сохранить замечания исходного этапа; W18-02-d — после повторной приёмки реальный close и один коммит. `close_inputs` отвергает close, если последнее событие задачи не review, verdict не PASS, `openFindings` непустой либо нет PASS нужной фазы. Контроль не ослаблять.
Факт прогона 5: W18-01-a STANDARD/LIGHT/STRICT без предшествующего CR закрываются. W18-02-a после CR родителя и PASS fix-up: close STANDARD `review_not_complete`, seq 24, дефект [W18-02-a-fix-close.json](../../tests/defects/W18-02-a-fix-close.json), задача 0022, путь `0025-fixup.md`. W18-02-d после CR реализации, return, resume, L2 и двух PASS: close BLOCKED `review_not_complete`, seq 75. До close тест уже прошёл return/new-launch/L2, то есть полный цикл до close достигнут.
Причина: PASS регистрируется, но в `last.openFindings` остаются OPEN-замечания прошлого CR; `close_inputs` считает любой непустой список отказом. Замечания нужно сохранить в истории и при этом дать close после действительного PASS без открытых блокеров текущего допуска. Вернуть владельцу с этими двумя маршрутами. Проверить вместе: W18-01 close без CR; W18-02-a fix-up close; W18-02-d close после L2; отказ close при живом OPEN-блокере текущего ревью.

**I18-B3** — правки вне области 0018; дефекты 0015–0017 не возвращены владельцу как отдельные постановки.
Место: diff `envelope.py` (`RESUME_PAYLOAD_KEYS` + `externalIds`), `lifecycle.py` (return снимает назначение), `journal_ops.py` (resume launch, return, architecture), `workflow.py` (resume/block, gate).
Критерий: корень 0018 ограничивает реализацию `workflow_v2/acceptance.py` и пакетом приёмки.
Факт: на прогоне 5 часть прежнего RED TESTS сдвинулась (resume, launch, снимок 0012, new-launch после return), но это сделано чужими файлами. I18-B1 показывает, что часть этих правок ломает 10.3/W17-02. Оставить в 0018 только согласованный `acceptance.py`. Остальное — владельцам с сценарием и логом.

**I18-B4** — `acceptance.py`: пропуск media 0012 снят, живая очередь на прогоне 5 согласована с W18-02-c; полный GREEN 0200/0000 нет.
Место: `acceptance._should_skip_live_path` теперь для `/0012-task-_-acceptance/media/` возвращает False, поэтому leftover и `media/queue/state.json` 0012 входят в снимок. Прогон 1 ещё видел пропуск `queue/state.json`; прогон 5 не дал FAIL по W18-02-c.
Критерий: W18-02-c — снимок вокруг действительного цикла видит media 0012; leftover не переписывать. Для PASS нужны зелёный обязательный перечень 0200 и FINAL 0300.
Факт: W18-01 и sensitivity на прогоне 5 ok. W18-02 красный. Полный P(18) без `-k` не запускался. 0300 не начат. Частичный прогон не даёт GREEN. После закрытия I18-T1 и продуктовых отказов нужен полный P(18,01+02) с логом, затем 0300.

Возврат на TESTS обязателен из‑за I18-T1. I18-B1–B4 остаются открытыми на текущей реализации.
