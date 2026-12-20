# Grok: TESTS 01 — 0023/0002/0300
- **Задание:** `0300-browser-isolation.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
- **Предшественник:** 0200 IMPLEMENTATION PASS. Preview 2 файла, sha совпал.
TESTS PASS SHA256=8cd7b5c188b38d61a39ccda31d6747e6114200b59e960997979afe7dd1adb34d
- **RUN-04.01–02:** `test/integration/runner-browser.test.mjs`, `test/fixtures/runner-browser/`; заглушка `dev/runner-browser-env.mjs` — [0300-tests-evidence.md](./0300-tests-evidence.md).
- **RED:** Docker 0/2 (`не реализован IMPLEMENTATION 0300`) — [0300-tests-red.log](./0300-tests-red.log). Preload/fast-hooks не в diff.
- **IMPLEMENTATION:** изоляция контекстов/Worker вне манифеста TESTS.