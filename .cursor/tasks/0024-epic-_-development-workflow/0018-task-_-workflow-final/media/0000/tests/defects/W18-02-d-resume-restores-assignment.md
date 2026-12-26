# Дефект продукта: resume после return восстанавливает завершённое назначение

Владелец: 0015 (resume/return). На TESTS `workflow_v2` не менялся.

## Контракт

- [W18-02-d](../../../../tests/W18-02.md): перезапуск процесса между `return` и `new-launch`, затем повторная приёмка и close.
- [10.3](../../../../../../docs/v2/stage-10-contract.md): `return` открывает затронутые шаги; `resume` восстанавливает проекции без нового бюджета; `new-launch` проверяет завершение прежнего вызова.
- Принятый [W15-03-d](../../../../../../0015-task-_-cli-lifecycle/tests/W15-03.md) вызывает `new-launch` сразу после `return`, без `resume`.

## Воспроизведение

Изолированный `W16Stand`, STRICT `0071`, бюджет TESTS `last_pass`, IMPLEMENTATION `CHANGES_REQUIRED`, затем:

1. `return` → `OK` / `returned`, `assignment=null`.
2. `resume` `action=recover` → `OK` / `recovered`, в state снова `assignment=A14`, `activePackage.phase=REVIEW_IMPLEMENTATION`.
3. `new-launch` с `ownerDecision=true` → `BLOCKED` / `active_assignment`.

JSON: [W18-02-d-resume-restores-assignment.json](W18-02-d-resume-restores-assignment.json).

Контроль: после того же `return` без `resume` назначение остаётся пустым; W15-03-d на этом пути проходит `new-launch`.

## Почему это дефект продукта

`return` уже снял назначение. Рестарт `resume` заново применяет старое событие `next` ревьюера A14, хотя сводка `CHANGES_REQUIRED` и `return` уже завершили этот вызов. Из-за восстановленного назначения `new-launch` не открывает L2.

Тест W18-02-d не ослаблялся: рестарт между `return` и `new-launch` сохранён.
