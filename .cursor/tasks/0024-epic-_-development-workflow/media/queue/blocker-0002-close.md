# Блокер закрытия 0002 (управляющий)

## Суть

После **TESTS PASS** (review 5, манифест `ff2586a1…`) и **IMPLEMENTATION PASS** (review 2, P(02)/P(01) GREEN) команда `task_queue.py register --green` для IMPLEMENTATION отказывает: `Не закрыт шаг 0100-tests.md`.

`require_steps` требует `status: done` у всех шагов с `[x]` в корне, а `0100-tests.md` входит в манифест TESTS: смена `status` в YAML меняет SHA-256 манифеста и ломает `check` / `register --green`.

## Фактическое состояние

- TESTS: PASS review 5, манифест сохранён и сверен при `status: in-progress` в `0100-tests.md`.
- IMPLEMENTATION: код WF-02 (create/validate/postings/templates) реализован; P(02) GREEN (локально проверено); ревью **PASS** review 2 (`grok-0000-implementation-02.md`).
- `close` не вызывался; запись `register --green` с `p02-green.json` не выполнена.

## Варианты снятия (нужно решение архитектора/владельца)

1. Исключить `0100-tests.md` из состава манифеста TESTS (только учётные поля) и переутвердить TESTS PASS с новым SHA.
2. Допустить закрытие шага 0100 до `save` манифеста в следующих задачах эпика (уточнение методики).
3. Точечный procedural fix в очереди для sync status без инвалидации манифеста (если согласовано).

До снятия блокера переход к 0003 не начинаем.