---
type: task
status: done
priority: high
created: 2026-12-25
updated: 2026-12-25
module: development-workflow
workflow: STRICT
parent: ../0000-development-workflow.md
predecessor: ../0012-task-_-acceptance/0000-acceptance.md
---

# 0015. Жизненный цикл назначений через CLI

B1, M1 · WF-02–04, WF-07 · [Предшественник](../0012-task-_-acceptance/0000-acceptance.md) · [Порядок исправлений](../0000-development-workflow.md#исправления-после-аудита)

На d99655c approve не сохраняет решение, register снимает назначение, а review, return и block недоступны. Связать переходы и бюджеты с единым журналом. До 0016 подключить submit к журналу по существующему контракту доказательств. Проверка реальных событий Docker принадлежит 0016, эффекты close и архитектурный допуск — 0017.

Область реализации относительно .cursor/scripts/ и корня проекта для dev/ — workflow.py, workflow_v2/{envelope,operations,postings,journal,journal_ops,workflow,assignments,review,evidence}.py. Сохранить действующую очередь. Отдельное задание на весь корень, собственные артефакты и две независимые проверки.

## Критерии приёмки

- [x] AC-01 — [W15-01 · Назначение по утверждённой версии](tests/W15-01.md) · [0200](./0200-core.md) · [GREEN launch 2](media/0000/implementation/0200-green-launch-02.json)
- [x] AC-02 — [W15-02 · Бюджет и независимое решение](tests/W15-02.md) · [0300](./0300-boundary.md) · [GREEN launch 2](media/0000/implementation/p15-green-launch-02.json)
- [x] AC-03 — [W15-03 · Восстановление без повторной выдачи](tests/W15-03.md) · [0300](./0300-boundary.md) · [GREEN launch 2](media/0000/implementation/p15-green-launch-02.json)

## План

- [x] [0100. Общий TESTS](./0100-tests.md)
- [x] [0200. Допуск и резерв](./0200-core.md)
- [x] [0300. Ревью, возвраты и восстановление](./0300-boundary.md)

Итоговый GREEN — P(15), P(03), P(04), P(05), P(08), BASE — [p15-green-launch-02.json](media/0000/implementation/p15-green-launch-02.json), [0200-green-launch-02.json](media/0000/implementation/0200-green-launch-02.json), логи [attempt-2](media/0000/implementation/runs/attempt-2/). TESTS launch 2 PASS, check OK, manifestSha256 `697c66b29213348f8a1a35f72a1fb8b4643822a46b194fe6c168d7bd53018c05`. IMPLEMENTATION PASS review 2. Close корня — после сверки обоих PASS и локального коммита. Исторический отклонённый итог попытки 1 — [p15-green.json](media/0000/implementation/p15-green.json), [0200-green.json](media/0000/implementation/0200-green.json).

## Возврат на TESTS по решению владельца

После [TESTS №6](media/0000/tests/reviews/grok-0000-tests-06.md) принят [отказ IMPLEMENTATION №1](media/0000/implementation/reviews/grok-0000-implementation-01.md). Первый GREEN с PARTIAL P(05) недействителен. Для действующей очереди уже открыт TESTS launch 2, следующий review 7. Начать с проверки state и переоткрытия 0100 исполнителем. Повторно new-launch не вызывать. Сохранить код, прежний манифест, логи и сводки. После нового PASS, save и check продолжить IMPLEMENTATION с попытки 2, переоткрыть 0300, повторить локальную выборку 0200 и полный перечень. Итоговый JSON и логи сохранить по новым путям. Закрывать только после обоих актуальных PASS.

Приёмка 0000 — [TESTS](./media/0000/tests/reviews/grok-0000-tests-10.md) · [IMPLEMENTATION](./media/0000/implementation/reviews/grok-0000-implementation-02.md) · [GREEN](./media/0000/implementation/p15-green-launch-02.json)
