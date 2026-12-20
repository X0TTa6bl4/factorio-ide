# 0400 — TESTS: фильтр и focusOwner (UI-05, UI-08)

**Этап:** TESTS (остановка до ревью Grok `grok-0400-tests-01.md`).  
**Предшественник:** [0300](./0300-events-lifecycle.md) закрыт (`grok-0300-tests-01` + `grok-0300-implementation-01` PASS).

## Покрытие ID

См. [tests-id-map-0400.md](./tests-id-map-0400.md).

## Добавлено / изменено

| Файл | Назначение |
|---|---|
| `test/ui-component/network-widget.test.mjs` | UI-05.01, UI-05.02, UI-08.01–08.03 |
| `test/fixtures/network-widget/filter-oracle.mjs` | identity-collision, twin green_1, кейсы фильтра, hint |
| `test/fixtures/network-widget/focus-oracle.mjs` | patch удаления сигнала/сети для фокуса |
| `test/fixtures/network-widget/isolated.html` | `#external-workspace-focus`, `focusFilter`, `readFilterProbe`, focusin-журнал, `focusOwner` в delivery |
| `test/fixtures/network-widget/harness.mjs` | filter/focus helpers, `applyPatch` с опциями |

Продукт без фильтра и матрицы фокуса 0400 — ожидаемый RED по UI-05/08.

## CLI

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/contract/projection-versions.test.mjs --list
```

**3 файла**, **37** тестов (19 UI + 18 VM/contract), без дублей.

## RED (обязательная выборка)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/contract/projection-versions.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **32 pass / 5 fail** (37 тестов, 3 файла) |
| UI-05.01 | **fail** — фильтр не скрывает каналы (`fluid` оставляет item+fluid) |
| UI-05.02 | **fail** — нет пустого состояния (`signalKeys` 2 при bogus-терме) |
| UI-08.01 | **fail** — после удаления copper фокус не на summary сети |
| UI-08.02 | **fail** — фильтр не переводит фокус в поле; jump остаётся |
| UI-08.03 | **fail** — `focusOwner: workspace` не глушит локальный fallback (focusin disclosure) |
| Регрессия UI-01…04, UI-07 | **pass** |
| VM-01…03, CT-04…06, контроли TESTS | **18/18 pass** |
| Журнал | [network-widget-red-0400-tests-r01.log](./network-widget-red-0400-tests-r01.log) |

### Ожидаемая причина RED

| ID | Факт | Ожидание |
|---|---|---|
| UI-05.01 | все строки остаются в DOM при узком терме | отбор по `filterTerms` / имени сети; twin без смешения соседей |
| UI-05.02 | нет hint и скрытия | пустой список + hint; после очистки — порядок и раскрытия |
| UI-08.01 | фокус не на summary сети/соседа | матрица фокуса при удалении сигнала/сети |
| UI-08.02 | фокус на jump после фильтра | фокус в фильтре; внешний фокус при `setData` сохраняется |
| UI-08.03 | focusin на disclosure при workspace | без локального fallback |

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0400-filter-focus.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/ui-component/network-widget.test.mjs \
  --include test/fixtures/network-widget \
  --include ui/widgets/network-panel/index.mjs \
  --include ui/widgets/network-panel/panel.mjs \
  --include ui/widgets/network-panel/render-dom.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `cab3278cd2d34c289ad02f67962a88a5657303848e880eaf4c891f24f3ed4455` |
| Файлов | 13 |
| Артефакт | [0400-tests-manifest.json](./0400-tests-manifest.json) |

**save** после `grok-0400-tests-01.md` PASS.

## Пути для манифеста управляющего

- `test/ui-component/network-widget.test.mjs`
- `test/fixtures/network-widget/` (включая `filter-oracle.mjs`, `focus-oracle.mjs`)
- `ui/widgets/network-panel/index.mjs`, `panel.mjs`, `render-dom.mjs`
- `dev/runner-test-registry.mjs`

Коммит не выполнялся.