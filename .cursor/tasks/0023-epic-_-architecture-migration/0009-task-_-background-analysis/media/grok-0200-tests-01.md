# Grok: TESTS 01 — 0023/0009/0200
- **Задание:** `0200-worker-recovery.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=2cc72730b69d44c1ad9aa71f40cc7779e89658ba1a7a2d3ab8e96e84d4a94ca3
- **ID:** CUT-03.01–03.03 — [tests-id-map-0200.md](./tests-id-map-0200.md); A3 в host/transfer unit; recovery stub.
- **RED:** **36/43**, **7 fail** — stub + legacy host CUT-03.02; [analysis-recovery-red-0200-tests.log](./analysis-recovery-red-0200-tests.log). Управляющий сверил.
- **Регрессия:** analysis-controller **30/30** в выборке.
- **Манифест:** 9 файлов.
- **IMPLEMENTATION:** `createAnalysisRecoveryHost` + host A3; GREEN **43/43**; frozen без drift.