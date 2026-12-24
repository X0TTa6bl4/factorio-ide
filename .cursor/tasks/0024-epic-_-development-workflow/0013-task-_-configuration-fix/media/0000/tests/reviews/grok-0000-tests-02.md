Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0013-task-_-configuration-fix/0000-configuration-fix.md`
Этап: TESTS
Запуск: 1
Попытка: 2/6
Сквозной индекс: 2
Версия preview: `64acf1a4330c5f0b7ea80eeaff0eff2f8717e1395163ef71c90b5d8a506951b0` (30 файлов, SHA256 сверен повторным `preview`; в составе есть `contract-coverage.md`)
Объём: полное ревью AC-01..03 / W13-01..03 и W01-01..03; закрытие B1–B5 из [grok-0000-tests-01.md](./grok-0000-tests-01.md)
Предыдущая сводка: [grok-0000-tests-01.md](./grok-0000-tests-01.md)

Доказательства: [p01-run-attempt2.log](../p01-run-attempt2.log), [p13-run-attempt2.log](../p13-run-attempt2.log), [p01-summary-attempt2.json](../p01-summary-attempt2.json), [p13-summary-attempt2.json](../p13-summary-attempt2.json). P(01) FAILED, код 1, 1.141 с, 11 failures; P(13) FAILED, код 1, 8.129 с, 125 failures. Все `*_sensitivity` PASS. Манифест 0001 не менялся (`15831ad301457e6cf0968aff439e6c2a8de45fcab41f21c974786c7d168b69b4`).

Закрыто с review 01: B4 — W01-02-b требует DENIED/3 и `unavailableModels=["composer-2.5-pro"]`. Частично B1: добавлены `containers-server-rename`, выборка вложенных drop/type/unknown, запрет снимка в отказе, байты файла, sensitivity ложного OK. Частично B2: шесть drop полей, capabilities, NaN/UTF-8/dup-key, sensitivity seq и второй JSON. Частично B3: вызов `workflow_v2.context`, дефекты стенда, каркас W13-03-c. Частично B5: таблица появилась.

W13-03-b на попытке 2 падает на конверте `seq`, не на ImportError: фабрика ещё не достигнута. После GREEN конверта отсутствие модуля станет следующим RED. Сам ImportError, даже обёрнутый в AssertionError, RED фабрики не подтверждает.

## B1. W13-01-c не перебирает каждое обязательное поле; причина отказа не конкретна

- Место: [w13_support.py](../../../../../../../scripts/tests/w13_support.py) `iter_nested_structure_breaks`, `assert_reject_envelope`; [contract-coverage.md](../contract-coverage.md) утверждает «каждый вложенный ключ»
- Критерий: [W13-01](../../../../tests/W13-01.md) b–c; методика — все варианты и однофакторные мутации; B1 review 01
- Факт: на каждом вложенном объекте взят один ключ (`roles.orchestrator`/`executor`, `models.C1`, `limits.primary`, `timeouts.list`, `containers.tests`, `policy.parallelTasks`). Нет drop/типа для `roles.reviewer`, `models.G1`, `limits.reviews`, `timeouts.targeted`, `containers.server`, `policy.push`. `assert_reject_envelope` требует лишь непустой `reason`, не причину данного нарушения и не путь поля в `data`
- Причина: выборка вместо полного перечня постановки; таблица покрытия шире фактических subTest
- Исправление: для каждого обязательного поля независимо drop, неверный тип и неизвестный ключ объекта; на INVALID/DENIED сверять причину и путь без значения. Сохранить уже добавленные policy/limits/timeouts/containers-b и DENIED reviews=9 без снимка
- Сохранить: ложный OK на каждую мутацию `iter_policy_violations` обязан падать в `assert_reject_envelope`
- Проверка: W13-01-b/c вместе; таблица B5 должна совпасть с фактическими subTest P(13)

## B2. W13-02 пропускает JSON при отсутствии `--request` и допускает внутренний симлинк

- Место: [test_w13.py](../../../../../../../scripts/tests/test_w13.py) `W13-02-a-no-request`, `W13-02-b-config-symlink-in`; нет subTest симлинков `--request` и симлинков каталога
- Критерий: [W13-02](../../../../tests/W13-02.md) a–b; контракт — один JSON даже при ошибке аргументов; запрет симлинков до разыменования; B2 review 01
- Факт: в [p13-run-attempt2.log](../p13-run-attempt2.log) нет FAIL `W13-02-a-no-request`. Тест принимает пустой stdout при `returncode != 0`; текущий argparse так и отвечает. `W13-02-b-config-symlink-in` при OK вызывает `assert_config_ok_envelope`; журнал показывает `status=OK` на `.cursor/wf-link.json`. Для `--request` проверены только абсолютный путь и `..`. Симлинк каталога внутрь и наружу не создаётся. Контрольный `LEAK_SECRET_0013` не является целью `configPath`
- Причина: отсутствие `--request` ослаблено до ненулевого кода; внутренний симлинк файла признан допустимым успехом
- Исправление: пропуск `--request` — INVALID/2 и один JSON в stdout; любой симлинк `configPath` и `--request`, файл и каталог, внутрь и наружу — INVALID/2 до чтения цели; цель утечки должна быть тем файлом, на который указывает путь. Сохранить уже добавленные drop шести полей, capabilities, NaN, UTF-8, dup-key, ERROR/5 и деревья W13-02-c
- Проверка: W13-02-a/b/c; внутренний файловый симлинк с валидным содержимым обязан быть отказом, не OK

## B3. Фабрика и sensitivity W13-03 опираются на отсутствие модуля; нет мутации исходных вложенных значений

- Место: `w13_support.py` `product_create_context`, `factory_from_ok_response`; `test_w13.py` `test_W13_03_sensitivity`, `W13-03-b-factory-isolation`
- Критерий: [W13-03](../../../../tests/W13-03.md) b; методика — ImportError не RED; парный контроль фактического и искажённого ответа до реализации; B3 review 01
- Факт: `product_create_context` ловит ImportError и поднимает AssertionError «не реализован». `test_W13_03_sensitivity` ждёт AssertionError на digest `0…0` и проходит, потому что модуля нет, а не потому что фабрика отвергла digest. После появления конверта W13-03-b упрётся в тот же ImportError. Сценарий не меняет исходные вложенные поля снимка после создания контекстов A/B
- Причина: отсутствие входа выдано за отказ digest; изоляция после мутации исходного объекта не наблюдается
- Исправление: до реализации фабрики — отдельная проверка наличия входа и парный контроль копии/digest на независимых данных, без засчитывания ImportError как отказа digest. После появления `create_context_from_snapshot` тот же утверждённый тест должен вызывать реальный вход: независимая копия, мутация исходных вложенных значений и глобального файла не меняет A/B, неверный digest отвергается. Сохранить проверки удаления копии, замены A на B, смены policy и порчи digest на стенде
- Проверка: W13-03-b и `test_W13_03_sensitivity` на одной версии; контроль digest не должен проходить только из-за отсутствия модуля

## B5. Таблица покрытия не совпадает с тестами

- Место: [contract-coverage.md](../contract-coverage.md)
- Критерий: методика 10.5; B5 review 01 — строки таблицы совпадают с фактическими subTest
- Факт: таблица пишет «preview review 1», заявляет каждый вложенный ключ W13-01-c и полный перечень W13-02-b. Фактически нет FAIL `W13-02-a-no-request`, нет симлинков `--request` и каталога, вложенные ключи выборочны
- Причина: сводка составлена по постановке, не по исполненному набору
- Исправление: после B1–B3 перечислить фактические ID/subTest, исходы и границы; убрать несуществующие варианты
- Проверка: каждая строка находится в P(01) или P(13) попытки после правки

## B6. W01-02-c и W01-03-b допускают снимок в DENIED, W13 тот же отказ запрещает

- Место: [test_w01.py](../../../../../../../scripts/tests/test_w01.py) `assert_w01_02_c_outcome`; `w13_support.py` `assert_reject_envelope`
- Критерий: контракт 0013 — отказ не раскрывает содержимое исходного файла; [W13-01-c](../../../../tests/W13-01.md); 0100 — для W01-02-c и W01-03-b не требовать вернуть limits агенту
- Факт: при одном входе (executor, `workflow-agent-reviews-9.json`) W13 требует отсутствие `data.snapshot`. W01 принимает DENIED со снимком `reviews=8`. Журнал P(01) W01-02-c уже содержит этот снимок. После появления `seq` W01 станет GREEN при утечке, W13 останется RED
- Причина: переутверждение W01 сохранило допуск снимка из 0001; 0013 запрещает раскрытие файла
- Исправление: W01-02-c и W01-03-b — DENIED/3, `reviews=8` на диске, без `snapshot` в ответе. Sensitivity W01-02 не должна принимать DENIED со снимком как успех. Сохранить B4: W01-02-b только DENIED/3
- Проверка: W01-02-c, W01-03-b и W13-01-c-agent-reviews-9 на одном отказе без утечки
