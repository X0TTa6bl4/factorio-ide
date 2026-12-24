---
type: subtask
status: done
priority: high
created: 2026-12-24
updated: 2026-12-24
module: development-workflow
workflow: STRICT
parent: ./0000-configuration-fix.md
---

# 0100. TESTS

[Решение WF-01](../../../docs/v2/stage-10-contract.md#уточнение-wf-01-после-0001-обязательно-с-0013) · [Команды и доказательства](../../../docs/v2/stage-10-acceptance.md) · [Исходная задача](../0001-task-_-configuration/0000-configuration.md)

AC-01 — [W13-01. Политика и точные типы](tests/W13-01.md)

AC-02 — [W13-02. Конверт CLI и граница Git](tests/W13-02.md)

AC-03 — [W13-03. Неизменность снимков и доказательства](tests/W13-03.md)

Исходные проверки — [W01-01](../0001-task-_-configuration/tests/W01-01.md), [W01-02](../0001-task-_-configuration/tests/W01-02.md), [W01-03](../0001-task-_-configuration/tests/W01-03.md). При расхождении способа создания launch и места хранения действует уточнение 0013. Для W01-02-c и W01-03-b требовать именно DENIED/3 и неизменность исходных limits на диске, без требования вернуть их агенту в ответе.

Подготовить .cursor/scripts/tests/test_w13.py и переутвердить test_w01.py с w01_support.py. Сохранить все варианты W01-01–03 и чувствительность. Запрос относительный, чтение config отдельно от фабрики. W01-03 проверяет независимые контексты и обе копии стенда. Отсутствие файла не компенсировать ответом CLI. Проверить согласование exit и статуса. Не менять реализацию.

P(01) и P(13) на исходной реализации. Для каждого ID показать предметный RED или пару чувствительных контролей. В preview включить входы W01 и W13, обе программы тестов, помощники, фикстуры и эталоны. Один TESTS PASS, save и check. Прежний манифест 0001 не обновлять.

Каждая команда отдельно под внешним watchdog 180 с. Обозначения P по методике, NN=01 или 13. До прогона NOT_RUN.

## Результат TESTS (исполнитель)

- P(01) попытка 1: [p01-run.log](media/0000/tests/p01-run.log), [p01-summary.json](media/0000/tests/p01-summary.json) — FAILED, ~1.07 с, код 1, лимит 180 с. Чувствительные контроли W01 PASS; RED по конверту 0013 и launch/snapshotPath.
- P(13) попытка 1: [p13-run.log](media/0000/tests/p13-run.log), [p13-summary.json](media/0000/tests/p13-summary.json) — FAILED, ~5.12 с, код 1. Чувствительные контроли W13 PASS; RED по политике, конверту, immutability и ERROR/5 вне Git.
- Попытка 2 (B1–B5): [contract-coverage.md](media/0000/tests/contract-coverage.md); [p01-run-attempt2.log](media/0000/tests/p01-run-attempt2.log), [p13-run-attempt2.log](media/0000/tests/p13-run-attempt2.log), сводки `p01-summary-attempt2.json`, `p13-summary-attempt2.json`.
- Попытка 3 (B1,B2,B3,B5,B6, grok-0000-tests-02): [contract-coverage.md](media/0000/tests/contract-coverage.md) (162 ID P(13)); [p01-run-attempt3.log](media/0000/tests/p01-run-attempt3.log), [p13-run-attempt3.log](media/0000/tests/p13-run-attempt3.log), [p01-summary-attempt3.json](media/0000/tests/p01-summary-attempt3.json), [p13-summary-attempt3.json](media/0000/tests/p13-summary-attempt3.json). P(01) FAILED, 1.52 с, код 1, 11 failures, все `*_sensitivity` PASS. P(13) FAILED, 10.78 с, код 1, 159 failures, все `*_sensitivity` PASS (в т.ч. W13-03 digest/NotImplementedError). RED: нет `seq`/`action`, `launch`/`snapshotPath` при config, политика/containers, no-request без JSON, symlink/leak, DENIED со snapshot в data (W13). Заглушка [context.py](../../../../scripts/workflow_v2/context.py) без реализации фабрики.
- Попытка 4 (B1,B2,B3,B5, grok-0000-tests-03): [contract-coverage.md](media/0000/tests/contract-coverage.md) сверен с журналом attempt 4; [p01-run-attempt4.log](media/0000/tests/p01-run-attempt4.log), [p13-run-attempt4.log](media/0000/tests/p13-run-attempt4.log), [p01-summary-attempt4.json](media/0000/tests/p01-summary-attempt4.json), [p13-summary-attempt4.json](media/0000/tests/p13-summary-attempt4.json). P(01) FAILED, 1.14 с, код 1, 11 failures, все `*_sensitivity` PASS. P(13) FAILED, 9.64 с, код 1, 165 failures, все `*_sensitivity` PASS. B1: `policy-type-localCommit`/`architectureRequired`/`push` дают иной тип (`"true"`), CLI отвечает INVALID. B2: исполнены 8 комбинаций симлинков и `W13-02-b-good-relative`. B3: stub `workflow_v2/context.py` удалён; `W13-03-b-factory-entry` RED `ModuleNotFoundError`; `W13-03-b-factory-isolation` всегда вызывает фабрику после config и RED на конверте `seq`. Sensitivity W13-03 без ожидания `NotImplementedError`.
