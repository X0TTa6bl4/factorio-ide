# Grok: TESTS 01 — 0023/0007/0300
- **Задание:** `0300-events-lifecycle.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=f65acd1e15aa9b8531170c2355d646ea0c4559b36ac5215786106f0a4f239dd3
- **ID:** UI-04.01–04.03 — [tests-id-map-0300.md](./tests-id-map-0300.md), `events-oracle.mjs`, dual-instance isolated/harness.
- **RED:** **23/2** (25) — UI-04.01 (дубли `nw-*` id), UI-04.03 (нет layoutChange); UI-04.02 pass; [network-widget-red-0300-tests-r01.log](./network-widget-red-0300-tests-r01.log).
- **Регрессия:** UI-01–07 + contracts **11/11** + schema/nav; контроль заглушки pass.
- **IMPLEMENTATION:** уникальные id на инстанс, NAV-05 журналы, user-only `onLayoutChange`; GREEN **25/25**; frozen без drift.