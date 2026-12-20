# 0300 — TESTS: доказательства BASE-02.01, BASE-02.04 (rev.03 после grok-0300-tests-02)

**Этап:** TESTS only. **Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`.

## Изменения rev.03 (блокеры Grok 02)

| # | Действие |
|---|---|
| 1 | Probe: `waitForTopologyQuiet` до rail-edit (как control); production `debounceWaitMs` ~1000 мс, не ~79 |
| 2 | `baseline-rail-worker-evidence.mjs`: `heavyStartWall` до `await inspectProject`; `debounceWaitMs` до heavy, `publicationWaitMs` от heavy до готовности |
| 3 | `verify-worker-mode-probe-control`: порог `debounceWaitMs ≥ 500` при `effectiveDebounceMs=1000`, RED `detectsFastDebounce` |
| 4 | `validatePortJournal` / `verify-port-space-control`: не допускать `publicationWaitMs: 0` при ненулевом inspect (порт 1000) |

Бэкапы: `worker-mode-probe.pre-0300-tests-03.json`, `baseline-performance-protocol-control.pre-0300-tests-03.json`.

---

## BASE-02.01

| Поле | Значение |
|---|---|
| Положительный | Probe production (`capturedAt` в JSON): `debounceWaitMs: 1009`, `publicationWaitMs: 26`, `inspectDurationMs: 6.6`, `usedInspectProject`, `revisionMatch`, после `waitForTopologyQuiet` |
| Согласованность | Control `workerProduction`: `debounceWaitMs: 1008`, `publicationWaitMs: 28` — тот же порядок, что probe |
| Команда | Docker isolated: `worker-mode-probe.mjs` |
| RED | `verify-worker-mode-probe-control.json`: `detectsFastDebounce` (подмена `debounceWaitMs: 79`) |

---

## BASE-02.04

| Поле | Значение |
|---|---|
| Порт 1000 | Control: `debounceWaitMs` 1019/1021, `publicationWaitMs` 19–20, `inspectDurationMs` ~11 мс (не 0 публикации) |
| Порт 0 | `debounceWaitMs` ~6, отдельная `publicationWaitMs` 26–45 |
| Пробел | `heavyInvoked: false`, `debounceWaitMs: 0`, граф без изменений |
| Control | `runContext: isolated-snapshot/tree`, переснят 2026-12-20 (~00:38Z) |
| RED | `detectsCollapsedPublication` — `publicationWaitMs: 0` при inspect > 0 |

**Verify:** `eightCasesGreen`, `controlPass: true`, host = isolated sha256 probe/control.

---

## Команды (isolated root)

```sh
docker ps --no-trunc
docker run … -w /workspace -e BASELINE_ISOLATED_COPY=1 … worker-mode-probe.mjs
docker run … -e BASELINE_CONTROL_MODE=1 -e BASELINE_UI_WARMUP=0 … baseline-performance-protocol.mjs
node …/verify-worker-mode-probe-control.mjs
node …/verify-port-space-control.mjs
node …/baseline-protocol-verify.mjs
```

Без 30 reps, без `test:full`.

**Стоп** — ревью Grok: `media/grok-0300-tests-03.md` (03/10).