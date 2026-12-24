Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0013-task-_-configuration-fix/0000-configuration-fix.md`
Этап: TESTS
Запуск: 1
Попытка: 3/6
Сквозной индекс: 3
Версия preview: `73e3de909f0d4ea10e972c7ec2639814348c51b313b8c2b2c631489cad5bcaa8` (31 файл, SHA256 сверен повторным `preview`; в составе есть `workflow_v2/context.py`)
Объём: полное ревью AC-01..03 / W13-01..03 и W01-01..03; закрытие B1, B2, B3, B5, B6 из [grok-0000-tests-02.md](./grok-0000-tests-02.md)
Предыдущая сводка: [grok-0000-tests-02.md](./grok-0000-tests-02.md)

Доказательства: [p01-run-attempt3.log](../p01-run-attempt3.log), [p13-run-attempt3.log](../p13-run-attempt3.log), [p01-summary-attempt3.json](../p01-summary-attempt3.json), [p13-summary-attempt3.json](../p13-summary-attempt3.json). P(01) FAILED, код 1, 1.150 с, 11 failures. P(13) FAILED, код 1, 10.430 с, 159 failures. Все `*_sensitivity` PASS. Манифест 0001 не менялся (`15831ad301457e6cf0968aff439e6c2a8de45fcab41f21c974786c7d168b69b4`).

Закрыто: B6 — W01-02-c и W01-03-b требуют DENIED без `data.snapshot`; sensitivity W01-02 отвергает DENIED со снимком. Частично B1: перебраны drop/type/unknown по всем ключам секций. Частично B2: `W13-02-a-no-request` теперь требует один JSON и падает на пустом stdout; внутренний файловый и каталожный симлинк `configPath` ждут INVALID. Частично B5: таблица попытки 3 сверена с журналом, кроме пунктов ниже.

Заглушка [context.py](../../../../../../../scripts/workflow_v2/context.py) с `NotImplementedError` на TESTS недопустима: [0100](../../../../0100-tests.md) запрещает менять реализацию; фабрика относится к 0300. Фиксация stub в preview ломает будущий `check` после правки фабрики. `NotImplementedError` не подтверждает RED изоляции контекста.

## B1. Мутации типа `policy.localCommit` и `policy.architectureRequired` оставляют валидный файл

- Место: [w13_support.py](../../../../../../../scripts/tests/w13_support.py) `iter_nested_structure_breaks` (`cfg_type[section][key] = True`); [test_w13.py](../../../../../../../scripts/tests/test_w13.py) `W13-01-c-policy-type-localCommit`, `W13-01-c-policy-type-architectureRequired`
- Критерий: [W13-01-c](../../../../tests/W13-01.md) — неверный тип; база уже содержит `true`; B1 review 02
- Факт: подстановка `True` не меняет поле. Журнал attempt 3 показывает `status=OK` и снимок с `localCommit: True` / `architectureRequired: True`. После конверта 0013 корректный CLI вернёт OK, а тест потребует INVALID — GREEN реализации станет невозможен. `assert_reject_envelope` проверяет путь поля только если `data.field`/`data.path` уже есть
- Причина: один литерал `True` использован как «неверный тип» для булевых полей, которые в базе уже `true`
- Исправление: для булевых ключей давать заведомо иной тип или `false` только там, где это отдельная мутация политики; не требовать INVALID на неизменённой базе. Путь поля в отказе требовать явно. Сохранить полный перебор drop/unknown и DENIED reviews=9 без снимка
- Проверка: W13-01-c вместе с W13-01-a-base; валидная база не должна попадать в reject

## B2. Нет симлинков наружу для каталога `configPath` и для `--request`

- Место: `test_w13.py` `test_W13_02`; [contract-coverage.md](../contract-coverage.md)
- Критерий: [W13-02-b](../../../../tests/W13-02.md) — для `--request` и `configPath` ссылка на файл и на каталог внутрь и наружу; B2 review 02
- Факт: есть `config-symlink-out` (файл), `config-symlink-in`, `config-symlink-dir-in`, `request-symlink-in`, `request-symlink-dir`. Нет каталожного симлинка `configPath` наружу, нет файлового и каталожного симлинка `--request` наружу. `W13-02-b-good-relative` есть в таблице и в `planned_w13_subtest_ids()`, в `test_W13_02` не исполняется
- Причина: набор симлинков закрыт не по всем восьми комбинациям постановки
- Исправление: добавить недостающие наружные ссылки с INVALID/2 до чтения цели и без утечки; либо исполнить `good-relative`, либо убрать его из таблицы. Сохранить отказ внутреннего симлинка и JSON при пропуске `--request`
- Проверка: W13-02-b целиком; таблица совпадает с журналом P(13)

## B3. W13-03-b обходит фабрику и на attempt 3 уже GREEN

- Место: `test_w13.py` `W13-03-b-factory-isolation`, `test_W13_03_sensitivity`; `w13_support.py` `factory_implementation_ready`, `product_create_context`; stub `context.py`
- Критерий: [W13-03-b](../../../../tests/W13-03.md); методика — GREEN без правки утверждённого теста, реальный вход фабрики; B3 review 02; 0100 — не менять реализацию
- Факт: в [p13-run-attempt3.log](../p13-run-attempt3.log) нет FAIL `W13-03-b-factory-isolation`. При `NotImplementedError` тест не вызывает `factory_from_ok_response`, кладёт на стенд deepcopy фикстур и мутирует уже полученный ответ CLI. Неверный digest падает в `assert_digest_matches_snapshot` до вызова фабрики. Sensitivity требует `NotImplementedError` на верном digest — после реализации фабрики этот контроль сломается без правки утверждённого теста
- Причина: готовность фабрики определяется stub; наблюдение стенда не зависит от `create_context_from_snapshot`
- Исправление: убрать продуктовую заглушку из объёма TESTS либо не включать её в манифест как вход, который реализация обязана менять. W13-03-b всегда вызывает продуктовую фабрику после успешного config; отсутствие реализации — отдельный RED наличия входа, не GREEN обхода. Sensitivity: парный контроль digest/копии без ожидания `NotImplementedError`. Сохранить дефекты стенда: удаление, A→B, policy, digest
- Проверка: W13-03-b и `test_W13_03_sensitivity` на текущей реализации RED по фабрике или конверту config, не GREEN; после 0300 тот же тест вызывает реальную фабрику

## B5. Таблица покрытия расходится с прогоном

- Место: [contract-coverage.md](../contract-coverage.md)
- Критерий: методика 10.5; B5 review 02
- Факт: таблица содержит `W13-02-b-good-relative`, которого нет среди FAIL и среди исполненных subTest журнала. `W13-03-b-factory-isolation` указан как проверка `workflow_v2.context`, фактически на attempt 3 проходит без вызова фабрики
- Причина: перечень взят из `planned_w13_subtest_ids()`, а не из исполненных subTest
- Исправление: после B1–B3 сверить таблицу с журналом; убрать неисполненные ID; для W13-03-b указать фактическую границу наблюдения
- Проверка: каждая строка есть в P(01) или P(13) следующей попытки
