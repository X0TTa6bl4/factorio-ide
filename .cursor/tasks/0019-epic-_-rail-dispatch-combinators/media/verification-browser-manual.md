# Ручная браузерная приёмка (эпик 0019)

Дата: 2026-12-13.

## Автоматически закрыто

| Проверка | Файл |
| --- | --- |
| Загрузка `rail-stations-dispatcher.f-logic-draft.json`, Worker, импульсы `signal_X` и `signal_Y` на `green_rail_bus` | `test/browser/rail-dispatch-smoke.test.mjs` |
| Рейс сухого поезда (руда): погрузка на `LoadingStationIronOre` и разгрузка на `UnloadingStation` (запасы на `green_loading_inventory` / `green_unloading_inventory`, тик ≥349) | `test/browser/rail-dispatch-ore-trip.test.mjs` |

Перед первым содержательным шагом дождаться «Код проверен» после импорта: первые нажатия «Шаг» могут уходить на перекомпиляцию, пока тик «—».

Команды (как в `dev/README.md`, с IPC для Chromium):

```text
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$(pwd):/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/rail-dispatch-smoke.test.mjs \
         test/browser/rail-dispatch-ore-trip.test.mjs
```

В `rail-dispatch-ore-trip` из импортируемого JSON убирается раздел `LoadingStation` (конфликт имён `green_loading_*` с `LoadingStationIronOre`), как в unit-приёмке `rail-dispatch-acceptance`.

## Ручной чеклист (не автоматизирован)

Открыть `/pages/configure/`, **Загрузить** `data/examples/rail-stations-dispatcher.f-logic-draft.json`, дождаться «Код проверен».

1. **Жидкость:** отдельная конфигурация постов/поездов из черновика (item vs fluid в `TrainCore`) — визуально или по cargo.
2. **Нехватка топлива:** поезд с `fuel < 20` уходит в депо по прерыванию (`TrainInterrupts`).
3. **Недоступная разгрузка:** при полной разгрузке поезд с грузом перенаправляется (reason `destination-full` / депо).