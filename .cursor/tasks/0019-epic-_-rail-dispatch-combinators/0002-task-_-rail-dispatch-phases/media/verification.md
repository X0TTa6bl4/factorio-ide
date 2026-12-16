# Проверка 0002 · фазы диспетчерской (fix-up #2 после повторного FAIL Grok)

Дата: 2026-12-13.

## Закрытые пункты Grok

1. **Однотиковый ответ станции** — защёлка спроса/предложения на `red_dispatcher_positive` (захват ore/plate на фазе 3 по маркерам X/Y на `red_dispatcher_match_merge`); заявки на `green_dispatcher_clock == 6`. Тесты: импульсы только на фазах 2–3, без уровней на шине в окне 2–4.
2. **Очистка фазы 14** — `green_dispatcher_clear_memory` на `clock==14`; wipe-вычитание по каналам (orders/depots/spent/positive/matched). Удержание по диапазонам `green_dispatcher_clock`, без залипания `signal_G` на gate-проводах.
3. **Emit B/D** — выдача по остатку на `green_dispatcher_dispatch_bus` (депо + заявки) и «ещё не выдан» через `red_dispatcher_match_merge` (spent); без живых `signal_A`/`signal_B` на шине для цепочки. Фаза выдачи на merge с поправкой `clockPhase = phase - 1` (сдвиг модели). Тесты: только B, только D, B+D без A, A=B=D=1.

Источник схемы: [`dev/dispatcher-phases-scheme.mjs`](../../../../../dev/dispatcher-phases-scheme.mjs), синхронизирован в [`data/examples/rail-stations-dispatcher.f-logic-draft.json`](../../../../../data/examples/rail-stations-dispatcher.f-logic-draft.json).

## Команды и результат

```text
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$(pwd):/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/project/rail-dispatch-phases.test.mjs \
    test/unit/project/rail-entity-interfaces.test.mjs
```

Фактический прогон (fix-up #2): **14/14** `rail-dispatch-phases`, **13/13** `rail-entity-interfaces` (всего **27/27**) — **PASS**.

## Замечания

- Окно выдачи на шине в тестах: фазы 10–14; D схемы на фазе 13 виден с поправкой merge-clock.
- Коммит по задаче не выполнялся (по поручению).