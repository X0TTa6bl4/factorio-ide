---
type: task
status: done
priority: high
created: 2026-12-24
updated: 2026-12-24
module: development-workflow
workflow: STRICT
parent: ../0000-development-workflow.md
predecessor: ../0013-task-_-configuration-fix/0000-configuration-fix.md
---

# 0014. Повторный fix-up WF-01

[Контракт config](../../../docs/v2/stage-10-contract.md#уточнение-wf-01-после-0001-обязательно-с-0013) · [Методика](../../../docs/v2/stage-10-acceptance.md) · [Предыдущая приёмка](../0013-task-_-configuration-fix/0000-configuration-fix.md)

После 0013 архитектурное ревью вернуло CHANGES_REQUIRED при GREEN P(01) и P(13). A1, A3, A4 приняты и остаются регрессией. A2 воспроизведено через stdin с байтом FF внутри requestId. A5 выявлено по проверкам отказов. A6 видно в [отчёте 0300](../0013-task-_-configuration-fix/0300-boundary.md), где шаг попытки 1 ссылается на GREEN попытки 2.

## Критерии

- [x] AC-01 / A2 — [W14-01](tests/W14-01.md). Строгий UTF-8 на всех входах и непустой после проверки пробелов requestId.
- [x] AC-02 / A5 — [W14-02](tests/W14-02.md). Каждый отказ отличим от отказа по чужой причине.
- [x] AC-03 / A6 — [W14-03](tests/W14-03.md). Ссылки, версии и варианты прослеживаются до конкретного запуска.

## План

- [x] [0100. TESTS](./0100-tests.md)
- [x] [0200. CLI и приёмка WF-01](./0200-core.md)

Сохранить материалы 0001 и 0013, их манифесты и прежние решения. Переутвердить изменяемые тестовые входы отдельно в 0014. Не менять очередь, скиллы, глобальную конфигурацию и будущий сборщик 0007. После проверки остановиться до письменного допуска старшего архитектора к 0002.

## Порядок назначения

По решению владельца оба этапа с первой попытки выполняет Grok. Отдельный Grok проверяет всю область, один чат ревьюера с продолжением внутри цикла. Composer управляет. Действующий маршрутизатор требует Composer первым. Для прямого поручения вести отдельную сверку в media/0000/<этап>/direct/ с фактическими ID, индексами и SHA-256 входов. Не подменять журнал, штатный PASS или close. До решения о формальном закрытии оставить задачу открытой.

## Приёмка очереди

- TESTS PASS review 2, манифест `57d17b7baa366a609fd72ec2485875043ad86c4830206be63beb0a0eb363d7ba` ([grok-0000-tests-02.md](media/0000/tests/reviews/grok-0000-tests-02.md)).
- IMPLEMENTATION PASS review 1 ([grok-0000-implementation-01.md](media/0000/implementation/reviews/grok-0000-implementation-01.md)); GREEN [0200-green.json](media/0000/implementation/0200-green.json) — P(01)/P(13)/P(14) 18/18.
- Фактический исполнитель Grok: [direct/](media/0000/tests/direct/owner-assignment.md).
- Архитектурное ревью WF-01: **APPROVED**; письменный допуск на 0002–0012 (владелец, 2026-12-24). `close` выполнен управляющим.

Приёмка 0000 — [TESTS](./media/0000/tests/reviews/grok-0000-tests-02.md) · [IMPLEMENTATION](./media/0000/implementation/reviews/grok-0000-implementation-01.md) · [GREEN](./media/0000/implementation/0200-green.json)
