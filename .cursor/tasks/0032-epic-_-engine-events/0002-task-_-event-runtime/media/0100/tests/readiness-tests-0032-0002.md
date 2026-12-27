# TESTS 0032/0002 — готовность к ревью (Composer 1/3)

## Охват ID

| ID | Файл | Наблюдаемый эффект |
|---|---|---|
| EW-00 | `test/integration/engine/event-runtime.test.mjs` | WE-00 в обоих режимах; K16-оракул; `--check` подготовленных code; отказ сырого `Sender {` |
| EW-01…04 | тот же + `event-runtime-scenarios.mjs` | API prepare/evaluate/commit/discard/close; синтакс-образец; закрытие канала |
| EW-05…08 | сценарии + `program-ew05`…`08`, `loop-budget-observer.mjs` | Границы бюджета, map, constructor/два экземпляра |
| EW-09…10 | `program-ew09-state.mjs`, `program-ew10-forbidden.mjs` | invalid-state / forbidden-operation |
| EW-11 | `program-ew11-tamper.mjs` | Подмены Program до constructor |
| EW-12 | тест + `runtime-isolation.mjs` | fetch 403, журнал, гость event-worker |
| EW-13 | сценарии + mediator hooks | event-isolation-unavailable (3 варианта) |
| EW-14 | `program-ew14-custom-budget.mjs`, профиль в варианте | constructorBudget=2, stepBudget=3 |
| EA-01 | `test/unit/architecture.test.mjs` | Песочница event-worker; RED overlay на продукте без файла |

## Исправление стенда

- `runtime-entry-state.mjs` — `existsSync(path.join(...))` вместо `new URL(relative, fsRoot)` (устраняет ложный Invalid URL).

## Ожидаемый RED

До `0200` при отсутствии `src/application/event-worker.js` кейсы EW-01…EW-14 должны завершаться сообщением ожидаемого RED, не TypeError стенда.

## Прогоны

**Не выполнялись** (поручение: без Docker/тестов). Координатору запросить серии по постановке 0100-tests.md.

## Ограничения

- Только разрешённые пути; `src`, `dev`, постановки, статусы, Git не менялись.
- Docker и `./dev/f-logic` не запускались.