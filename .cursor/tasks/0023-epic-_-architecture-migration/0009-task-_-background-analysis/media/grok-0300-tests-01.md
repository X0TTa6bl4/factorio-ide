# Grok: TESTS 01 — 0023/0009/0300
- **Задание:** `0300-analysis-graph.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=9b429050be82edbabc72b3b2aa3ec3edb873c6eae5194c15b3a5c7bfcfa91edb
- **ID:** BG-GRAPH.01/02 — [tests-id-map-0300.md](./tests-id-map-0300.md); фикстуры `analysis-graph`, `eventBindingSignature` в oracle.
- **RED:** **43/45**, **2 fail** — заглушка `createAnalysisGraphPort`; [analysis-graph-red-0300-tests.log](./analysis-graph-red-0300-tests.log). Управляющий сверил.
- **Регрессия:** controller, recovery, keys, publications, reuse, incremental — GREEN в выборке.
- **Манифест:** 8 файлов; контракт порта — [0300-tests-evidence.md](./0300-tests-evidence.md).
- **IMPLEMENTATION:** реализовать `createAnalysisGraphPort` (apply без полного расчёта на main); **45/45**; `check` ok.