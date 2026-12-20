# Отчёт этапа TESTS (0023/0001) — fix-up после Grok tests-04

**Этап:** TESTS only. **Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`.

[tests-04](./grok-0000-tests-04.md) · [tests-id-map.md](./tests-id-map.md)

**Один контейнер** `f-logic-dev:1.56.1`; `docker ps` — [docker-ps-control-tests.txt](./docker-ps-control-tests.txt) (отладочные контейнеры — **retarget run1 пропущен**).

---

## Итог

| Проверка | Артефакт | Результат |
|---|---|---|
| BASE-01.01 | [verify-snapshot-manifest-control.json](./verify-snapshot-manifest-control.json) | `hashAligned: true` |
| BASE-01.02 | [verify-discovery-name-control.json](./verify-discovery-name-control.json) | `fullAligned: true` |
| BASE-03.02 | [verify-crosswalk-gap-control.json](./verify-crosswalk-gap-control.json) | GREEN |
| BASE-02.07 | [validate-wall-targeted-series.json](./validate-wall-targeted-series.json) | run1 damaged, run2/3 OK |
| Control + verify | [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json), [baseline-protocol-verify.json](./baseline-protocol-verify.json) | **controlPass: true** |
| Аттестация скрипта | verify `methodologyAttestation.sha256Match` | `f3c08a91…25a8a` host = control |

Copy verify после `rsync`: **controlPass: true**.

---

## Grok tests-04 — закрыто

1. **Control после `red_\d+`:** повторный `BASELINE_CONTROL_MODE=1` + verify; SHA в control и verify JSON.
2. **Credit-цикл:** `uiWarmup: 1` на control; credit только после warmup (журнальный rep включается); `values[]` с `n: 1` на control, `spread`, `warmupExcluded: true`; `invalidRepeatRuns` вне credit **n**. `missing-port`: `afterEditPort: null`, `afterEditLiteral: "1"`.
3. **BASE-02.05:** `publication-timeout` (наблюдаемый `timedOut`); `unchanged-tick` с `tickRereadAfterMs: 250`; 6 live probes.
4. **Wall:** `--metadata-only` и `--retargeted-run=1` в [wall-time-series-isolated.mjs](./wall-time-series-isolated.mjs); серии обогащены `chromiumDockerInvocations` / интервалами; full 3× не переснимали.

**Не сделано на TESTS:** пересъёмка targeted run1 (мусорные контейнеры в `docker ps`).

---

## По BASE-ID (кратко)

| ID | Статус TESTS |
|---|---|
| BASE-01.01–03 | JSON контролей GREEN |
| BASE-02.01–04 | Без регрессий на новом control |
| BASE-02.05–06 | Пробы + credit-методика для IMPLEMENTATION |
| BASE-02.07 | run1 damaged → IMPLEMENTATION после чистого `docker ps` + `--retargeted-run=1` |
| BASE-03.01–02 | Без изменений |

**Стоп.** IMPLEMENTATION: 30 reps, retarget run1 при чистом docker.