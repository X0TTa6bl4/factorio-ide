# Grok: TESTS 01 — 0023/0004/0400
- **Задание:** `0400-channel-values.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=61f23c7d7b926be631ac44d581b271eed1e7c4012af200671a2c1ae6e42b109a
- **ID:** PUB-01.01/02, PUB-02.01/02 — [tests-id-map-0400.md](./tests-id-map-0400.md); oracle `channel-values-oracle.mjs`, заглушка `channel-values.mjs`.
- **RED:** **62/4** (66 тестов в перечне 0400) — только PUB-01/02 на заглушке; [publication-channel-values-red.log](./publication-channel-values-red.log).
- **Регрессия:** PUB-03…09, keys, signal-contributors, history, tick — зелёные в той же выборке ([0400-tests-evidence.md](./0400-tests-evidence.md)).
- **IMPLEMENTATION:** реализовать `channel-values.mjs`; GREEN **66/66** по перечню 0400; `check` — расхождение только в продуктовом файле заглушки.