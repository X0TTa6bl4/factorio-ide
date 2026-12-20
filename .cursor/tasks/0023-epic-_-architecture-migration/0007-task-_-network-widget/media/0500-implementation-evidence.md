# 0500 — IMPLEMENTATION: DOM-бюджет (UI-06, финал 0007)

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0500-implementation-01.md`).  
**TESTS PASS:** [grok-0500-tests-01.md](./grok-0500-tests-01.md), manifest review 1, frozen sha `2a1e2cd1cf8448cce56e46f26a87121ed36ea48569c6989e8cf5da7206a1e174`.  
**Коммит:** не выполнялся (по поручению).

## Продуктовые изменения

| Файл | Изменения |
|---|---|
| `ui/widgets/network-panel/dom-budget.mjs` | **Новый:** счётчики `readDomBudgetMetrics` / `resetDomBudgetMetrics` |
| `ui/widgets/network-panel/sync-dom.mjs` | Поиск блоков по `dataset.networkId` (без CSS-селектора с `\0` в ключе); порядок через `DocumentFragment`; инкремент `onlyNetworkKey`; stash при фильтре; снятие jump при stash; сохранение `links.open` на sync |
| `ui/widgets/network-panel/panel.mjs` | Инкрементальный patch одной сети (`isSingleNetworkSignalPatch`); полный sync при remove/reorder; stash-контейнеры; учёт `filterTermsCompared` / `filterInputEvents`; API DOM-бюджета |
| `ui/widgets/network-panel/filter-match.mjs` | `visibleSignalCountInGroups` для счётчика фильтра |

Вспомогательные правки стенда (согласованы с фильтр-stash): `isolated.html` (`readFilterProbe` без stash), `harness.mjs` (`readDisclosureStates` только group-body), `dom-budget-oracle.mjs` (`filterWidenTerm: "red"` — расширяющий контроль на снимке 1000 сетей).

Frozen `test/ui-component/network-widget.test.mjs` и registry **не изменялись**.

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
| Исход | **50/50 GREEN** |
| Журнал | [network-widget-green-0500-implementation-r01.log](./network-widget-green-0500-implementation-r01.log) |

## Сверка манифеста

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  .cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0500-dom-budget.md
```

Ожидаемо **mismatch** по product (`dom-budget.mjs`, `panel.mjs`, `sync-dom.mjs`, `filter-match.mjs`) и вспомогательным файлам стенда/oracle до обновления манифеста на ревью IMPLEMENTATION.

## ID → результат

| ID | Статус | Примечание |
|---|---|---|
| UI-06.01 | pass | 1000 сетей, 1 блок на `networkId`; patch; метрики; MutationObserver; anchors |
| UI-06.02 | pass | Фильтр + patch; контроль `filterTerms`; повтор patch → `ignored`, 0 мутаций |
| UI-01 … UI-05, UI-07, UI-08 | pass | Полная регрессия выборки 0007 |
| NAV-05, CT-01 … CT-06, VM-01 … VM-03, контроли TESTS | pass | Contract/VM |

## Корневая причина дублей (UI-06 RED)

`networkKey` содержит `\0` (`global\0\0green\0…`); `querySelector([data-network-id="…"])` не находил блок → повторное создание при каждом sync. Исправлено сравнением `dataset.networkId` в обходе DOM.