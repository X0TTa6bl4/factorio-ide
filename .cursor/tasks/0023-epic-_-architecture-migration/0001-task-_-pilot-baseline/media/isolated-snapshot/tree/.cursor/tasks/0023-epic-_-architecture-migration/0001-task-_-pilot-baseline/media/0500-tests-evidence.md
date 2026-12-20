# 0500 — TESTS: доказательства BASE-02.06 (rev.02 после grok-0500-tests-01)

**Этап:** TESTS only. **Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`.

## Закрытие блокеров T01–T04

| ID | Исправление |
|---|---|
| **T01** | `protocol.md` и драйвер: scale **1000 ключей** на **390 и 1440** (`widths: [390, 1440]`). Verify требует `creditSeriesSampling.scale[390|1440]` и журналы scale на обеих ширинах. |
| **T02** | `buildShortSequenceMeasurements` + `accumulateUiCreditSeries` / `accumulatePortSpaceCreditSeries`: вход **3+A(42)+X+B(84)** → `values=[42,84]` для **expand, scale, space, port**; legacy port short — тот же состав; legacy full — **27** (RED `detectsPortWarmupOffByOne`). Зафиксировано в `verify-ui-credit-sampling.json` → `methodology.shortSequence`. |
| **T03** | Port/space: `collectJournal = rep === PORT_WARMUP` (в control при `PORT_WARMUP=0` — rep 0). Журнал первого зачётного наблюдения не смешивается с прогревом. |
| **T04** | В каждом credit-блоке: `excludedAttempts[]`, `excludedCount`; невалидные повторы серии пишутся с `rep` и `reason` (UI expand/scale, port/space debounce buckets). |

Бэкап control: `baseline-performance-protocol-control.pre-0500-tests-02.json`.

## Прогоны

```sh
docker run … -e BASELINE_ISOLATED_COPY=1 -e BASELINE_CONTROL_MODE=1 … baseline-performance-protocol.mjs
node …/baseline-protocol-verify.mjs
node …/verify-ui-credit-sampling.mjs
node …/verify-ui-controls-control.mjs
```

**Факт rev.02:** `controlPass: true`, `creditSamplingGreen: true`, `redOk: true`, `sha256Match: true`, `uiControlsGreen` + `redOk` (0400).

Control **2026-12-20T01:24:06.511Z**, `journalEntries: 16` (scale 390+1440), `runContext: isolated-snapshot/tree`. Полные 30-rep серии не запускались.

## Хеши (rev.02)

| Файл | sha256 |
|---|---|
| `baseline-performance-protocol.mjs` | `351568ef92b787c92a60a083950dab4097b6931dfe14be6d6ef5f74ef7c222ef` |
| `baseline-protocol-validation.mjs` | `7963d63b1539e1ddbd3162679bf40c529f244f60ccfee998c0a65b0300b0cdb7` |
| `baseline-protocol-verify.mjs` | `8cf28708d749d262a702f0a7694c5a9c9bd7282e9553807c16e13419c445feed` |
| `verify-ui-credit-sampling.mjs` | `864f7bfab81218eb9a6cffaca7d0234fbd75a9af60121068d909f771da1239ee` |
| `verify-ui-controls-control.mjs` | `111aa25441356565942250a85ab24aa2a202436f77016fd644a72d9578cdf407` |
| `baseline-performance-protocol-control.json` | `a74ca959b499d4147f12d661cd0fb53d3d4e241abbd174b60c2bf08593549aaa` |
| `verify-ui-credit-sampling.json` | `c76351bac07868f5acd25e542f455d86dc02731e60d2a9e2f6fa7680b118f1c9` |
| `baseline-protocol-verify.json` | `b5662a0c2f6aff714a34fe89c027163cc0f5c542035380b04b0c2bf7276cc4d3` |

**Стоп** — ревью Grok: `media/grok-0500-tests-02.md` (02/10).