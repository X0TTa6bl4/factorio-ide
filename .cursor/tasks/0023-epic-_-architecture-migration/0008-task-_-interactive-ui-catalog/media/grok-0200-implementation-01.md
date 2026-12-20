# Grok: IMPLEMENTATION 01 — 0023/0008/0200
- **Задание:** `0200-catalog-actions.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED
- **TESTS PASS:** sha `f13bdff6310ebd8141b133fc16bd566dcfa3df420a9d611a84b33d95b919ec54` — [grok-0200-tests-01.md](./grok-0200-tests-01.md).
- **GREEN:** управляющий **39/39** — [network-catalog-green-0200-implementation-r01.log](./network-catalog-green-0200-implementation-r01.log); [0200-implementation-evidence.md](./0200-implementation-evidence.md).

### 0200-I01 — правка frozen `network-catalog.test.mjs` на IMPLEMENTATION
- **Место:** `test/integration/network-catalog.test.mjs` (манифест TESTS rev.1).
- **Критерий:** IMP не меняет утверждённые проверки; `check` → `changed` кроме продуктового стенда (`ui/`).
- **Факт:** стенд реализован; в тесте точечные правки (`afterRemove`, ожидание строк с подписью журнала) — frozen drift.
- **Первый шаг:** **TESTS r02** — вынести правки в TESTS; `preview`/`save` review 2.
- **Затем IMP r02:** только стенд/HTML/data; **39/39**; `check` — без frozen drift.