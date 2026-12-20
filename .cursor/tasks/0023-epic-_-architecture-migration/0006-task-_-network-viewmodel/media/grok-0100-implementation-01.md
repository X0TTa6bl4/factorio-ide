# Grok: IMPLEMENTATION 01 — 0023/0006/0100
- **Задание:** `0100-snapshot.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED
- **TESTS PASS:** sha `560a408f7f443b8d023436519677c931e71c15d12e96062106287b0fa510acd2` — [grok-0100-tests-01.md](./grok-0100-tests-01.md).

### 0100-I01 — правки frozen TESTS на IMPLEMENTATION
- **Место:** `test/viewmodel/network-viewmodel.test.mjs`, `test/fixtures/viewmodel/scenarios.mjs` (манифест TESTS).
- **Критерий:** IMP не меняет утверждённые проверки/фикстуры; `check` → changed помимо продуктовой заглушки.
- **Факт:** после IMP **24/24** ([network-viewmodel-green.log](./network-viewmodel-green.log)), но `changed` включает тест и `scenarios.mjs`; oracle без изменений ([0100-implementation-evidence.md](./0100-implementation-evidence.md)).
- **Первый шаг:** вернуть этап на **TESTS** — вынести доработки assertions/mux/scheme в TESTS r02; новый `preview`/`save`, RED по заглушке сохранён.
- **Затем IMP:** только `index.mjs` + `snapshot.mjs`; GREEN **24/24**; `check` — кроме `index.mjs` (и вне манифеста `snapshot.mjs`) без изменений frozen.