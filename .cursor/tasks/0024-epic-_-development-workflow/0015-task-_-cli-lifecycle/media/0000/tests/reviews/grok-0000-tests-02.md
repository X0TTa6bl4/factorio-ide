Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0000-cli-lifecycle.md`
Этап: TESTS · запуск 1 · попытка 2/6 · сквозной индекс 2 · исполнитель composer-2.5
Предыдущая сводка: [grok-0000-tests-01.md](./grok-0000-tests-01.md). Открытые ID: T15-B1..T15-B9.
Объём: повтор после правки тестов; из‑за смены методики W15 и переутверждения W02/W04/W05/W08 этап проверен полностью. Preview 40 путей, SHA256 `75089e9253e3c43af2dccb8db321a1f52ee6492caf5154547c2edadfcc2c9338` совпал с поручением; продукт в состав не входит.
Доказательства: [2-w15-r1/unittest.log](../runs/0100/2-w15-r1/unittest.log) (P(15), 23.394 с, exit 1, 50 FAIL), [2-reapprove](../runs/0100/2-reapprove/), [contract-coverage.md](../contract-coverage.md). RED approve без `planned` и close `close_ready` сохраняется. T15-B8 закрыт: draft через create, deny-etalon снимает эталон при валидном decisionPath. T15-B9 закрыт для наблюдаемых CLI-команд через `assert_cli`. Остальные ID не закрыты: после появления эффекта часть утверждений не достигнет GREEN либо пройдёт без нужного наблюдения.

## T15-B7. Переутверждение W04/W05/W08 несовместимо с конечным CLI

- Место: `test_w04.py` W04-01-c; `test_w05.py` W05-01-x, W05-02-b; `test_w08.py` W08-03-x; [p04.log](../runs/0100/2-reapprove/p04.log), [p05.log](../runs/0100/2-reapprove/p05.log), [p08.log](../runs/0100/2-reapprove/p08.log); карта эпика, T15-B7 из [grok-0000-tests-01.md](./grok-0000-tests-01.md)
- Критерий: на TESTS заменить только ожидания заглушек, сохранив ID и отрицательный контроль; P(04), P(05), P(08) входят в GREEN 0015; digest сводки — фактические байты; резерв после register остаётся занятым до submit.
- Факт: W04-01-c и W05-01-x вызывают `review` с `digest: "a"*64` без register ревьюера и требуют OK. W05-02-b требует занятый резерв и WAIT, затем без submit/снятия резерва ждёт `next` с REVIEW_IMPLEMENTATION. Остальные W04 по-прежнему двигают STRICT через `seed_review_pass`. W08-03-x после появления команды принимает любой не-OK, бюджет CLI не сверяет. Текущий RED — `unknown_command` / снятый резерв / reviewPass; после 0015 эти ID не смогут стать GREEN вместе с W15-01-c, W15-02-a и W15-03-b.
- Причина: заглушку заменили другим недостижимым ожиданием, конфликт переходов не закрыт.
- Рекомендация: для W04-01-c и W05-01-x провести публичный review с digest фактических байт и зарегистрированным вызовом; W05-02-b после WAIT завершать исполнение через submit, не seed и не ручное снятие assignment; seed_review_pass в оставшихся переходах W04 заменить тем же CLI-путём либо явно отделить условие. Сохранить запрет PASS из `reviewPass` в register.
- Совместная проверка: P(15)+P(04)+P(05)+P(08); W15-01-c, W15-02-a, W04-01-c, W05-01-x, W05-02-b, W08-03.

## T15-B1. Серии W15-02-b не соответствуют 3+3, infra и REPAIR

- Место: `test_w15.py` `budget_cases`; `budget-sequences.json`; [W15-02](../../../../tests/W15-02.md); 7.6; T15-B1
- Критерий: отдельные серии 3+3, 2+3, один ID не ускоряет переход, независимые бюджеты STRICT, 8 MISSED без девятого вызова, две одинаковые infra, REPAIR без расхода.
- Факт: варианты теперь вызывают CLI `review`, но `W15-02-b-3plus3` гоняет `eighth_no_pass` (8 CR), `W15-02-b-infra-repeat` подаёт `infra_failure` как сводки review, `W15-02-b-repair-no-spend` всё равно вызывает review, `W15-02-b-one-id-no-early` использует `mixed_route` без повтора одного ID. После первого review нет FIX/`next`/нового register. Наблюдатель читает необязательные `state.budgets.*`. Независимые бюджеты STRICT не проверяются. Сейчас RED на approve, сами серии не исполняются.
- Причина: имена вариантов не совпадают с подаваемой последовательностью и с правилами 7.6.
- Рекомендация: для каждого ID подать свою последовательность через CLI; между учитываемыми CR выдавать FIX и новый вызов ревьюера; infra и REPAIR не маскировать сводкой CHANGES_REQUIRED; сверять reviewsConducted, attemptsConsumed, stopped и отказ девятого вызова; бюджет TESTS и IMPLEMENTATION считать раздельно.
- Совместная проверка: W15-02-b и W08-03-a..e на одной последовательности; CLI не принимает исход, который порт отвергает.

## T15-B2. Отказы review не отделены от отсутствия register; PASS берётся из ответа

- Место: `W15-02-a-deny-*`, `W15-03-b-empty|foreign-id`, `assert_review_pass_effect`; T15-B2
- Критерий: свой ID, чужая ревизия и изменённая сводка не дают допуска; пустой файл и чужой ID не дают PASS; эффект PASS наблюдать независимо от самоотчёта.
- Факт: deny-варианты после `_drive_to_review` не регистрируют ревьюера. empty/foreign пишут digest `"a"*64`, не хеш файла. `assert_review_pass_effect` считает PASS, если `data.verdict == "PASS"`, даже без записи в admissions. После реализации deny может пройти из‑за неподтверждённого вызова, а OK с verdict PASS — без журнального допуска.
- Рекомендация: перед deny и confirm регистрировать вызов; digest считать по байтам; foreign-id отличать от bad-digest; PASS подтверждать журналом и admissions, не полем ответа. Сохранить контроль фиктивного OK review.
- Совместная проверка: W15-02-a, W15-03-b, W08-01, W15-01-c.

## T15-B3. REVIEW_IMPLEMENTATION и реальное доказательство submit не проверяются

- Место: `W15-02-a-review-implementation`, `_drive_to_review`; [W15-02](../../../../tests/W15-02.md); T15-B3
- Критерий: STRICT после GREEN реализации назначает REVIEW_IMPLEMENTATION; submit принимает реальный результат `test` либо ручной LIGHT.
- Факт: вариант после TESTS PASS проверяет только фазу IMPLEMENTATION, без GREEN шагов и без REVIEW_IMPLEMENTATION. submit пишет самодельный JSON с `selectionId`, не `results.json` фактического прогона. Сейчас RED на approve.
- Рекомендация: после IMPLEMENTATION GREEN запросить REVIEW_IMPLEMENTATION; submit подавать согласованный результат действующего `test` с digest файла. STANDARD/LIGHT REVIEW_COMBINED сохранить.
- Совместная проверка: W15-02-a с W04-01-c и W05-02-b.

## T15-B4. return не опирается на подтверждённый TESTS PASS

- Место: `W15-02-c-return`; [W15-02](../../../../tests/W15-02.md); T15-B4
- Критерий: после TESTS PASS изменить принятый вход; return отзывает GREEN и допуск, хранит историю и бюджеты.
- Факт: review PASS вызывается без register ревьюера и без проверки эффекта; затем return. Утверждение `not (testsReviewPass or testsPass)` истинно и без предшествующего PASS. GREEN шагов не наблюдается.
- Рекомендация: сначала получить PASS тем же путём, что W15-03-b-confirm; затем сменить вход, return, новым процессом сверить отзыв допуска/GREEN, историю и бюджет.
- Совместная проверка: W15-02-c и W04-01-e.

## T15-B5. Обрыв процесса остаётся гонкой; after-register принимает любой ненулевой код

- Место: `interrupt_cli`, `W15-03-a-crash-after-register`; [W15-03](../../../../tests/W15-03.md); T15-B5
- Критерий: оборвать процесс после события до проекции и после register до результата; resume восстанавливает seq и назначение.
- Факт: обрыв — опрос 1 мс / 5 с; если CLI успевает завершиться, `killed` ложен. Для register достаточно `returncode not in (0, None)`, то есть обычный отказ без SIGKILL. Сейчас RED на approve, interrupt не исполняется. После 0015 сценарий может не воспроизвести границу эффекта.
- Рекомендация: фиксировать обрыв на наблюдаемой публикации события при ещё старой проекции; для after-register требовать killed либо доказанный обрыв после события register, не любой ненулевой exit. Сохранить сверку seq, старых событий и WAIT.
- Совместная проверка: W15-03-a и W03-03-a/c.

## T15-B6. new-launch не проверяет передачу решений

- Место: `W15-03-c-new-launch`; [W15-03](../../../../tests/W15-03.md); W05-03-a; T15-B6
- Критерий: после остановки и ownerDecision — новый launch, seq, локальные счётчики, история, reviewIndex, новые чаты и передача решений.
- Факт: проверяются L2, seq, reviewIndex, отсутствие `C-l1` и replay. Передача открытых решений и сброс локальных счётчиков не наблюдаются. Сейчас RED на approve.
- Рекомендация: после подтверждённой остановки сверить передачу прежних решений/открытых ID и нулевые локальные счётчики L2 при сохранённом reviewIndex.
- Совместная проверка: W15-03-c с W05-03-a/c.

## T15-B10. Preview не включает входы включённого `test_w08.py`

- Место: [preview-includes.md](../preview-includes.md); `test_w08.py` / `w08_support.py`
- Критерий: в манифест входят тесты и неизменяемые входы ожиданий, включая фикстуры и помощники.
- Факт: в preview есть `test_w08.py`, `w08_support.py`, `budget-sequences.json` и `review-summary-pass.json`. `test_w08.py` читает также `review-package-complete.json`, `review-package-incomplete.json`, `review-summary-changes.json`, `review-summary-conflict-blocked.json`, `review-summary-x-pass.json`, `review-origin-sequences.json`. `w08_support.py` импортирует `w07_support.py`. Эти пути в 40 файлов не входят. Хеш поручения совпал с заявленным составом, состав неполон.
- Рекомендация: добавить недостающие входы P(08) и пересобрать preview. Продукт по-прежнему не включать.
- Совместная проверка: preview и фактические чтения P(08)/P(15).

Открытые ID: T15-B1, T15-B2, T15-B3, T15-B4, T15-B5, T15-B6, T15-B7, T15-B10. Закрыты T15-B8 и T15-B9. Конфликта контракта 10.3–10.5 с кейсами W15 нет; несовместимы обновлённые ожидания W15, W04, W05 и W08.
