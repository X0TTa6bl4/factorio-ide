# Grok: TESTS 01 — 0023/0006/0400
- **Задание:** `0400-incremental-projection.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=f7546a0f0ab7887fe03cfc36ba3b604ac709e93b8059933fbed77e35e5bcb67f
- **ID:** VM-03.01/02 (viewmodel), VM-04.01/02 (`projection-budget.test.mjs`), CT-06.01/02 — [tests-id-map-0400.md](./tests-id-map-0400.md).
- **RED:** **54/4** (58 тестов, 8 файлов) — только VM-03/04 на `incremental.mjs` stub; [projection-incremental-red-r01.log](./projection-incremental-red-r01.log).
- **GREEN:** CT-06 + регрессия versions/schema/VM-01/02/pub/nav; 2× контроль маркера incremental — [0400-tests-evidence.md](./0400-tests-evidence.md).
- **IMPLEMENTATION:** incremental API; GREEN **58/58** на 8-файловом перечне.