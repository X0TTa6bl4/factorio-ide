Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0004-task-_-transitions/0000-transitions.md`
Этап: TESTS
Запуск: 1
Попытка: 1/6
Сквозной индекс: 1
Версия: 19 путей из [preview-includes.md](../preview-includes.md), `test_manifest.py preview --review 1` с явными `--include`: `08c139c96b4098e6ad64e210a2f98b4df95b5b9c43402cdac64f8b8ba0258d2b`. Все файлы на месте.
Объём: AC W04-01..03 / обязательные x; [contract-coverage.md](../contract-coverage.md); [1-p04](../runs/0100/1-p04/); `test_w04.py`, `w04_support.py`; осмысленность RED (gate, `close`, `new-launch`)
Предыдущая сводка: нет

Доказательства: [p04.log](../runs/0100/1-p04/p04.log), [p04-summary.json](../runs/0100/1-p04/p04-summary.json). P(04) FAILED, код 1, 2.51 с / 180 с. 6 методов, 19 подтестов, 16 RED. Три `*_sensitivity` PASS. RED содержательный: `ambiguous` вместо gate; STANDARD `OK`/`reserved` вместо снимка/ревью; `close`/`new-launch` — `unknown_command` через `guard_transition_cli`. Покрытие в таблице согласовано с журналом. Прежде закрытие: два дефекта в обязательных x/d.

## T04-1. W04-01-x-step-pass не подготавливает стабильную версию на корне задачи

- Место: [test_w04.py](../../../../../../../scripts/tests/test_w04.py) `W04-01-x-step-pass`; `assert_w04_content_revision_stable` в [w04_support.py](../../../../../../../scripts/tests/w04_support.py)
- Критерий: [W04-01-x](../../../../tests/W04-01.md) — факты 0003 о закрытии TESTS при неизменной содержательной версии; затем IMPLEMENTATION без повторного ревью; политика как [W03-01-x-confirmed-status](../../../../0003-task-_-journal/tests/W03-01.md) (сырой текст меняется, digest пути задачи — нет)
- Факт: на `STAND_TASK_ROOT` выполняется no-op `replace("in-progress", "in-progress")`; содержательное изменение идёт в `STAND_STEP_TESTS` (`planned` → `done`), что относится к сценарию проверки, а не к «стабильной версии». После появления gate тест упадёт на `assert_w04_content_revision_stable` («сырой текст задачи не изменился»), не дойдя до цели x
- Рекомендация: учётное закрытие шага 0100 моделировать на корне (галочка карты / подтверждённая проекция по образцу 0003), без правки тела `0100-tests.md`; оставить изменение текста шага для `W04-01-x-verification-changed`
- Совместная проверка: пара `W04-01-x-step-pass` + `W04-01-x-verification-changed`; digest через `require_product_content_digest` на `STAND_TASK_ROOT`

## T04-2. W04-01-d-revision-mismatch не передаёт revision в step-start

- Место: [test_w04.py](../../../../../../../scripts/tests/test_w04.py) ветка `else` в `W04-01-d`; [transition-forbidden-edges.json](../fixtures/transition-forbidden-edges.json) `W04-01-d-revision-mismatch`
- Критерий: [W04-01-d](../../../../tests/W04-01.md) — запрет рёбер с подменой revision без изменения seq; ожидается `DENIED`
- Факт: для `step-start` в payload только `step` и `path`; поле `revision: stale-revision-v0` из фикстуры игнорируется. Текущий RED — `INVALID`/`step_path`, а не отказ по revision; на GREEN кейс не проверит подмену revision
- Рекомендация: передавать `entry["revision"]` в payload `step-start` (как для `approve`); при необходимости сверить код отказа с контрактом 0004–0005
- Совместная проверка: три варианта `W04-01-d-*` с неизменным `count_journal_events`; paired gate в `test_W04_01_sensitivity`