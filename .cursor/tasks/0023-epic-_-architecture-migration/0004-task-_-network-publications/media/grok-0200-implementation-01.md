# Grok: IMPLEMENTATION 01 — 0023/0004/0200
- **Задание:** `0200-connections.md` · **Этап:** implementation · **Индекс:** 01 · **Вердикт:** CHANGES_REQUIRED
- **TESTS PASS:** [grok-0200-tests-01.md](./grok-0200-tests-01.md) `SHA256=3ce873493ae539a16aa53ef597f614b28375c9a7bd34184fe6230da771b22262`
- **Объём:** полное · **Предыдущая сводка:** нет

## Блокеры

### 0200-I01 — изменены утверждённые фикстуры TESTS
- **Место:** `test/fixtures/publications/scenarios.mjs`, `test/fixtures/publications/connections-oracle.mjs` (в манифесте TESTS).
- **Критерий:** IMPLEMENTATION не меняет утверждённый состав/содержимое манифеста без возврата на TESTS.
- **Факт:** `check` → `changed` для обоих файлов + `connections.mjs` (ожидаемо). Отчёт признаёт правки фикстур.
- **Первый шаг:** либо откатить фикстуры к sha TESTS PASS и добиться **48/48** только продуктом (`connections.mjs`, при необходимости `section-compile.js` вне манифеста), либо вернуть шаг на **TESTS** с обоснованием ошибки oracle/сценариев и новым preview/save.
- **Проверка:** `test_manifest.py check` — только `connections.mjs` в `changed`; **48/48** обязательная выборка GREEN.