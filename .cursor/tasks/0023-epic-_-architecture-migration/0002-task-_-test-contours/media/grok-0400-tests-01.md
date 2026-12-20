# Grok: TESTS 01 — 0023/0002/0400
- **Задание:** `0400-runner-acceptance.md` · **Этап:** tests · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
- **Предшественники:** 0100–0300 PASS. Preview 6 файлов, sha совпал с Composer.
TESTS PASS SHA256=d4d71455269deb13151dc625472418815d034260ca6af38a9131411573c1377d
- **RUN-05.01–02:** `runner-acceptance.test.mjs`, фикстуры, заглушка `dev/runner-acceptance.mjs` — [0400-tests-evidence.md](./0400-tests-evidence.md), [0400-tests-methodology.md](./0400-tests-methodology.md).
- **RED:** 0/2 новых; регрессия **10/10** в комбинированном Docker — [0400-tests-red.log](./0400-tests-red.log). Verify discovery/guard GREEN без `test:full` на TESTS.
- **IMPLEMENTATION:** `runner-acceptance.mjs` + реальные прогоны вне манифеста TESTS.