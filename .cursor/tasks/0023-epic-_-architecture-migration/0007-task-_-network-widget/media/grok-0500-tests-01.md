# Grok: TESTS 01 — 0023/0007/0500
- **Задание:** `0500-dom-budget.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=2a1e2cd1cf8448cce56e46f26a87121ed36ea48569c6989e8cf5da7206a1e174
- **ID:** UI-06.01–06.02 — [tests-id-map-0500.md](./tests-id-map-0500.md); `dom-budget-oracle.mjs`, harness/isolated metrics.
- **RED:** **48/2** (50) — UI-06 (дубли блоков, stub `readDomBudgetMetrics`); [network-widget-red-0500-tests-r01.log](./network-widget-red-0500-tests-r01.log). Управляющий сверил прогон; preview sha актуализирован (≠ черновик `1917fc59…` в evidence).
- **Регрессия:** UI-01…05, UI-07, UI-08 + contract/VM **29/29**.
- **Манифест:** 16 файлов (вкл. `filter-match`/`sync-dom`).
- **IMPLEMENTATION:** дедуп блоков на масштабе, DOM metrics API; GREEN **50/50**; frozen без drift.