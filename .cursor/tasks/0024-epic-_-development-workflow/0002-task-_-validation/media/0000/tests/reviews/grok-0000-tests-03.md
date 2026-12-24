Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0002-task-_-validation/0000-validation.md`
Этап: TESTS
Запуск: 1
Попытка: 3/6
Сквозной индекс: 3
Версия preview: управляющий digest review 3 в поручении не передан. Независимая сборка тех же 11 входов даёт `343d678a5660949f9eb6cf8e087030308e06b0379840b439e3be6c5a9a9b8708`. SHA attempt 2 `be3bd8dbab03e3fb142660a4877eaa50671f6d630987f5071b7a344a093e3820` к текущим байтам не подходит: изменились `test_w02.py`, `w02_support.py`, `0100-tests.md`, `contract-coverage.md`
Объём: повтор открытых T02-1, T02-2, T02-3, T02-6, T02-7; журнал [3-p02](../runs/0100/3-p02/)
Предыдущая сводка: [grok-0000-tests-02.md](./grok-0000-tests-02.md)

Закрыто: T02-2 — symlink/traversal и отказы W02-03 снимают `watch_task_tree_bytes`. T02-3 — `fix-up` ждёт `type: fix-up`, `test-case`/`test-matrix` свои типы, путь сверяется со slug. Ранее закрытые T02-4, T02-5, T02-8 без регрессии состава helpers. P(02) attempt 3: FAILED, код 1, в логе 4.667 с (в summary 4.975 с), 41 подтест, 40 FAIL, PASS только `W02-03-x-scenarioKey-actors`, 3 sensitivity PASS. CLI RED — `unknown_command`.

## T02-1. Контрпример R1 совпадает с базой по тройке id/scenarioKey/kind

- Место: [w02_support.py](../../../../../../../scripts/tests/w02_support.py) `plan_requirements_block`; базы validate/admission; `W02-03-x-drop-negative`
- Критерий: контракт 0002 — сверка по тройке `id`, `scenarioKey`, `kind`; противоречащие исходы одного сценария блокируют; у правила база и контрпример с разным наблюдением; T02-1 review 2
- Факт: у R1 база `kind=negative`, `scenarioKey=policy-push`, `expected=False`; контрпример `push-true` тоже `kind=negative` с `expected=True`. Наблюдения разные, но нормализованный сценарий один. `drop-negative` снимает оба probe R1
- Причина: контрпример добавлен сменой `expected` без смены `kind`, как у R2 (`positive`/`negative`)
- Рекомендация: оформить контрпример R1 отдельным kind или иным ключом сценария, сохранив `expected=True` для `push`. Не возвращать одинаковый `expected`. Базы OK и мутации T02-5 сохранить
- Совместная проверка: W02-02-base, W02-03-base, admission allow, W02-03-x-drop-negative и opposite

## T02-6. Сценарии actor проверяются только тестовым кортежем

- Место: `assert_scenario_key_actor_independent`; `W02-03-x-scenarioKey-actors`; `test_W02_03_sensitivity`
- Критерий: [W02-03-x](../../../../tests/W02-03.md) — разные actor образуют разные сценарии; контракт — сценарий включает роль, сверка продукта с эталоном; T02-6 review 2
- Факт: helper кладёт actor в кортеж и сравнивает три локальные личности. Validate, admission и эталон не вызываются. Журнал: этот подтест **PASS** при отсутствии продукта. Реализация, игнорирующая actor, этот ID не уронит
- Причина: правило карточки закрыто самопроверкой фикстуры, а не наблюдаемым отказом/допуском
- Рекомендация: оставить DENIED для orchestrator/executor. Сценарии actor проверять через validate или `evaluate_draft_admission` на эталоне: тот же `scenarioKey` при другом actor не склеивается. Убрать PASS без продуктового наблюдения либо оставить его только как sensitivity helper
- Совместная проверка: DENIED ролей, W02-03-base, W02-03-x требования и новый actor-сценарий на том же плане

## T02-7. RED допуска всё ещё из отсутствия входа; preview в таблице устарел

- Место: `assert_admission_product_red`, `admission_product_available`; `W02-01-b-admission`, `W02-02-x-admission-deny/allow`; [contract-coverage.md](../contract-coverage.md); [0100-tests.md](../../../../0100-tests.md); [p02-summary.json](../runs/0100/3-p02/p02-summary.json)
- Критерий: [0100](../../../../0100-tests.md) и методика — не подтверждать RED отсутствующим импортом; для недоступного входа парный контроль; таблица по журналу и актуальному preview; T02-7 review 2
- Факт: `ModuleNotFoundError` скрыт, но три admission-ID падают только потому что `workflow_v2.postings` нет. Парный mock проходит до этого отказа и не является исходом варианта. Таблица, 0100 и summary цитируют preview `be3bd8db…`, тогда как текущие 11 файлов дают другой digest; длительность в логе 4.667 с, в summary 4.975 с
- Причина: отсутствие модуля переименовано в «RED IMPLEMENTATION»; покрытие не пересчитало preview после правки входов
- Рекомендация: пока входа нет, исход admission-ID на TESTS — парный mock allow/deny, без FAIL из-за отсутствия модуля. Отдельную проверку наличия входа не выдавать за RED поведения. После IMPLEMENTATION те же утверждения должны читать поля продукта без правки теста. Таблицу и журнал согласовать с фактическим preview review 3
- Совместная проверка: P(02); sensitivity PASS; каждый суффикс таблицы есть в логе; SHA покрытия совпадает с preview управляющего
