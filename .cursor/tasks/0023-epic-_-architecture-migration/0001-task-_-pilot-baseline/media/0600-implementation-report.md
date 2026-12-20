# 0600 — IMPLEMENTATION: BASE-02.07 wall-серии (rev.01)

**Этап:** IMPLEMENTATION (TESTS PASS — [grok-0600-tests-01.md](./grok-0600-tests-01.md), манифест `09b025c7…9cd0246`).  
**Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`.  
**Копия:** `media/isolated-snapshot/tree`.

## Пересъёмка

| Действие | Серии |
|---|---|
| `--retargeted-run=1` | только **targeted run 1** |
| Без изменений | targeted run 2–3, full run 1–3 (хеши логов = TESTS манифест) |

Перед запуском: [docker-ps-0600-implementation-before.txt](./docker-ps-0600-implementation-before.txt) — нет `f-logic-dev`.  
Команда: `node media/wall-time-series-isolated.mjs --retargeted-run=1` (~**478.6 s** wall, ~8 мин).  
Консоль: [retarget-run1-console.log](./retarget-run1-console.log).

## BASE-02.07 — результаты по ID

| Проверка | Результат |
|---|---|
| **Состав targeted** | 35 файлов → **161** pass, fail 0 |
| **Состав full** | **1160** pass (3× без пересъёмки) |
| **targeted run 1** | `integrity: ok`, source `isolated-copy-retarget`, `ℹ pass 161`, 178 строк |
| **Коды выхода** | все 6 серий `exitCode: 0` |
| **Wall time** | targeted median **478.6 s** (478.6 / 482.06 / 473.99); full median **789.22 s** — см. [wall-time-isolated-series.json](./wall-time-isolated-series.json) |
| **Chromium docker** | `chromiumDockerInvocations: 1` на строку; telemetry sum 3+3 |
| **Интервалы run 1** | `2026-12-20T02:05:41.329Z` → `02:13:39.924Z` |
| **browserContext** | ограничение как в TESTS (протокол + playwright-test-setup); счётчик в журнале не добавляли |
| **Конкуренция** | `dockerPsBefore` retarget без второго test-контейнера; historical `concurrencyNote` для 3× full — без доп. пересъёмки |

## Утверждённый перечень (GREEN)

| Скрипт | Исход |
|---|---|
| `validate-wall-targeted-series.mjs` | exit **0**, `pass: true`, `run1Ok: true`, `fullSeriesLogsOk: true` |
| `verify-wall-suite-implementation.mjs` | `implementationGreen: true`, `redOk: true` → [verify-wall-suite-implementation.json](./verify-wall-suite-implementation.json) |
| `verify-wall-suite-timing.mjs` | **не критерий IMPLEMENTATION** — RED `detectsDamagedRun1` ожидаем после починки run 1 (TESTS-заморозка) |

## Хеши (post-implementation)

| Артефакт | Примечание |
|---|---|
| `targeted-run1.log` | **новый** (отличается от манифеста TESTS) |
| `targeted-run2/3.log`, `test-full-run1–3.log` | **совпадают** с `0600-tests-manifest.json` |
| `wall-time-series-isolated.mjs` | без изменений (манифест TESTS) |
| `validate-wall-targeted-series.mjs` | без изменений (манифест TESTS) |

## Передача 0012 / база 0002

Сводка wall: `wallSecondsSummary` в [wall-time-isolated-series.json](./wall-time-isolated-series.json); протокол [protocol.md](./protocol.md) § Wall time.

**Стоп** — ревью Grok: `media/grok-0600-implementation-01.md` (01/10).