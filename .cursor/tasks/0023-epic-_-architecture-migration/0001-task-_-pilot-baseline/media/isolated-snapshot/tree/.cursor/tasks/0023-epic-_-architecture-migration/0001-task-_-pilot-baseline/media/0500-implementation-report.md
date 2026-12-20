# 0500 — IMPLEMENTATION: зачётные серии BASE-02.06 (rev.02 после grok-0500-implementation-01)

**Этап:** IMPLEMENTATION (TESTS PASS — [grok-0500-tests-02.md](./grok-0500-tests-02.md)).  
**Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`.

**Границы:** только зачётная credit-series UI/scale/port/space; **без** `test:full` / wall.

## Закрытие I01 (grok-0500-implementation-01)

| Проблема | Исправление |
|---|---|
| Изменён утверждённый `verify-ui-credit-sampling.mjs` | Восстановлен байт-в-байт TESTS PASS: sha256 **`864f7bfab81218eb9a6cffaca7d0234fbd75a9af60121068d909f771da1239ee`** |
| Проверка credit-01 в sampling verify | Вынесена в [verify-ui-credit-implementation.mjs](./verify-ui-credit-implementation.mjs) → [verify-ui-credit-implementation.json](./verify-ui-credit-implementation.json) |

Зачётную серию **не переснимали** (`baseline-performance-protocol-credit-01.json` без изменений).

Перед прогоном `docker ps --no-trunc`: контейнеров `f-logic-dev` нет (посторонние `app` / `rabbitmq`).

## Утверждённый перечень (IMPLEMENTATION)

| Элемент | Подтверждение |
|---|---|
| Изолированное дерево | mount `media/isolated-snapshot/tree` → `/workspace`, `BASELINE_ISOLATED_COPY=1` |
| Драйвер | `351568ef92b787c92a60a083950dab4097b6931dfe14be6d6ef5f74ef7c222ef` (совпадает с TESTS PASS) |
| Зачётная серия | [baseline-performance-protocol-credit-01.json](./baseline-performance-protocol-credit-01.json) `capturedAt` **2026-12-20T01:56:53.163Z**, sha256 `89658ee15c99b9222f8aa5f808c19245aeeb2123c6186de19132187fee1f2435`, `mode: credit-series`, `runContext: isolated-snapshot/tree` |
| Control (TESTS, без пересъёмки) | [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) `a74ca959…` |
| Verify TESTS (control) | [verify-ui-credit-sampling.mjs](./verify-ui-credit-sampling.mjs) `864f7bfab812…` → `creditSamplingGreen: true`, `redOk: true` |
| Verify IMPLEMENTATION (credit-01) | [verify-ui-credit-implementation.mjs](./verify-ui-credit-implementation.mjs) → `creditImplementationGreen: true`, `redOk: true` |
| Protocol verify | [baseline-protocol-verify.mjs](./baseline-protocol-verify.mjs) → `controlPass: true` |

## Параметры серии

| Переменная | Значение |
|---|---|
| `BASELINE_UI_WARMUP` | 3 |
| `BASELINE_PORT_WARMUP` | 3 |
| `BASELINE_UI_REPS` | 30 |
| `BASELINE_PORT_DEBOUNCE_REPS` | 30 |
| Итераций port/space | 33 (`portTotalIterations`) |

Длительность прогона ~**28.5 мин** (лог: [credit-01-run.log](./credit-01-run.log)).

## BASE-02.06 — статистика по сочетаниям (все `n=30`, `excludedCount=0`)

| Сочетание | width | median | p95 | max | spread |
|---|---|---:|---:|---:|---:|
| ten-by-ten expandMs | 390 | 42.6 | 52.1 | 55.1 | 19.1 |
| ten-by-ten expandMs | 1440 | 43.6 | 54.1 | 71.3 | 36.1 |
| scale stepApplyMs | 390 | 11891 | 12562 | 13156 | 2276 |
| scale stepApplyMs | 1440 | 11291 | 12826 | 13846 | 3375 |
| space debounce 1000 | 390 | 60.6 | 66.5 | 68.1 | 8.8 |
| space debounce 0 | 390 | 65.4 | 70.5 | 72.8 | 10.3 |
| port debounce 1000 | 390 | 46.4 | 56.9 | 58.9 | 22.6 |
| port debounce 0 | 390 | 46.2 | 67.7 | 69.2 | 26.3 |
| space debounce 1000 | 1440 | 61.6 | 64.2 | 64.8 | 5.5 |
| space debounce 0 | 1440 | 67.0 | 75.4 | 107.5 | 43.9 |
| port debounce 1000 | 1440 | 47.6 | 56.9 | 59.9 | 20.6 |
| port debounce 0 | 1440 | 47.5 | 69.3 | 73.2 | 29.2 |

Сырые `values[]`, `excludedAttempts[]`, агрегаты пересчитаны драйвером в JSON. Стадийные счётчики Simulation→DOM — **недоступны** (`stageCountersLimitation`).

Журнал первого зачётного наблюдения: `creditSeriesFirstObservation: true` на scale @390/1440 и port/space × debounce 0/1000 × ширины (10 записей).

## Команда (isolated copy)

```sh
docker ps --no-trunc
TREE="…/media/isolated-snapshot/tree"
REL=".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media"
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$TREE:/workspace" -w /workspace \
  -e F_LOGIC_IN_DOCKER=1 -e BASELINE_ISOLATED_COPY=1 \
  -e BASELINE_UI_WARMUP=3 -e BASELINE_PORT_WARMUP=3 \
  -e BASELINE_UI_REPS=30 -e BASELINE_PORT_DEBOUNCE_REPS=30 \
  -e BASELINE_PROTOCOL_OUT=baseline-performance-protocol-credit-01.json \
  f-logic-dev:1.56.1 node "$REL/baseline-performance-protocol.mjs"
```

Verify (host `media/`, после копирования credit JSON):

```sh
node "$REL/baseline-protocol-verify.mjs"
node "$REL/verify-ui-credit-sampling.mjs"
```

**Факт:** `controlPass: true`, `creditSamplingGreen: true`, `creditSeriesGreen: true`, `implementationGreen: true`, `redOk: true`, `sha256Match: true`.

## Хеши (IMPLEMENTATION)

| Файл | sha256 |
|---|---|
| `baseline-performance-protocol-credit-01.json` | `89658ee15c99b9222f8aa5f808c19245aeeb2123c6186de19132187fee1f2435` |
| `verify-ui-credit-sampling.json` | `c203118a057b72b9628bd79f834bf8af19081974e7715865cdb30411a0e5c97c` |
| `baseline-protocol-verify.json` | `c598ce7b2fc4c4bf58b8fa0f114b500bfc9a1c0f89ae0739b1468aceac037e5a` |

**Стоп** — ревью Grok IMPLEMENTATION → `media/grok-0500-implementation-01.md`.