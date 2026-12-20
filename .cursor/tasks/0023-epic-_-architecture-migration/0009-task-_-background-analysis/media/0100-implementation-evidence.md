# 0100 — IMPLEMENTATION rev.01

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0100-implementation-01.md`).  
**TESTS (frozen):** sha `56cec292343eea69765ca9d504dbd1df23ced064fcd388bf5131dab97aea6c44`, review 1.

## Изменения продукта

| Файл | Изменение |
|---|---|
| `src/modules/analysis-controller/application/index.mjs` | `createAnalysisController`: fake-часы, дедлайн 1000 мс, local/heavy транспорт, revert, explicit inspect, dispose |

Frozen не менялись: `test/**`, `dev/runner-test-registry.mjs` (кроме уже принятого в TESTS).

## Поведение CUT-01

- **Локальная проверка** — `transport.checkSection` после планирования heavy (синхронное обновление срока до `await`).
- **Heavy** — `lastEdit + heavyDebounceMs`; отмена таймера при revert; `flushDueTimers` / callback часов; ответы с устаревшим `requestId` не публикуются.
- **Явный inspect** — немедленный `inspectProject`, без повторного debounce.
- **Смена раздела** — публикация `sectionId` не подменяет чужую активную область.
- **dispose** — снятие таймеров, игнор ввода.
- **Заглушка** — `{}` без `clock`/`transport` → `ANALYSIS_CONTROLLER_STUB_MARKER`.

## CLI — обязательный перечень

```sh
./dev/f-logic test:select --file test/module/analysis-controller.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/module/publications.test.mjs
```

| Поле | Значение |
|---|---|
| Исход | **30/30 GREEN** (5 + 11 + 14) |
| CUT-01.01–01.03 | GREEN |
| Журнал | [analysis-controller-green-0100-implementation.log](./analysis-controller-green-0100-implementation.log) |

Коммит не выполнялся.