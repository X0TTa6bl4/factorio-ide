---
type: subtask
status: done
priority: high
created: 2026-12-24
updated: 2026-12-24

## Результат попытки 1

- P(02): [runs/0300/1-p02/](media/0000/implementation/runs/0300/1-p02/) — **GREEN**, 6.246 с, код **0**. Итог: [p02-green.json](media/0000/implementation/p02-green.json)
- Регрессия P(01): [p01-green.json](media/0000/implementation/p01-green.json), [logs/p01-run.log](media/0000/implementation/logs/p01-run.log)

## Результат попытки 2 (I02-1…I02-4)

- P(02): [runs/0300/2-p02/](media/0000/implementation/runs/0300/2-p02/) — **GREEN**, 5.751 с (из лога), код **0**. Итог: [p02-green.json](media/0000/implementation/p02-green.json) attempt 2.
- Регрессия P(01): [p01-green.json](media/0000/implementation/p01-green.json) attempt 2, [logs/p01-run-attempt2.log](media/0000/implementation/logs/p01-run-attempt2.log)
module: development-workflow
workflow: STRICT
parent: ./0000-validation.md
predecessor: ./0200-core.md
---

# IMPLEMENTATION — Валидация ловит ID, покрытие, цикл и таймаут

[Контракт](../../../docs/v2/stage-10-contract.md) · [Рубежи и команды](../../../docs/v2/stage-10-acceptance.md) · [WF-02](../../../docs/v2/stage-7-0024.md)

Вход — [предыдущий шаг](./0200-core.md) и проверенный манифест TESTS. Проверить граф зависимостей и полное покрытие требований вариантами, выборками и дедлайнами. Проверять чистую функцию допуска draft и создание во временном дереве. Запись события approve подключается в 0004.

Обязательны AC-03 → [W02-03](tests/W02-03.md) и регрессия AC-01, AC-02. Все варианты включены. Проверка — P(02). Предел P(02) — 180 с. Для P(06) и P(07) — 600 с, для прочих одиночных P и каждой BASE — 180 с. Остальные лимиты по методике.

Сверить W02-03-x и регрессию первых двух критериев по каждому входу. Сохранить отдельный лог и результат шага 300 по runId. Перед ревью связать финальную сводку с этой попыткой и отдельно с результатами 0200. Передать задачу целиком на ревью IMPLEMENTATION. При необходимости изменить утверждённый вход остановить зависимую реализацию и вернуть TESTS.
