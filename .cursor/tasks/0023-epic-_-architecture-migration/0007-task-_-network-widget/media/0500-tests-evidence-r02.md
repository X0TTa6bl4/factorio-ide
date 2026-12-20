# 0500 — TESTS rev.02 (0500-I01)

**Этап:** TESTS r02 (остановка до ревью Grok `grok-0500-tests-02.md`).  
**Причина:** [grok-0500-implementation-01.md](./grok-0500-implementation-01.md) CHANGES_REQUIRED — **0500-I01**: правки frozen стенда/oracle на IMP вне манифеста rev.1.  
**Предшественник rev.01:** sha `2a1e2cd1cf8448cce56e46f26a87121ed36ea48569c6989e8cf5da7206a1e174` ([grok-0500-tests-01.md](./grok-0500-tests-01.md)).  
**Продукт:** DOM-бюджет (`panel.mjs`, `sync-dom.mjs`, `filter-match.mjs`, `dom-budget.mjs`) уже **50/50 GREEN** — не откатывался.

## Содержательные изменения (утверждаются в r02)

| Файл | Изменение |
|---|---|
| `test/fixtures/network-widget/dom-budget-oracle.mjs` | `filterWidenTerm: "red"` вместо `"green_100"`: на снимке pub08 среди green только `green_1000`, подстрока `green_100` не расширяет видимость (Δ термов = 0); `red` даёт контрольный widen для UI-06.02 (`expectedFilterRecheckCount` > 0). Комментарий у поля в oracle. |
| `test/fixtures/network-widget/isolated.html` | `readFilterProbe`: ключи сигналов и блоки только из `.fl-network-panel__group-body`, исключая `.fl-network-panel__filter-stash` (узлы в stash остаются в документе для `anchorsAlive`, но не в probe). |
| `test/fixtures/network-widget/harness.mjs` | `readDisclosureStates`: раскрытия links/signal только внутри `.fl-network-panel__group-body`, без stash (согласовано с filter-stash в продукте). |

Без изменений относительно rev.01 манифеста (per-file sha `network-widget.test.mjs` совпадает):

- `test/ui-component/network-widget.test.mjs` — `2186165b745c7c7ba4c9a910b5373b472f7f93e15b3e1810d9fcd6e57efa6c18`
- Прочие файлы в `test/fixtures/network-widget/` из rev.01, кроме перечисленных трёх и файлов UI-06 из r01 (`dom-budget-oracle` базовый каркас, mutation/dom-budget API в `isolated`/`harness` — без отката).

## Обоснование (I01)

1. **filterWidenTerm** — UI-06.02 требует расширения фильтра с ростом `filterTermsCompared` и DOM. Rev.01 терм `green_100` на 1000 сетях (999×`red_*` + `green_1000`) даёт ту же одну видимую сеть, что и `green_1000`; тест не достижим без смены контрольного терма. `red` расширяет с 1 до 999+ сигналов — эталон в oracle и продукт (`visibleSignalCountInGroups`).
2. **stash и probe** — продукт при фильтре убирает блоки в `.fl-network-panel__filter-stash` (сохранение узлов для `rememberAnchors` / UI-06.02). Глобальные `querySelector` в rev.01 считали stash → ложные `data-source-jump`, `linksOpen` (UI-08.02, UI-05.02). Сужение probe к `group-body` — контракт стенда, не смена утверждений в `network-widget.test.mjs`.

## Покрытие ID

Без новых ID; см. [tests-id-map-0500.md](./tests-id-map-0500.md).

## CLI

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs --list
```

**5 файлов**, **50** тестов, без дублей.

## Контроль и прогон (r02)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/contract/projection-schema.test.mjs \
  --file test/contract/projection-versions.test.mjs \
  --file test/contract/navigation-targets.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **50/50 GREEN** (продукт 0500 IMP r01 подключён) |
| Журнал | [network-widget-green-0500-tests-r02.log](./network-widget-green-0500-tests-r02.log) |
| UI-06.01, UI-06.02 | **pass** |
| Регрессия UI-01…05, UI-07, UI-08 | **pass** |
| Contract/VM | **29/29 pass** |

RED на stub для r02 не предъявлялся: цель r02 — зафиксировать frozen drift, контроль — полная выборка GREEN с текущей реализацией.

## Манифест — preview review 2

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0500-dom-budget.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 2 \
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
| `sha256` preview | `a43e4ed39f4c70d88bba70165e04afb7dd5bb409ebf4175f0eb269e5e284c7e5` |
| Файлов | 16 |
| Артефакт | `0500-tests-manifest.json` (review 2) — **save** после `grok-0500-tests-02.md` PASS |

Коммит не выполнялся.