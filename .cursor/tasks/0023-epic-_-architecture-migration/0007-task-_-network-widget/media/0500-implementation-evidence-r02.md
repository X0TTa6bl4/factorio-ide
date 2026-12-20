# 0500 — IMPLEMENTATION rev.02 (после 0500-I01)

**Этап:** IMPLEMENTATION r02 (остановка до ревью Grok `grok-0500-implementation-02.md`).  
**TESTS PASS:** [grok-0500-tests-02.md](./grok-0500-tests-02.md), manifest review 2, sha `a43e4ed39f4c70d88bba70165e04afb7dd5bb409ebf4175f0eb269e5e284c7e5`.  
**Предшественник IMP:** [0500-implementation-evidence.md](./0500-implementation-evidence.md) (r01, CHANGES_REQUIRED → TESTS r02).

## Объём r02

Продукт DOM-бюджета **без диффа** на этом этапе относительно GREEN r01; frozen (`test/**`, oracle/harness/isolated) **не изменялись**.

| Файл | Роль |
|---|---|
| `ui/widgets/network-panel/dom-budget.mjs` | Счётчики UI-06 (`readDomBudgetMetrics` / `resetDomBudgetMetrics`; вне inputs манифеста, подключается из `panel.mjs`) |
| `ui/widgets/network-panel/panel.mjs` | Patch одной сети, filter-stash, filterTerms, API бюджета |
| `ui/widgets/network-panel/sync-dom.mjs` | Поиск по `networkId`, инкремент, stash |
| `ui/widgets/network-panel/filter-match.mjs` | `visibleSignalCountInGroups` |
| `ui/widgets/network-panel/render-dom.mjs` | Рендер (без изменений r02) |
| `ui/widgets/network-panel/index.mjs` | Публичный вход |

Блокер **0500-I01** закрыт в [0500-tests-evidence-r02.md](./0500-tests-evidence-r02.md).

## Сверка манифеста

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  .cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0500-dom-budget.md
```

| Поле | Значение |
|---|---|
| `status` | **ok** |
| `review` | 2 |
| `sha256` | `a43e4ed39f4c70d88bba70165e04afb7dd5bb409ebf4175f0eb269e5e284c7e5` |
| Frozen drift | **нет** (`changed` пусто) |

## CLI (обязательная выборка)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **50/50 GREEN** (21 UI + 29 contract/VM) |
| Журнал | [network-widget-green-0500-implementation-r02.log](./network-widget-green-0500-implementation-r02.log) |

## ID → результат

| ID | Статус |
|---|---|
| UI-06.01, UI-06.02 | pass |
| UI-01 … UI-05, UI-07, UI-08 | pass |
| NAV-05, CT-01 … CT-06, VM-01 … VM-03, контроли TESTS | pass |

**0007 / 0500** закрыт по критериям IMP r02. Коммит не выполнялся.