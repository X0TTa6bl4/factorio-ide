# 0400 — IMPLEMENTATION: подтверждение GREEN BASE-02.02, BASE-02.03, BASE-02.05

**Этап:** IMPLEMENTATION (TESTS PASS — [grok-0400-tests-03.md](./grok-0400-tests-03.md), [0400-tests-evidence.md](./0400-tests-evidence.md) rev.03).  
**Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`.

**Границы прогона:** продуктовый код и `test:full` не менялись. Утверждённая методика TESTS подтверждена повторным **control** (isolated) и **verify** в Docker. Предыдущий control до пересъёмки: [baseline-performance-protocol-control.pre-0400-implementation-01.json](./baseline-performance-protocol-control.pre-0400-implementation-01.json) (TESTS rev.03, `01:05:21Z`).

Перед прогоном `docker ps --no-trunc`: контейнеров `f-logic-dev` нет (только посторонние `app` / `rabbitmq`).

## Утверждённый перечень (IMPLEMENTATION)

| Элемент | Подтверждение |
|---|---|
| Isolated **control** | [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) `capturedAt` **2026-12-20T01:10:21.418Z**, sha256 `d51ad24b62938ecd984f6d1de6760c4ace12ef83323f9375effdd2c8226cf2aa`, `runContext: isolated-snapshot/tree` (через `BASELINE_ISOLATED_COPY=1`) |
| Драйвер / validation | `baseline-performance-protocol.mjs` `423dadaa…`; `baseline-protocol-validation.mjs` `2ddabf4b…` — совпадает с grok-0400-tests-03 |
| **6 invalid live-проб** | `invalidRepeatRuns` в control + сводка в verify-ui JSON |
| Verify 0400 | [verify-ui-controls-control.mjs](./verify-ui-controls-control.mjs) → [verify-ui-controls-control.json](./verify-ui-controls-control.json) |
| Protocol verify | [baseline-protocol-verify.mjs](./baseline-protocol-verify.mjs) → [baseline-protocol-verify.json](./baseline-protocol-verify.json) |
| Один контейнер на verify | Последовательный `docker run … f-logic-dev:1.56.1` для двух verify-скриптов после control |

## Таблица по ID

| ID | Проверка | Результат | Артефакты |
|---|---|---|---|
| **BASE-02.02** | 390 и 1440 px: сеть 10 подключений / 10 сигналов; раскрытие сети и сигнала; ключи и время до первого кадра; отсутствие контрола → RED | **GREEN:** `composition` 10/10, `green_1` / `signal-A`, `signalRowVisible`; `expandLinksMs` 15.2 / 13.7, `expandSignalMs` 55 / 38; `tenByTenValidation.valid: true`. Tamper: `detectsHiddenSignalExpand`, `detectsBadComposition*`, `detectsMissingCompositionCredit` (**2026-12-20T01:10:24Z**) | Journal `ten-by-ten-one-network` в control; [verify-ui-controls-control.json](./verify-ui-controls-control.json) |
| **BASE-02.03** | 1000 ключей сетей; шаг; один канал одной сети; observer до применения; полный DOM-журнал | **GREEN:** `networkKeyCount: 1000`, тик `0→1`, `green_1000` / `signal-A`, значение `null→9999`, `changedNetworkCount: 1`; `observerThroughApply: true`, `domMutationCount` = `domMutations.length` = **57058**; `scaleValidation.valid: true`. RED: усечение/пустой журнал/stale credit (**01:10:24Z**) | `scale-1000-network-keys` в control; verify-ui `scale1440` |
| **BASE-02.05** | Отсутствующий порт, неизменный тик, 0/2 канала, тайм-аут, блокировка клика | **GREEN:** шесть проб `valid: false` с наблюдениями и `reason` (missing-port / `0→0` + `stepAttempted` / zero / two / timeout ~30023 ms / blocked click). `uiControlsGreen`, `redOk` (**01:10:24Z**) | `invalidRepeatRuns` в control; `invalidRepeatSummaries` в verify-ui JSON |
| *(сводка protocol)* | Control journal + worker rail (0300) в одном артефакте | **GREEN:** `baseline-protocol-verify.json`: `controlGreen.pass: true`, `sha256Match: true`, `legacyIssues: 9` (**01:10:24Z**) | [baseline-protocol-verify.json](./baseline-protocol-verify.json) |

### Шесть отрицательных проб (control, live)

| Случай | Наблюдение / причина |
|---|---|
| `missing-port` | Связь не принята; `portRejected`, `invalidPortAccepted: false` |
| `unchanged-tick` | `stepAttempted: true`, playback `paused`, тик `0→0` |
| `zero-channels-changed` | `changedNetworkCount=0`, validator перечисляет причины |
| `two-channels-changed` | `changedNetworkCount=2`, `green_1` + `green_2` |
| `publication-timeout` | `timedOut`, `waitMs: 30023`, тик не достигнут |
| `step-click-blocked` | Клик по `#step` отклонён при `disabled` |

## Команды (Docker, IMPLEMENTATION **2026-12-20**)

```sh
docker ps --no-trunc
REL=".cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media"

# Control (isolated, ~2 min)
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace -e F_LOGIC_IN_DOCKER=1 \
  -e BASELINE_ISOLATED_COPY=1 -e BASELINE_CONTROL_MODE=1 \
  -e BASELINE_UI_WARMUP=0 -e BASELINE_PORT_WARMUP=0 \
  -e BASELINE_UI_REPS=1 -e BASELINE_PORT_DEBOUNCE_REPS=1 \
  -e BASELINE_PROTOCOL_OUT=baseline-performance-protocol-control.json \
  f-logic-dev:1.56.1 node "$REL/baseline-performance-protocol.mjs"

# Verify (один контейнер)
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace -e F_LOGIC_IN_DOCKER=1 \
  -e BASELINE_ISOLATED_COPY=1 \
  f-logic-dev:1.56.1 sh -c "
    node \"$REL/verify-ui-controls-control.mjs\" &&
    node \"$REL/baseline-protocol-verify.mjs\""
```

**Факт прогона:** `uiControlsGreen: true`, `redOk: true` (11 tamper); `controlPass: true`, `legacyIssues: 9`.

## Хеши артефактов (после IMPLEMENTATION control)

| Файл | sha256 |
|---|---|
| `baseline-performance-protocol-control.json` | `d51ad24b62938ecd984f6d1de6760c4ace12ef83323f9375effdd2c8226cf2aa` |
| `verify-ui-controls-control.json` | `2f076553704899dfccd1961e95ad385505b1834e4c0454e208935e64457a08e0` |
| `baseline-protocol-verify.json` | `7003c8715e7b80ffee3b13aff13b822aa1a48b062e31a19a5b6a97548e6ea55c` |

**Стоп** — ревью Grok IMPLEMENTATION → `media/grok-0400-implementation-01.md`.