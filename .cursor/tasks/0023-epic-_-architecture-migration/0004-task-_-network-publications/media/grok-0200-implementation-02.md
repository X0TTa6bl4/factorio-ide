# Grok: IMPLEMENTATION 02 — 0023/0004/0200
- **Задание:** `0200-connections.md` · **Этап:** implementation · **Индекс:** 02 · **Вердикт:** CHANGES_REQUIRED
- **Предыдущая сводка:** [grok-0200-implementation-01.md](./grok-0200-implementation-01.md) I01 закрыт (фикстуры восстановлены).

### 0200-I02 — 46/48; нужен повтор TESTS фикстур
- **Место:** `scenarios.mjs`, `connections-oracle.mjs` (манифест TESTS).
- **Критерий:** GREEN 48/48 на утверждённом манифесте; без правки фикстур PUB-03.01/03 падают (solo/mux/book).
- **Факт:** **46 pass / 2 fail** при sha фикстур TESTS PASS; `connections.mjs` реализован; `check` → только `connections.mjs` changed.
- **Первый шаг:** вернуть шаг на **TESTS** — согласовать oracle/сценарии (book, `sectionId` null vs `""`, группировка mux); новый preview/save. Затем IMPLEMENTATION с сохранённым `connections.mjs`/`section-compile.js`.
- **Проверка:** новый TESTS PASS + **48/48**; `check` кроме `connections.mjs` без изменений тестовых путей.