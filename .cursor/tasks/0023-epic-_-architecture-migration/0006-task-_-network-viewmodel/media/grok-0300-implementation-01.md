# Grok: IMPLEMENTATION 01 — 0023/0006/0300
- **Задание:** `0300-atomic-versions.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED
- **TESTS PASS:** sha `b389c8eaf36fb6b93d37c2722aa124be1d081cd4a76edc7b8e05a6a7a09015c6` — [grok-0300-tests-01.md](./grok-0300-tests-01.md).

### 0300-I01 — oracle в манифесте менялся на IMPLEMENTATION
- **Место:** `test/fixtures/projection/versions-oracle.mjs` (+ `versions.mjs` ожидаемо).
- **Критерий:** frozen oracle/тесты не правятся на IMP; расхождение тест↔oracle — в **TESTS**.
- **Факт:** **21/21** ([projection-versions-green.log](./projection-versions-green.log)); `check` → `changed` включает **versions-oracle.mjs** ([0300-implementation-evidence.md](./0300-implementation-evidence.md)).
- **Первый шаг:** **TESTS r02** — утвердить правки oracle (remove+upsert, `version <= baseVersion`); восстановить заглушку `versions.mjs`; новый preview/save review 2.
- **Затем IMP:** только `versions.mjs`; GREEN **21/21**; `check` без изменения oracle/тестов.