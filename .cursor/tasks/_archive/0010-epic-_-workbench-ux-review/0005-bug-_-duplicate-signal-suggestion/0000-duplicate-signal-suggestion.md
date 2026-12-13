---
type: bug
status: done
priority: medium
created: 2026-12-03
updated: 2026-12-04
parent: ../0000-workbench-ux-review.md
---

# Ложная подсказка signal после значения green

## Воспроизведение

Пункт 13 обзора. В строке `when_true: [{ red: true, green: , signal: Signal.Signals.signal_clock }]` поставить каретку после `green: `, набрать `fal` и принять `false`. Сейчас затем открывается лишняя подсказка сигнала.

## Критерии приёмки

- [x] После принятия `false` уже заданное поле `signal` сохраняется, подсказка для него автоматически не открывается.
- [x] При явном редактировании значения `signal` доступен выбор замены.

## Фактический результат

Образ `f-logic-dev:1.56.1`. Прогоны — в [media/verification.md](media/verification.md).

- Принятие `false` в `green: fal` оставляет `green: false, signal: Signal.Signals.signal_clock`. Каретка стоит сразу после `false`. Меню для уже записанного `signal` не открывается: `reopen` равен `false`.
- Если поставить каретку внутрь значения `signal` и вызвать подсказку, в списке есть замена `Signal.Signals.signal_clock`.
- Поведение записано в `.cursor/docs/specs/editor.md` и в абзаце руководства о меню у каретки.

## Проверка

Добавить регрессию в `test/unit/editor/inline-completion.test.mjs` и проверить сценарий в браузере. Устанавливаемые инструменты запускать через Docker.

## Управление выполнением

- `work-orchestrator-ru`, `workspace-preflight-ru`, `repo-orientation-ru`.
