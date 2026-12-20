# 0400 — IMPLEMENTATION: UI-05 фильтр, UI-08 focus (rev.01)

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0400-implementation-01.md`).  
**TESTS PASS:** [grok-0400-tests-01.md](./grok-0400-tests-01.md), manifest review 1, frozen sha `cab3278cd2d34c289ad02f67962a88a5657303848e880eaf4c891f24f3ed4455`.  
**Коммит:** не выполнялся (по поручению).

## Продуктовые изменения

| Файл | Изменения |
|---|---|
| `ui/widgets/network-panel/filter-match.mjs` | **Новый:** сопоставление сигналов с `filterTerms` (сеть, имя, тип, качество, подпись); `filterNetworkList`, hint `Нет сигналов по фильтру` |
| `ui/widgets/network-panel/panel.mjs` | Поле фильтра на `input`; фильтрация списка сетей/сигналов; снимок/восстановление раскрытий при фильтре (`filterDisclosureSnapshot`, чтение `details.fl-network-block__links` из DOM); dedupe глобальной `red_1` при непустом local-дубле; `patch`/`setData` с `focusOwner: "widget" \| "workspace"`; `reconcileFocusAfterDataChange`, `focusFilter`, `preserveFocus` без перехвата внешнего фокуса |
| `ui/widgets/network-panel/render-dom.mjs` | Пустое состояние группы при активном фильтре без совпадений |

Frozen `test/**`, fixtures и registry **не изменялись**.

## CLI (обязательная выборка)

```sh
./dev/f-logic test:select --file test/ui-component/network-widget.test.mjs \
  --file test/viewmodel/network-viewmodel.test.mjs \
  --file test/contract/projection-versions.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **37/37 GREEN** (19 UI + 11 VM + 7 contract) |
| Журнал | [network-widget-green-0400-implementation-r01.log](./network-widget-green-0400-implementation-r01.log) |
| Стабильность | 8 повторных прогонов подряд — `fail 0` |

## Сверка манифеста

```sh
python3 -B .cursor/scripts/test_manifest.py check --task \
  .cursor/tasks/0023-epic-_-architecture-migration/0007-task-_-network-widget/0400-filter-focus.md
```

`status: mismatch` — ожидаемо для IMPLEMENTATION r01: frozen sha `cab3278c…` без drift; product drift в `panel.mjs`, `render-dom.mjs`; новый `filter-match.mjs` вне inputs review 1 (обновление манифеста — на ревью Grok).

## ID → результат

| ID | Статус | Примечание |
|---|---|---|
| UI-05.01 | pass | Фильтр по сети / каналу / термам без смешения соседей (identity-collision) |
| UI-05.02 | pass | Пустой hint; после очистки — порядок и раскрытия links (снимок из DOM + Set) |
| UI-08.01 | pass | Фокус на disclosure, summary сети, соседа или фильтре после patch |
| UI-08.02 | pass | Скрытие цели фильтром → поле фильтра; `focusFilter()`; workspace не перехватывается |
| UI-08.03 | pass | `focusOwner: workspace` — без локального fallback (журнал focusin) |
| UI-01 … UI-04, UI-07 | pass | Регрессия 0100–0300 |
| VM-01 … VM-03, CT-04 … CT-06, контроли TESTS | pass | Общие файлы выборки |

## Заметка по раскрытиям при фильтре

Playwright не всегда пополняет `openNetworkLinks` при клике по `<summary>` links. Снимок перед фильтром дополняется из открытых `details.fl-network-block__links` в DOM по ключу `[networkId, scope, sectionId]`, чтобы UI-05.02 стабильно восстанавливал `open` после очистки строки.