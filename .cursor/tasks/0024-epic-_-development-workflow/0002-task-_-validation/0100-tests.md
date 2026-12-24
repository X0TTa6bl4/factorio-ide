---
type: subtask
status: done
priority: high
created: 2026-12-24
updated: 2026-12-24
module: development-workflow
workflow: STRICT
parent: ./0000-validation.md
---

# TESTS — Создание и валидация постановок

До TESTS требуется [приёмка 0014](../0014-task-_-configuration-audit/0000-configuration-audit.md) и письменный допуск старшего архитектора к 0002 по принятой версии WF-01. Без обоих подтверждений выдача закрыта.

Полнота карты требований и проверка границ записи. Включить W02-01-x, W02-02-x, W02-03-x из карточек ниже в назначенную выборку. До PASS сверить правила и контрпримеры по [методике](../../../docs/v2/stage-10-acceptance.md#обязательный-порядок-после-ревью-0001). Каждый вход матрицы получает собственный суффикс и наблюдаемый исход.

[Контракт](../../../docs/v2/stage-10-contract.md) · [Рубежи и команды](../../../docs/v2/stage-10-acceptance.md) · [WF-02](../../../docs/v2/stage-7-0024.md)

Подготовить .cursor/scripts/tests/test_w02.py до изменения реализации. Вход — контракт и принятые зависимости корня. Проверять чистую функцию допуска draft и создание во временном дереве. Запись события approve подключается в 0004.

- AC-01 → [W02-01](tests/W02-01.md) — Создание шаблонов сохраняет структуру и повторный запуск.
- AC-02 → [W02-02](tests/W02-02.md) — Валидация карты и ссылок останавливает назначение.
- AC-03 → [W02-03](tests/W02-03.md) — Валидация ловит ID, покрытие, цикл и таймаут.

Выполнить P(02) для исходного RED или пары чувствительных контролей по каждому ID. Предел P(02) — 180 с. Для P(06) и P(07) — 600 с, для прочих одиночных P и каждой BASE — 180 с. Остальные лимиты по методике. Не подтверждать RED отсутствующим импортом. В preview включить этот план, tests/, исполняемый набор, используемые фикстуры, помощники, настройки и эталоны. Получить единый TESTS PASS, сохранить и сверить манифест. До этого 0200 закрыт. Итоговый GREEN реализации — P(02).

## Прогон TESTS (попытка 1)

- Набор: `.cursor/scripts/tests/test_w02.py`, помощник `w02_support.py`; фикстуры [media/0000/tests/fixtures/](media/0000/tests/fixtures/).
- Покрытие: [contract-coverage.md](media/0000/tests/contract-coverage.md) (исторически attempt 1 — superseded).
- P(02): [runs/0100/1-p02/](media/0000/tests/runs/0100/1-p02/) — **FAILED**, 4.641 с, код **1**, лимит 180 с. 6 методов; 35 подтестов RED. Sensitivity **PASS** (3 метода).

## Прогон TESTS (попытка 2, T02-1…T02-8)

- Набор: `test_w02.py`, `w02_support.py`, **также** `w01_support.py` и `w13_support.py` (см. [preview-includes.md](media/0000/tests/preview-includes.md), [manifest.json](media/0000/tests/manifest.json)).
- Покрытие: [contract-coverage.md](media/0000/tests/contract-coverage.md) по журналу attempt 2.
- P(02): [runs/0100/2-p02/](media/0000/tests/runs/0100/2-p02/) — **FAILED**, 5.268 с, код **1**, лимит 180 с. 6 методов; **40** подтестов RED (37× `unknown_command` на create/validate; 3× явный отказ `workflow_v2.postings` на admission). Sensitivity **PASS** (в т.ч. пары validate INVALID/ID).

## Прогон TESTS (попытка 3, T02-1/2/3/6/7)

- Набор: `test_w02.py`, `w02_support.py`, `w01_support.py`, `w13_support.py` — [preview-includes.md](media/0000/tests/preview-includes.md); preview SHA **`be3bd8dbab03e3fb142660a4877eaa50671f6d630987f5071b7a344a093e3820`**.
- Покрытие: [contract-coverage.md](media/0000/tests/contract-coverage.md) по журналу attempt 3.
- P(02): [runs/0100/3-p02/](media/0000/tests/runs/0100/3-p02/) — **FAILED**, 4.975 с, код **1**, лимит 180 с. 6 методов; **41** подтест (**40** RED: 37× `unknown_command`; 3× RED IMPLEMENTATION admission без `ModuleNotFoundError`; **1** PASS — `W02-03-x-scenarioKey-actors`). Sensitivity **PASS** (парный mock admission в `test_W02_03_sensitivity`).

## Прогон TESTS (попытка 4, T02-1/6/7)

- Набор: `test_w02.py`, `w02_support.py`, `w01_support.py`, `w13_support.py` — [preview-includes.md](media/0000/tests/preview-includes.md); preview review 3 SHA **`343d678a5660949f9eb6cf8e087030308e06b0379840b439e3be6c5a9a9b8708`**. Digest review 4 — после итоговых байтов, см. `p02-summary.json`.
- Покрытие: [contract-coverage.md](media/0000/tests/contract-coverage.md) по журналу attempt 4.
- P(02): [runs/0100/4-p02/](media/0000/tests/runs/0100/4-p02/) — **FAILED**, в логе 5.245 с (wall 5.325 с), код **1**, лимит 180 с. 6 методов; **41** подтест (**38** RED: 37× `unknown_command`; 1× `W02-03-x-scenarioKey-actors` без продукта; **3** PASS — admission paired mock). Sensitivity **PASS**.

## Прогон TESTS (попытка 5, T02-6)

- Набор: `test_w02.py`, `w02_support.py`, `w01_support.py`, `w13_support.py` — [preview-includes.md](media/0000/tests/preview-includes.md). Preview review 5 считает управляющий после итоговых байтов.
- Покрытие: [contract-coverage.md](media/0000/tests/contract-coverage.md) по журналу attempt 5.
- P(02): [runs/0100/5-p02/](media/0000/tests/runs/0100/5-p02/) — **FAILED**, в логе 4.648 с (wall 4.722 с), код **1**, лимит 180 с. 6 методов; **41** подтест (**38** RED: 37× `unknown_command`; 1× `W02-03-x-scenarioKey-actors` без продукта; **3** PASS — admission paired mock). Sensitivity **PASS**, включая glued-контроль actor. На GREEN тот же ID требует INVALID/deny для opposite при той же роли и OK/allow при другой роли.
