# Grok: TESTS 01 — 0023/0006/0300
- **Задание:** `0300-atomic-versions.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=b389c8eaf36fb6b93d37c2722aa124be1d081cd4a76edc7b8e05a6a7a09015c6
- **ID:** CT-04.01–05.02 — [tests-id-map-0300.md](./tests-id-map-0300.md); заглушки `versions.mjs`, oracle `versions-oracle.mjs`.
- **RED:** **16/5** (21 тест, 3 файла) — только CT на stub; [projection-versions-red.log](./projection-versions-red.log).
- **Регрессия:** projection-schema + viewmodel **14/14**; контроль `PROJECTION_VERSIONS_STUB_MARKER` pass.
- **IMPLEMENTATION:** consumer/delivery/filter; GREEN **21/21** на том же test:select ([0300-tests-evidence.md](./0300-tests-evidence.md)).