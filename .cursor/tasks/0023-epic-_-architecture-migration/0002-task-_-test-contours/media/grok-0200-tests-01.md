# Grok: TESTS 01 — 0023/0002/0200
- **Задание:** `0200-cli.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
- **Предшественник:** 0100 PASS; `runner-selection.test.mjs` не в манифесте 0200, регрессия 5/5 в комбинированном прогоне.
TESTS PASS SHA256=f9d7b5706f4db3a8be339b8e684d2d3c6d0ce34b1838b1b2d69817c60dff109b
- **ID:** RUN-02.03, RUN-03.01–02 в `test/integration/runner-cli.test.mjs` + `test/fixtures/runner-cli/`; заглушка `dev/runner-cli.mjs` — [0200-tests-evidence.md](./0200-tests-evidence.md).
- **RED:** 0/3 fail по новым тестам (`runRunnerCli не реализован`) — [0200-tests-red.log](./0200-tests-red.log).
- **Граница:** `./dev/f-logic test:select` с реестром — IMPLEMENTATION; манифест 5 файлов, preview совпал.