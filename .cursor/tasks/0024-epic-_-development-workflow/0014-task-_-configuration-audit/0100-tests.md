---
type: subtask
status: done
priority: high
created: 2026-12-24
updated: 2026-12-24
module: development-workflow
workflow: STRICT
parent: ./0000-configuration-audit.md
---

# 0100. Общий TESTS

[Корень](./0000-configuration-audit.md) · [Методика P(NN)](../../../docs/v2/stage-10-acceptance.md)

- AC-01 — [W14-01](tests/W14-01.md), интеграция CLI.
- AC-02 — [W14-02](tests/W14-02.md), контракт и чувствительность.
- AC-03 — [W14-03](tests/W14-03.md), контроль доказательств и ручная сверка.

До правок сверить 30 входов [манифеста 0013](../0013-task-_-configuration-fix/media/0000/tests/manifest.json). Сохранить W01 и все W13, включая 166 основных вариантов и 38 контролей политики. Усилить test_w13.py и w13_support.py, новые проверки разместить в .cursor/scripts/tests/test_w14.py и при необходимости w14_support.py. Для W14-02 допустимо ссылаться на усиленные варианты W13 без повторного запуска того же сценария. Только тестовая обвязка и фикстуры. Продукт на TESTS не менять.

## Итоговый GREEN

Из корня последовательно выполнить для NN = 01, 13, 14 по одной команде с заменой NN на две цифры.

`python3 -B -m unittest discover -s .cursor/scripts/tests -p 'test_wNN.py' -v`

На каждую команду внешний watchdog 180 с с завершением группы процессов по методике. До реализации показать RED W14-01 и чувствительные контроли остальных ID. На выходе 0200 обязательны все три выборки без пропусков, полный поимённый состав и ручной W14-03. Полный прогон проекта не нужен.

Для TESTS подготовить таблицу пункт → AC → вариант → вход → точное наблюдение → команда. Зафиксировать пути и SHA-256 всех входов из списка 0013 в текущей версии плюс спецификации W14, новые тесты, помощники, фикстуры и таблицу. Сводки, статусы и логи исключить из состава новых входов. Передать на общее ревью. До PASS остановиться. При прямом назначении сверять этот перечень отдельно от штатного манифеста очереди.

## Результат TESTS (исполнитель, direct, attempt 1)

Продукт не менялся. Сверка 30 входов манифеста 0013 review 6: SHA `76a6ba126681c5f1bb8f16ec33069640eefbd96a8880fb00d41b0605e53a1792`, все 30 совпали до правок — [0013-inputs-check.md](media/0000/tests/0013-inputs-check.md). W01 сохранён. W13 сохранены 166 основных и 38 контролей политики; `test_w13.py` и `w13_support.py` усилены точными reason/field/next. Добавлены `test_w14.py`, `w14_support.py`, [expected-reasons.json](media/0000/tests/fixtures/expected-reasons.json).

- P(01): [runs/0100/1-p01/](media/0000/tests/runs/0100/1-p01/) — GREEN, 6/6, 1.13 с, код 0, лимит 180 с. [p01-green.json](media/0000/tests/runs/0100/1-p01/p01-green.json).
- P(13): [runs/0100/1-p13/](media/0000/tests/runs/0100/1-p13/) — FAILED, 9.323 с, код 1. 166 основных, 114 контролей. Sensitivity PASS. RED: `W13-01-c-schema-true`, `W13-01-c-schema-float` (нет `data.field=schema`), `W13-02-a-nan` (`request_seq` вместо `request_parse`).
- P(14): [runs/0100/1-p14/](media/0000/tests/runs/0100/1-p14/) — FAILED, 1.89 с, код 1. Sensitivity PASS. RED W14-01: stdin FF/D0 принимаются как OK; пробельный `requestId` проходит; повреждённый config даёт ERROR/5 с утечкой decode. Дополнительный RED W14-02: NaN → `request_seq`; schema без пути поля.
- Покрытие: [contract-coverage.md](media/0000/tests/contract-coverage.md).
- W14-03-b: [w14-03-b-0013-discrepancy.md](media/0000/tests/w14-03-b-0013-discrepancy.md). Шаг 0300 попытки 1 ссылается на GREEN с `attempt: 2`; исходный GREEN попытки 1 отсутствует.
- W14-03-c: у каждого запуска свой каталог `1-<runId>`; GREEN записан только для P(01).

Шаг остаётся `in-progress` до ревью.

## Результат TESTS (исполнитель, direct, attempt 2, T14-1)

Продукт не менялся (`workflow.py` SHA `196f91ef5a861fae7c3fb7c0375461593f7f31a343c13536a29a1c7002d01596`). Для каждого W13-01-c с `field` в `expected-reasons.json` включён `require_field=True`, путь берётся из таблицы. `W14-02-d-ref-w13-negatives` сверяет reason, next и путь поля.

- P(01): [runs/0100/2-p01/](media/0000/tests/runs/0100/2-p01/) — GREEN, 6/6, 1.157 с, код 0.
- P(13): [runs/0100/2-p13/](media/0000/tests/runs/0100/2-p13/) — FAILED, 9.997 с, код 1. 166 основных, 114 контролей. Sensitivity PASS. RED верхних W13-01-c без заявленного `data.field`: `schema-true|float`, `drop-schema|roles|models|limits|timeouts|containers|policy`, `unknown-top`; плюс `W13-02-a-nan`. Вложенные W13-01-c GREEN.
- P(14): [runs/0100/2-p14/](media/0000/tests/runs/0100/2-p14/) — FAILED, 2.158 с, код 1. Sensitivity PASS. RED W14-01 и W14-02 NaN/schema сохранены. `W14-02-d-ref-w13-negatives` PASS.
- Покрытие attempt 2: [contract-coverage.md](media/0000/tests/contract-coverage.md).
- Хеши: `test_w13.py` `b88005919e9422515a8c1609733aff0e3502f40ded62138316a9c3b4296248ed`; `test_w14.py` `e04341df1c345458a6b11cd6f7f49e56cbe73a4bb3dc7f3ffabac0aab1189425`.

Шаг остаётся `in-progress` до ревью.
