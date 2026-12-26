# Дефект продукта: resume после architecture восстанавливает старое назначение

Владелец: 0015 (`resume`). Тот же механизм, что в [W18-02-d](W18-02-d-resume-restores-assignment.md). На TESTS продукт не менялся.

## Контракт

[W12-03](../../../../../../0012-task-_-acceptance/tests/W12-03.md) и [W18-02-b](../../../../tests/W18-02.md): после `APPROVED` перезапустить процесс workflow, затем запросить следующее зависимое действие. Зависимое назначение доступно ровно один раз.

## Воспроизведение

`run_w12_03_architecture_cli(variant_id=W12-03-a)`:

1. Close модуля M, `next` → `ARCHITECTURE_REQUIRED`.
2. `architecture` `APPROVED` по версии пакета → `OK`.
3. `resume` (`restart_architecture_stand`).
4. `next` → `WAIT` / `active`, `assignment=A4`, `phase=REVIEW_IMPLEMENTATION`. Зависимость не открывается.

`run_w18_02_b_architecture_gate`: после того же допуска и рестарта `next` → `WAIT` / `active`, `assignment=A5`, `phase=TESTS`. Зависимость `0003` не открывается.

Ожидание: после допуска и свободного слота открывается зависимая задача. Тест не ослаблялся.
