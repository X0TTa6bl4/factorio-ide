# Grok: TESTS 01 — 0023/0004/0300
- **Задание:** `0300-graph-slices.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное (новый шаг)
TESTS PASS SHA256=65d89336e14fb84b5b48df567df2fe46ff108c1b48e741ec8c2eca557ac249c1
- **ID:** PUB-04.01/02, PUB-07.01/02 — [tests-id-map-0300.md](./tests-id-map-0300.md); oracle `graph-slices-oracle.mjs`, заглушка `graph-slices.mjs`.
- **RED:** **59/4** только PUB-04/07 на заглушке — [publication-graph-slices-red.log](./publication-graph-slices-red.log); PUB-03/06/09 + incremental/compile/wire-scope зелёные.
- **Реестр:** `incremental-topology.test.mjs` → `network-panel` — [0300-tests-evidence.md](./0300-tests-evidence.md).
- **IMPLEMENTATION:** заменить заглушку `graph-slices.mjs`; GREEN **63/63** по обязательному перечню 0300; `check` кроме `graph-slices.mjs` без правок frozen-тестов.