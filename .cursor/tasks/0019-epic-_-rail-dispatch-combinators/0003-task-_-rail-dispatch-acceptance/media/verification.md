# Проверка 0003 · сквозная приёмка черновика (fix-up #2 после повторного FAIL Grok)

Дата: 2026-12-13.

## Слой проверки

| Слой | Что подтверждает | Файлы |
| --- | --- | --- |
| Симулятор (unit) | `decodeDraftFile` → `compileProjectSections`, штатные импульсы X/Y (без `alignDispatcherPollsForLatch`), однотиковые ответы, команда `A`+руда, молчащее депо, отсечение устаревшего уровня на шине | `test/unit/project/rail-dispatch-acceptance.test.mjs` |
| Симулятор (unit) | Фазы выдачи A/B/D на изолированной диспетчерской | `test/unit/project/rail-dispatch-phases.test.mjs` |
| Симулятор (unit) | Однотиковые ответы станций/депо | `test/unit/project/rail-entity-interfaces.test.mjs` |
| Симулятор (unit) | Пост/поезд, L/P/C, бронь при одинаковых именах | `test/unit/project/rail-dispatch-trains.test.mjs` |
| Браузерный Worker | Smoke: импорт черновика, импульсы X/Y | `test/browser/rail-dispatch-smoke.test.mjs` |
| Браузер (ручное) | Полный рейс руды, жидкость, топливо, недоступная разгрузка | [verification-browser-manual.md](../../../media/verification-browser-manual.md) |

Правила Factorio и поведение игры здесь не проверялись — только движок f logic.

## Прогон тестов

```text
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$(pwd):/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test \
    test/unit/project/rail-dispatch-acceptance.test.mjs \
    test/unit/project/rail-dispatch-phases.test.mjs \
    test/unit/project/rail-entity-interfaces.test.mjs
```

Фактический результат (пакет 0003 + поезда): **38/38 PASS** в `rail-dispatch-acceptance`, `rail-dispatch-phases`, `rail-entity-interfaces`, `rail-dispatch-trains`; smoke браузера — **1/1 PASS** в `rail-dispatch-smoke.test.mjs` (2026-12-13, fix-up эпика).

## Сквозной снимок (`rail-dispatch-acceptance`)

Черновик: `data/examples/rail-stations-dispatcher.f-logic-draft.json` через `decodeDraftFile`.

Настройка снимка:

- убран `LoadingStation` (пластина); погрузка — `LoadingStationIronOre`, спрос — `UnloadingStation` (одна руда на обеих шинах);
- сценарий `Depot` заменён на `RailReservations`-заглушку и `AcceptanceDepotPresence`;
- в схемы станций добавлены тестовые `Constant` для начального запаса и `L`;
- **нет** сдвига `DispatcherPulseX` / `DispatcherPulseY` — в схеме по-прежнему X на `clock==1`, Y на `clock==3`;
- перед наблюдением протокола — **60 тиков прогрева** (один период `P=60`), чтобы цепочки опроса станций были готовы к первому приёмочному циклу.

### Наблюдаемые тики (приёмочный цикл 1, тики 61–120 после прогрева)

| Событие | Тик (после `step`) | Примечание |
| --- | ---: | --- |
| Импульс X | 61 | штатный `clock==1` таймера |
| Спрос и предложение руды (ответ станций) | 62 | ровно **один** тик каждый, без уровня на шине выдачи |
| Импульс Y | 63 | штатный `clock==3` |
| Ответ депо (`signal_A`, без руды на шине) | 64 | один тик |
| Захват на фазе 3 таймера | 62–64 | защёлка совпадающей руды (второй период таймера после прогрева) |
| Выдача `signal_A` + `iron_ore` на `green_rail_bus` | 70 | один тик |

### Молчащее депо (один период)

Прогон с `busyDepotFromTick: 1` (`AcceptanceDepotPresence`: `nextTick >= 1`): после прогрева в тиках 61–120 **нет** ответа депо на Y, **нет** команд на шине и постах при сохранившемся спросе/предложении станций.

### Два цикла подряд: нет команд по старым ответам депо

Одна непрерывная симуляция (прогрев 60 + два периода): депо активно в цикле 1, с границы **121** посты молчат (`busyDepotFromTick: 121`, отложенная запись сценария — видимость для комбинаторов с тика 121).

| Событие | Тик (после `step`) | Примечание |
| --- | ---: | --- |
| Команда `A`+`iron_ore` (цикл 1) | 70 | как в таблице выше |
| Импульс X (цикл 2) | 121 | свежий опрос |
| Спрос и предложение руды (цикл 2) | 122 | однотиковые ответы станций |
| Импульс Y (цикл 2) | 123 | |
| Ответ депо на Y (цикл 2) | — | **нет** |
| Команда на `green_rail_bus` (цикл 2) | — | **нет** (в т.ч. тик **130**) |
| Команды на постах (цикл 2) | — | **нет** |

### Устаревший уровень на шине

`Constant AcceptanceStaleDemand` на `red_rail_bus`: после фазы wipe (тик **74** относительно начала симуляции, фаза 14 периода 61–120) **нет** команд выдачи до конца приёмочного цикла.

## Ограничения

- Коммит не выполнялся.
- Полный рейс руды и краевые сценарии в браузере — [verification-browser-manual.md](../../../media/verification-browser-manual.md).
- Прогрев 60 тиков — часть теста, не требование к продакшен-схеме; первый период таймера после старта может не дать команд до готовности станций.