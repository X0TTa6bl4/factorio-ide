# 0500 — TESTS: DOM-бюджет (UI-06)

**Этап:** TESTS (остановка до ревью Grok `grok-0500-tests-01.md`).  
**Предшественник:** [0400](./0400-filter-focus.md) закрыт (`grok-0400-tests-01` + `grok-0400-implementation-01` PASS).

## Покрытие ID

См. [tests-id-map-0500.md](./tests-id-map-0500.md).

## Добавлено / изменено

| Файл | Назначение |
|---|---|
| `test/ui-component/network-widget.test.mjs` | UI-06.01, UI-06.02 |
| `test/fixtures/network-widget/dom-budget-oracle.mjs` | 1000 сетей (`pub08` / `vm04`), patch, эталоны счётчиков, видимость по фильтру |
| `test/fixtures/network-widget/isolated.html` | Расширенный mutation log; `analyzeMutationBudget`; `readDomBudgetMetrics` / `resetDomBudgetMetrics`; `readSignalValue` |
| `test/fixtures/network-widget/harness.mjs` | Helpers DOM-бюджета, `scrollThousandTarget` |

Продукт без `readDomBudgetMetrics` и без устранения лишних копий блоков на масштабе — ожидаемый RED по UI-06.

## CLI

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs --list
```

**5 файлов**, **50** тестов (21 UI + 29 contract/VM), без дублей.

## RED (обязательная выборка)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **48 pass / 2 fail** (50 тестов, 5 файлов) |
| UI-06.01 | **fail** — `rowCount` блоков сети 3000 при 1000 уникальных `networkId` (лишние копии в DOM) |
| UI-06.02 | **fail** — `readDomBudgetMetrics` → `null` (`NETWORK_WIDGET_DOM_BUDGET_STUB`) |
| Регрессия UI-01…05, UI-07, UI-08 | **pass** |
| NAV-05, CT-01…06, VM-01…03, контроли TESTS | **29/29 pass** |
| Журнал | [network-widget-red-0500-tests-r01.log](./network-widget-red-0500-tests-r01.log) |

### Ожидаемая причина RED

| ID | Факт | Ожидание |
|---|---|---|
| UI-06.01 | тройные `.fl-network-block` на монтаже 1000 сетей; нет счётчиков до patch | 1 блок на сеть; инкрементальный patch с метриками `expectedPatchDomBudget()`; локальные мутации |
| UI-06.02 | нет API счётчиков filter/patch | `readDomBudgetMetrics` после patch и после контрольного ввода в фильтр; повтор версии без мутаций |

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0500-dom-budget.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/ui-component/network-widget.test.mjs \
  --include test/fixtures/network-widget \
  --include ui/widgets/network-panel/index.mjs \
  --include ui/widgets/network-panel/panel.mjs \
  --include ui/widgets/network-panel/render-dom.mjs \
  --include ui/widgets/network-panel/filter-match.mjs \
  --include ui/widgets/network-panel/sync-dom.mjs \
  --include dev/runner-test-registry.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `1917fc596f58d5f0951b9e9f3b1c266f87ca24f00489fd1ed33000c87b34f6f6` |
| Файлов | 16 |
| Артефакт | [0500-tests-manifest.json](./0500-tests-manifest.json) |

**save** после `grok-0500-tests-01.md` PASS.

## Пути для манифеста управляющего

- `test/ui-component/network-widget.test.mjs`
- `test/fixtures/network-widget/` (включая `dom-budget-oracle.mjs`)
- `ui/widgets/network-panel/index.mjs`, `panel.mjs`, `render-dom.mjs`, `sync-dom.mjs`, `filter-match.mjs`
- `dev/runner-test-registry.mjs`

Коммит не выполнялся.