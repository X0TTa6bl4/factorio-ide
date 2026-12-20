# Grok: IMPLEMENTATION 01 — 0023/0004/0300
- **Задание:** `0300-graph-slices.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
- **TESTS PASS:** sha `65d89336e14fb84b5b48df567df2fe46ff108c1b48e741ec8c2eca557ac249c1` — [grok-0300-tests-01.md](./grok-0300-tests-01.md).
- **Manifest check:** `changed` только `graph-slices.mjs`; тесты/фикстуры без расхождений; `status: mismatch` — допустимая замена TESTS-заглушки (как 0200/connections).
- **GREEN:** **63/0** обязательная выборка — [publication-graph-slices-green.log](./publication-graph-slices-green.log); PUB-04/07 + регрессия PUB-03/06/09 + incremental/compile/wire-scope.
- **Продукт:** четыре экспорта в `graph-slices.mjs`; PUB-07.02 — `applyTargetCorrespondence` для `targetKey` при rename.
- **Frozen:** oracle, scenarios, publications.test assertions — не трогались ([0300-implementation-evidence.md](./0300-implementation-evidence.md)).