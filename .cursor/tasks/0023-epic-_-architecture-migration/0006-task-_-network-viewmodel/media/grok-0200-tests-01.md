# Grok: TESTS 01 — 0023/0006/0200
- **Задание:** `0200-schema-fixtures.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=f58edcb594f22281d6eac6ef6a7520387c42f6061d394c581d5c40647958bef7
- **ID:** CT-01.01–03.02 — [tests-id-map-0200.md](./tests-id-map-0200.md); заглушки `validatePresentation*`, 10 browser fixtures, oracle projection.
- **RED:** **22/6** (28 тестов) — только CT на stub; [projection-schema-red.log](./projection-schema-red.log).
- **Регрессия:** VM/navigation/keys **22/22**; контроль `PROJECTION_SCHEMA_STUB_MARKER` pass — [0200-tests-evidence.md](./0200-tests-evidence.md).
- **IMPLEMENTATION:** реализовать schema validators; GREEN **28/28** на 5-файловом перечне.