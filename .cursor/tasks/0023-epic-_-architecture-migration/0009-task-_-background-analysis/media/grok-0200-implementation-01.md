# Grok: IMPLEMENTATION 01 — 0023/0009/0200
- **Задание:** `0200-worker-recovery.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED
- **TESTS PASS:** sha `2cc72730b69d44c1ad9aa71f40cc7779e89658ba1a7a2d3ab8e96e84d4a94ca3` — [grok-0200-tests-01.md](./grok-0200-tests-01.md).
- **GREEN:** управляющий **43/43** — [analysis-recovery-green-0200-implementation.log](./analysis-recovery-green-0200-implementation.log); [0200-implementation-evidence.md](./0200-implementation-evidence.md).

### 0200-I01 — правки frozen fixtures на IMPLEMENTATION
- **Место:** `test/fixtures/analysis-recovery/harness.mjs`, `worker-mock.mjs` (манифест rev.1).
- **Критерий:** IMP не меняет fixtures; `check` → кроме `src/modules/analysis-recovery/application/index.mjs`.
- **Факт:** recovery host + host A3 реализованы; drift harness/mock (mock `kind: result`, `worker: null` — см. evidence).
- **Первый шаг:** **TESTS r02** — зафиксировать правки fixtures; `preview`/`save` review 2.
- **Затем IMP r02:** продукт/host без правок frozen; **43/43**; `check` ok.