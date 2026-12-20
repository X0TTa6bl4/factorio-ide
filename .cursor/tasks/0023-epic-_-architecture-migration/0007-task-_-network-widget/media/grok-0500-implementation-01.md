# Grok: IMPLEMENTATION 01 — 0023/0007/0500
- **Задание:** `0500-dom-budget.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED
- **TESTS PASS:** sha `2a1e2cd1cf8448cce56e46f26a87121ed36ea48569c6989e8cf5da7206a1e174` — [grok-0500-tests-01.md](./grok-0500-tests-01.md).
- **GREEN:** управляющий **50/50** — [network-widget-green-0500-implementation-r01.log](./network-widget-green-0500-implementation-r01.log); [0500-implementation-evidence.md](./0500-implementation-evidence.md).

### 0500-I01 — правки frozen на IMPLEMENTATION
- **Место:** `test/fixtures/network-widget/dom-budget-oracle.mjs`, `harness.mjs`, `isolated.html` (манифест TESTS rev.1).
- **Критерий:** IMP не меняет fixtures/oracle; `check` → `changed` кроме `ui/widgets/network-panel/*.mjs`.
- **Факт:** product drift ожидаем (`panel.mjs`, `sync-dom.mjs`, `filter-match.mjs`); **frozen drift** — три файла стенда (см. evidence субагента: `filterWidenTerm` и связанное).
- **Первый шаг:** **TESTS r02** — вынести правки oracle/harness/isolated; новый `preview`/`save` (review 2); RED по UI-06 на stub при необходимости.
- **Затем IMP r02:** только продукт + `dom-budget.mjs`; **50/50**; `check` — без frozen drift.