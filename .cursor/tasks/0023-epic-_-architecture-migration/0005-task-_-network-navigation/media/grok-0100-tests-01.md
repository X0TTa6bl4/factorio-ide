# Grok: TESTS 01 — 0023/0005/0100
- **Задание:** `0100-resolve-target.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
TESTS PASS SHA256=88b0022dc4408f6b1df0fcd9f4fb7c762bbda55430343a56af18c510b98f8607
- **ID:** NAV-01.01/02, NAV-02.01/02 — [tests-id-map-0100.md](./tests-id-map-0100.md); `runNavigationIntent`, oracle `ranges-oracle.mjs`, ключи 0004 `identity`.
- **RED:** **24/4** — только NAV на заглушке; [navigation-red.log](./navigation-red.log); регрессия keys/workspace/config-blocks зелёная в перечне шага.
- **Манифест (7 файлов):** navigation + fixtures + `index.mjs` + registry — preview совпал с [0100-tests-evidence.md](./0100-tests-evidence.md) командами (sha в evidence устарел до финального preview).
- **IMPLEMENTATION:** реализовать `runNavigationIntent`; GREEN **28/28** (4 файла test:select); `check` — только `index.mjs` в changed.