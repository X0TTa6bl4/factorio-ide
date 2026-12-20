# Grok: IMPLEMENTATION 01 — 0023/0002/0200
- **Задание:** `0200-cli.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** PASS · **Объём:** полное
- **TESTS PASS:** [grok-0200-tests-01.md](./grok-0200-tests-01.md) `SHA256=f9d7b5706f4db3a8be339b8e684d2d3c6d0ce34b1838b1b2d69817c60dff109b`; `check` ok, тесты манифеста не менялись.
- **RUN-02.03, RUN-03.01–02:** [Review](dc2e5e25-e96c-4bfe-9821-0d4ba6051f84#changes) `runner-cli.mjs`, `runner-test-registry.mjs`, `commands.mjs` `test:select`, маршрут `f-logic`; legacy `test <пути>` → `test-select`.
- **GREEN:** комбинированный Docker **8/0** — [0200-implementation-report.md](./0200-implementation-report.md), [0200-implementation-green.log](./0200-implementation-green.log); регрессия 0100 в том же прогоне.