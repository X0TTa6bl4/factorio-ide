Verdict: CHANGES_REQUIRED
Executor: composer-2.5

Задание: `.cursor/tasks/0024-epic-_-development-workflow/0014-task-_-configuration-audit/0000-configuration-audit.md`
Этап: TESTS
Запуск: 1
Попытка: 1/6
Сквозной индекс: 1
Версия входов: [inputs-sha256.json](../direct/inputs-sha256.json), 39 файлов, SHA-256 сверены с диском; штатного preview нет, прямое назначение [assignment.json](../direct/assignment.json)
Объём: полное ревью AC-01..03 / W14-01..03, покрытие, P(01)/P(13)/P(14), сверка 0013, W14-03-b
Предыдущая сводка: нет
Исполнитель очереди `composer-2.5`; фактический direct — grok `0d29411b-1332-4791-aab3-4d4dfaee0d42`

Доказательства: [1-p01](../runs/0100/1-p01/) GREEN 6/6; [1-p13](../runs/0100/1-p13/) FAILED, RED `W13-01-c-schema-true|float` (нет `data.field=schema`) и `W13-02-a-nan` (`request_seq`); [1-p14](../runs/0100/1-p14/) FAILED, RED W14-01 stdin FF/D0 и пробельный `requestId` дают OK/0, повреждённый config — ERROR/5 с утечкой decode; W14-02 NaN/`schema` без пути. Sensitivity PASS. W01 SHA совпал с манифестом 0013 `76a6ba12…`. Продукт `workflow.py` SHA `196f91ef…` совпал со сводками прогонов. [W14-03-b](../w14-03-b-0013-discrepancy.md): шаг 0300 попытки 1 ссылается на GREEN с `attempt: 2`; исходного GREEN 0300 попытки 1 нет. Ожидания W14-01/NaN/`request_parse` согласованы между W13 и W14.

## T14-1. W13-01-c не требует `data.field` для ошибок схемы верхнего уровня

- Место: [test_w13.py](../../../../../../../scripts/tests/test_w13.py) `require_field=bool(item.field_path) or item.variant_id.startswith("schema")`; [w13_support.py](../../../../../../../scripts/tests/w13_support.py) `iter_top_structure_breaks` не задаёт `field_path`; [W14-02-d-ref-w13-negatives](../../../../../../../scripts/tests/test_w14.py) только считает ключи таблицы
- Критерий: [W14-02-d](../../../../tests/W14-02.md) — для каждого отрицательного W13-01-c зафиксировать путь нарушенного поля; контракт WF-01 — «Для нарушения поля в data указывать путь и код причины без значения»; A5 — отказ отличим по полю
- Факт: в [expected-reasons.json](../fixtures/expected-reasons.json) путь задан для всех верхних W13-01-c. P(13) attempt 1: `schema-true`/`schema-float` упали на отсутствии `data.field`; `drop-schema`, `drop-roles`, `drop-models`, `drop-limits`, `drop-timeouts`, `drop-containers`, `drop-policy`, `unknown-top`, `role-as-modelId`, `empty-modelId`, `missing-model-key` прошли без сверки пути. [W14-02-d-drop-schema](../runs/0100/1-p14/p14.log) отдельно показал `field=None`. Вложенные W13-01-c путь требуют и на текущем продукте GREEN
- Причина: усиление W13 включает `require_field` только при непустом `item.field_path` или префиксе `schema`; `drop-schema` не начинается с `schema`. Ссылка W14-02-d на таблицу не исполняет CLI и не проверяет, что W13 сверяет путь
- Рекомендация: для каждого W13-01-c, у которого в таблице есть `field`, передавать `require_field=True` и брать путь из таблицы, не из ответа CLI. Не ослаблять уже красные W14-01, `W13-02-a-nan`, `W14-02-b-nan`, `schema-true|float`, `W14-02-d-drop-schema|schema-2`. Сохранить 166 основных W13, 38 политик с reason/field-swap, W01 без правок, точные reason/next
- Совместная проверка: P(13) и P(14) на той же реализации; верхние W13-01-c должны падать, пока нет заявленного `data.field`; вложенные W13-01-c и W13-01-b остаются согласованы с таблицей; W14-02-d-ref не заменяет эту сверку
