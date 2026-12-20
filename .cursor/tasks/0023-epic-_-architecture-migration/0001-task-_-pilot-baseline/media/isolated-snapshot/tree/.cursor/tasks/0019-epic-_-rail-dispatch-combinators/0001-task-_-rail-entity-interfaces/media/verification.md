# Проверка 0001 · интерфейсы станций и постов депо

Дата: 2026-12-13 (третий fix-up: константы погрузки руды по замечанию Grok).

## Что сделано

- В `data/examples/rail-stations-dispatcher.f-logic-draft.json` гейт опроса станций (`signal_X`) и маршрутизация депо (`signal_Y` / адрес `signal_A`) перенесены в `tree[].scheme` разделов `LoadingStation`, `LoadingStationIronOre`, `UnloadingStation` и `Depot`.
- Схема `Depot`: кандидат на пост требует адрес, готовность `signal_T` и груз на зелёной шине (руда или пластина отдельными decider); выбор поста с минимальным индексом среди готовых через цепочку `DepotPriorClearFor*` (посты с меньшим индексом пусты, `signal_T == 0`) и `DepotClaim*` (готовность кандидата на своём посту); цепочка `DepotCapture` / `DepotOrderEmit` / `DepotClaim` / `DepotRoute` без однотиковой блокировки по `signal_G`, несовместимой с моделью шага симулятора.
- **Fix-up Grok (prior-clear):** у финальных `DepotPriorClearFor2` / `DepotPriorClearFor3` / `DepotPriorClearFor4` убрано условие `signal_T == 0` на том же посту — prior-clear теперь означает только «все посты с меньшим индексом пусты»; готовность целевого поста остаётся в `DepotCandidateN` / `DepotClaimN`.
- **Fix-up Grok (LoadingStationIronOre):** партия 8 000, нормировка P через 57 600, минимальный запас 4 партии (32 000 ÷ 8 000); в `book.pending` / `legacy` — `iron_ore` вместо устаревшего `iron_plate`. Цепочка ответа на опрос (`L−C`, min с количеством) без изменений, как у `LoadingStation`.
- Регрессии `test/unit/project/rail-entity-interfaces.test.mjs`: опрос станций; опрос депо; адресная выдача руды для готовых наборов постов `0`, `0+1`, `1+2`, `2`, `3`, `4`, `2+4`, `3+4`, `0–4` (ровно один тик ресурса на одном выбранном посту).

## Команды и результат

```text
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$(pwd):/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/project/rail-entity-interfaces.test.mjs
```

Выход 0, 13 тестов.