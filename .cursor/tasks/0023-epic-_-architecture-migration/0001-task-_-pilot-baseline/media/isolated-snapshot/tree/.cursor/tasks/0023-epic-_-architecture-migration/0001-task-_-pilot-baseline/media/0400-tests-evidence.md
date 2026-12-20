# 0400 — TESTS: доказательства BASE-02.02, BASE-02.03, BASE-02.05 (rev.03 после grok-0400-tests-02)

**Этап:** TESTS only. **Снимок:** `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`.

## Закрытие блокеров 0400-T01, T03 (rev.03)

| ID | Исправление |
|---|---|
| **T01** | Полный `domMutations` без `slice` и потолка 200; `domMutationCount === domMutations.length`; `validateScaleJournal` / audit отвергают расхождение и `domMutationsTruncated`; RED `detectsTruncatedDomMutations` |
| **T03** | `composition` обязателен в `validateTenByTenJournal`; `measureTenByTen` передаёт `composition` в credit; RED `detectsMissingCompositionCredit` без `composition` |

Бэкап: `baseline-performance-protocol-control.pre-0400-tests-03.json`.

**Control переснят** 2026-12-20T01:05:21.202Z, `runContext: isolated-snapshot/tree`, sha256 `820cad78395d54f0f965a6cf9e32f05269a315f09a38646106244f117bb2cb88`. Scale: `domMutationCount` = `domMutations.length` = **57058** (полный журнал в JSON).

---

## BASE-02.02 / 02.03 / 02.05

Без изменения смысла rev.02; уточнения:

- **02.02:** credit ten-by-ten всегда с `composition` 10/10.
- **02.03:** полный DOM-журнал observer, счётчик совпадает с массивом.
- **02.05:** шесть invalid-проб без изменений (unchanged-tick `0→0`, `stepAttempted: true`).

---

## Прогоны

```sh
docker run … -e BASELINE_ISOLATED_COPY=1 -e BASELINE_CONTROL_MODE=1 … baseline-performance-protocol.mjs
node …/verify-ui-controls-control.mjs   # uiControlsGreen + redOk (11 tamper)
node …/baseline-protocol-verify.mjs     # controlPass, legacyIssues: 9
```

**Факт rev.03:** `uiControlsGreen: true`, `redOk: true`, `controlPass: true`.

---

## Хеши (rev.03)

| Файл | sha256 |
|---|---|
| `baseline-performance-protocol.mjs` | `423dadaa3d98fd2d00944ca454ebe58b4511bfa7b9257441b70cd624f5c072a6` |
| `baseline-protocol-validation.mjs` | `2ddabf4b603e8240ddcdeb906ced2a6457aa8a299c3c24274c55353369fc07fc` |
| `verify-ui-controls-control.mjs` | `6af22e65b26742e1701f655045a0cd9242275793579411df2dc522607ac5d8d8` |
| `verify-ui-controls-control.json` | `a35c702ac681ade173690ce71100236c593fa3ce47d52821e3e1009045a170c4` |
| `baseline-protocol-verify.json` | `a70d5058506452241279aee17b88e2d193ccbbccd331e0bcd5df9252227237c1` |

**Стоп** — ревью Grok: `media/grok-0400-tests-03.md` (03/10).