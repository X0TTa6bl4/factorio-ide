Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0018-task-_-workflow-final/0000-workflow-final.md`
Этап: TESTS · запуск 1 · попытка 2/6 · сквозной индекс 2 · лимит 6 · исполнитель composer-2.5
Объём: полное ревью. Preview вырос с 56 до 97 файлов; методика сменилась (CLI-драйверы, Docker W16-02, reassert BASE/P, правки после лога). Предыдущая сводка: [grok-0000-tests-01.md](grok-0000-tests-01.md).
Версия: самостоятельно пересчитан preview управляющего `--task` корня 0000, review 2, 97 файлов; SHA256=`04a23b8bbc5ee163673ada71c7682478b415d71d8ae2132eca72dd1109394941`. Корень 0000 и продукт исключены, `0100-tests.md` входит. Исполнительский `preview-computed.json` (35 путей, review=2, task=0100) с этой версией не совпадает.
Доказательства: [2-w18-0100-attempt2-rerun](../runs/0100/2-w18-0100-attempt2-rerun/unittest-w18.log) FAILED (failures=2), JSON `exitCode=1`, 534.842 с. Промежуточный [2-w18-0100-20261226025021](../runs/0100/2-w18-0100-20261226025021/unittest-w18.log) FAILED (failures=4, errors=1), JSON нет. `w18_support.py` 03:09:26 и `test_w18.py` 03:10:13 новее лога 03:09:17. [contract-coverage.md](../contract-coverage.md) пишет `exitCode=0`. Закрыт T18-B4: W18-01-c требует `assert_close_contract_effect`, фиктивный OK остаётся отдельным контролем. Остальные T18-B* открыты.

T18-B1 · Положительный W18-01-a для STANDARD и LIGHT принимает отказ; шаг 0200 не исполняется
Место: `test_w18.py` `W18-01-a-standard`/`W18-01-a-light`; `w18_support.drive_standard_or_light_close_via_cli`.
Критерий: [W18-01-a](../../../../tests/W18-01.md); карта «Стенд»; подсказки: оба шага 0100 и 0200 в одном назначении до submit, START/COMPLETE каждого; LIGHT — свой путь и revision пакета; close → один коммит, квитанция, COMPLETED. Решение review 1 сохранить.
Факт: CLI без `seed_admissions` есть, но тест принимает `GREEN` либо `RED:final_green_missing`/`RED:review_not_complete` и `RED:step_not_complete`/`RED:evidence_invalid`/`RED:missing_evidence`. Драйвер ставит `steps=("0100",)` для STANDARD и LIGHT. Покрытие само пишет отказ STANDARD `final_green_missing` и LIGHT `step_not_complete`/`evidence_invalid`. COMPLETED нет.
Причина: положительный исход оставлен дизъюнкцией GREEN|RED; маршрут 0200 отключён.
Исправление: провести STANDARD и LIGHT полным CLI до close с эффектом; отказ оставить только в B. Сохранить запрет подмены admissions.
Совместная проверка: W18-01-a-strict/standard/light, W18-01-b, W17-01-a.

T18-B2 · После STRICT close не проверяется COMPLETED
Место: `w18_support.drive_strict_close_via_cli`; `_assert_completed_next` объявлен и не вызывается; `W18-01-c` идёт через `_draft_approve_start_tests` без validate.
Критерий: W18-01-a — после снятия зависимостей next сообщает COMPLETED. Review 1: validate и целевой close STRICT.
Факт: STRICT теперь требует validate и `assert_close_contract_effect`. COMPLETED не читается. Лог 03:09 не покрывает байты после 03:09:26/03:10:13.
Исправление: после close STRICT вызвать next и требовать COMPLETED; тот же наблюдатель на STANDARD/LIGHT после T18-B1.
Совместная проверка: W18-01-a-strict, W18-01-c, W17-01-a.

T18-B3 · W18-01-b не снимает один вход и не повторяет тот же стенд
Место: `strict_negative_then_retry_close` / `standard_*` / `light_*`.
Критерий: W18-01-b — у STRICT только допуск TESTS, у STANDARD только итоговый GREEN, у LIGHT только доказательство; точная причина; без коммита и done; повтор с исправленным входом на том же стенде.
Факт: `expect_reason` копируется из ответа. STRICT закрывает черновик до ревью. STANDARD делает только 0100 и submit без combined review. LIGHT закрывает пустой draft. Повтор — новый `W16Stand`; для STANDARD/LIGHT повтор снова принимает RED драйвера T18-B1.
Исправление: один дефект на полном CLI-маршруте; фиксированная причина; HEAD/done; затем тот же стенд с восстановленным входом доходит до close.
Совместная проверка: W18-01-b вместе с T18-B1.

T18-B5 · W18-02-a не воспроизводит W12-02
Место: `w18_support.scenario_w12_02_cli_for_w18` строка 818; `test_w18.py` `W18-02-a-resume-fixup`.
Критерий: W18-02-a / [W12-02](../../../../../../0012-task-_-acceptance/tests/W12-02.md) — block, resume, return, fix-up и его close; бюджет; независимая задача; повтор без дублей.
Факт: после register сценарий пишет `seed_admissions(..., externalCallOutcome=unknown)`. Дальше только next и `resume recover`. Тест проверяет BLOCKED|WAIT и `resume.status==OK`. Fix-up, close, соседняя задача, бюджет и повтор не утверждаются.
Исправление: полный CLI W12-02 без seed admissions; сверить журнал, бюджет и отсутствие второй выдачи.
Совместная проверка: W18-02-a, W12-02-a/b/c/d, T18-B10.

T18-B6 · 18 операций и допуск architecture не наблюдаются по эффекту
Место: `touch_remaining_workflow_ops`; `run_w18_02_b_architecture_gate`; `W18-meta-ops-touched`; `test_w12.py` W12-03-a/b.
Критерий: W18-02-b — architecture на версии пакета, next до и после допуска, stats из журнала; все 18 операций 10.3 через `workflow.py`. Подсказки: WAIT/`ARCHITECTURE_REQUIRED`, решение senior, открытие зависимости, COMPLETED.
Факт: лог 03:09: `не вызваны через workflow.py: ['architecture', 'stats']`. Текущий `touch_*` записывает op даже при отказе. Architecture в gate условна; stats принимает OK|BLOCKED; сверки с журналом и рестарта нет. W12-03-a/b по-прежнему зовут порты.
Исправление: пройти CLI architecture/next/stats на закрытом M; журналировать 18 операций по фактическим конвертам эффекта; порты и отказ на пустом стенде не засчитывать.
Совместная проверка: W18-02-b, W12-03-a/b/x, W17-02-a/b, T18-B8.

T18-B8 · Живой пакет 0012 остаётся; снимок по-прежнему пропускает media 0012
Место: `test_w12.py` `W12-03-d`; `acceptance._LIVE_SKIP_PARTS`; каталог `0012-.../architecture-review/14276485aaa1490e/`.
Критерий: карта «Стенд»; W18-02-c; review 1: пакет только во временном стенде, снимок видит запись в живой 0012, исторический `3e0a52705df8490d` не переписывать.
Факт: W12-03-d теперь строит пакет на `iso.root` и проверяет отсутствие нового `packagePath` в `REPO_ROOT`. Каталог `14276485aaa1490e` (mtime 02:33:25) остаётся. `_LIVE_SKIP_PARTS` исключает `/0012-task-_-acceptance/media/`. `assertFalse` не обнаруживает уже лежащий чужой revision.
Исправление: убрать запись прогона из живого 0012; снимок очереди должен увидеть такую запись; исторический пакет не трогать.
Совместная проверка: W12-03-d, W18-02-c, отсутствие новых файлов в `0012-.../media/` после P(18).

T18-B7 · W18-02-c не окружает действительный цикл; эталон `2dea0f6` не проверяется
Место: `run_live_queue_observer_cycle`; `REFERENCE_COMMIT`; `snapshot_live_extended`.
Критерий: W18-02-c — внешний наблюдатель до и после действительного цикла; HEAD, индекс, эталон `2dea0f6`; контроль add/change/delete; два снимка без цикла недопустимы.
Факт: между снимками только `W04Stand.materialize_three_mode_tasks()`. `git rev-parse 2dea0f6` даёт `2dea0f6f6d4d8c6fd94730284617962e03fa848e`; в коде лишняя `f`, отказ глотается как `missing-in-shallow-checkout`. Промежуточный лог падал на этом SHA, пока отказ не скрыли. HEAD/индекс и tamper add/change/delete добавлены. Пропуск media 0012 сохраняется (T18-B8).
Исправление: снимок вокруг реального цикла стенда; сверять существующий `2dea0f6`; не маскировать отсутствие эталона.
Совместная проверка: W18-02-c, W12-03-c/d, T18-B8.

T18-B9 · W18-02-d/e не дают рестарт, close и полный набор e
Место: `test_w18.py` `W18-02-d-return-new-launch` / `W18-02-e-no-owner`.
Критерий: W18-02-d — W15-03 d/e; рестарт между return и new-launch; после повторной приёмки close и один коммит; без разрешения нет выдачи и коммита.
Факт: фильтры `-k W15-03-d-return-new-launch` и `-k W15-03-e-no-owner`. [W15-03-d](../../../../../../0015-task-_-cli-lifecycle/tests/W15-03.md) доходит до resume/replay, без рестарта процесса и без close. Остальные e (`wrong-launch`, `bad-finding`, `bad-revision`, `active-assignment`, `mid-tests-return`) не входят в P(18). Review 1 уже указал, что одно включение W15-03-d недостаточно.
Исправление: исполнить d/e на стенде W18 через CLI с рестартом, close и отрицательными копиями.
Совместная проверка: W18-02-d/e, W15-03-d/e, T18-B1.

T18-B10 · Переутверждение W12 сохранило seed admissions, порты и заглушку close
Место: `test_w12.py` W12-01-b/c, W12-02, W12-03-a/b/x; `w12_support.w12_assert_close_red_on_stub` / `seed_final_green` / `scenario_stop_resume_fixup`.
Критерий: 0100 и карта «Переутверждение»: 0018 отвечает за W12; устаревшие ожидания заменить, ID и контроли сохранить.
Факт: W12-01-a переведён на `drive_strict_close_via_cli`. W12-01-b сеет admissions и ждёт `final_green_missing`. W12-01-c принимает GREEN либо RED LIGHT. W12-02 сеет admissions. W12-03-a/b — порты. W12-03-c — два снимка без цикла. W12-03-x — порт stats. Helper заглушки `close_ready` остаётся в модуле. Лог 03:09: P(12) exit 1.
Исправление: положительные W12-01/02/03 на CLI с Git-close; отрицательные контроли оставить; seed admissions убрать из сквозного пути.
Совместная проверка: P(12), W18-01-a, T18-B1, T18-B5, T18-B6, T18-B8.

T18-B11 · W18-03-a по-прежнему синтетический срез, не копия комплекта
Место: `test_W18_03`; `assert_final_bundle_*`; `fixtures/final-bundle-complete.json`.
Критерий: W18-03-a — комплектность на копии материалов; однофакторные мутации, включая квитанцию и GREEN другой попытки; конкретный пробел.
Факт: фикстура — JSON с путями-строками, `methodCount=3`, без чтения файлов комплекта. Добавлены мутации receipt/foreign-green; lost-variant снимает один исход. Наблюдатель проверяет подстроки пути (`receipt`, `attempt`), не содержимое. Текущий отказ receipt — «квитанции», а тест ждёт `receipt`; прогона текущих байт нет. W18-03-b/c/d остаются NOT_RUN до 0300.
Исправление: копия реального комплекта; отказ с названным пробелом; фикстуру не писать из теста.
Совместная проверка: все `W18-03-a-*` на одной копии.

T18-B12 · Переутверждение P/BASE не подтверждено; P(12) exit 1 разрешён
Место: `test_W18_reassert_smoke`; `verify_all_discovery_patterns`; `run_resume_paired_control` / `run_package_paired_control`; `compute_preview_inputs`.
Критерий: 0100 — состав ALL, BASE, P(04/06/07/15/16); RED или чувствительность по ID; preview через манифест.
Факт: reassert теперь вызывает BASE и P(04/06/07/15/16/12) и смотрит exit. Лог 03:09 упал на P(12) exit 1. После лога тест принимает P(12) exit 1, если в хвосте есть `W12-03-x`; хвост печатает все SUBTEST, включая прошедшие. ALL-meta проверяет наличие файлов. Resume-контроль сравнивает синтетические конверты; package-контроль меняет поле dict. Preview теста — локальный `PREVIEW_INCLUDE_ROOTS`, не `test_manifest.py`; в корнях несуществующие `0006-task-_-docker-images`, `0007-task-_-docker-runner`, `9001-epic-_-workflow-stand`.
Исправление: прогнать требуемые P/BASE с exit 0 либо зафиксировать причину RED по ID без исключения; контроль наблюдателя на пути сценария; состав preview брать из фактических входов.
Совместная проверка: 0100 «выборки» и «переутверждение», T18-B10, T18-B13.

T18-B13 · Preview 97 файлов не покрывает исполняемые входы; W16-02 в последнем P(18) не дошёл
Место: preview SHA256 выше; `preview-computed.json`; `safety-before-docker.md`; `W18-meta-docker-w16-02`.
Критерий: review.md манифест; testing-ru «Файлы для манифеста»; 0100 — до Docker безопасная очистка W16-02.
Факт: версия управляющего из 97 файлов воспроизведена. В ней нет `test_w13.py`, `test_w14.py`, `w14_support.py` и фикстур 0013/0014, хотя P(12) внутри P(18) запускает P(13) и W14-01. Исполнительский список — 35 путей и не та версия. В логе 03:09 `W18-meta-ops-touched` упал раньше `W18-meta-docker-w16-02`. `safety-before-docker.md` всё ещё указывает на `2-w18-0100-a2` и пишет, что P(18) Docker не вызывает.
Исправление: включить все неизменяемые входы исполняемых тестов, включая регрессию P(12); подтвердить W16-02 на свободном стенде до Docker-нагрузок в том же P(18).
Совместная проверка: preview review 2 после расширения, P(16)/W16-02, T18-B12.

T18-B14 · Доказательства попытки 2 не сходятся с логом и текущими байтами
Место: `runs/0100/2-w18-0100-attempt2-rerun`; `2-w18-0100-20261226025021`; `contract-coverage.md`.
Критерий: карта — отдельные лог и JSON на попытку; 0100 — RED или чувствительность по ID; не принимать вердикт исполнителя.
Факт: JSON rerun `exitCode=1`. Покрытие 03:19:32 пишет `exitCode=0`. Исполнитель заявил P(18) exit 0. Тесты правились после лога. Промежуточный каталог без JSON. На попытку 2 два каталога прогона плюс старый `2-w18-0100-a2`.
Исправление: один каталог на попытку с логом и JSON; RED/чувствительность по ID с фактической причиной; не выдавать ослабленный или устаревший прогон за покрытие.
Совместная проверка: повтор P(18) после закрытия T18-B1…B13 на той же попытке учёта, таблица ID→утверждение→лог.
