# 0200 — IMPLEMENTATION rev.01

**Этап:** IMPLEMENTATION (остановка до ревью Grok `grok-0200-implementation-01.md`).  
**TESTS (frozen):** sha `2cc72730b69d44c1ad9aa71f40cc7779e89658ba1a7a2d3ab8e96e84d4a94ca3`, review 1, 9 файлов.

## Изменения продукта

| Файл | Изменение |
|---|---|
| `src/modules/analysis-recovery/application/index.mjs` | `createAnalysisRecoveryHost`: конверт A3, пересоздание Worker, `failRecovery` / `completeRecovery`, `deliverResult`, telemetry |
| `src/config-analysis-host.js` | A3: `productionMode`, `allowSyncOnMain`, явный sync при `worker: false`, без silent main fallback в production |

Минимальные правки фикстур (поведение тестов, не frozen prod): `worker-mock.mjs` (`kind: "result"` после spread), `harness.mjs` (`worker: null`).

## Поведение CUT-03

- **Сбой postMessage / Worker** — одно пересоздание на эпизод, `mainFallbackCount` 0, `completeRecovery` → `ready`.
- **Двойной `failRecovery`** — `unavailable`, `inputAvailable`, `recoveryLoopCount` 0.
- **Смена сессии / конверт** — отбрасывание чужих и испорченных полей; поздний A не меняет B.
- **`config-analysis-host`** — `productionMode: true` + нет Worker → `checkSection` → `analysis-unavailable`; без productionMode → локальный sync как раньше.

## CLI — обязательный перечень

```sh
./dev/f-logic test:select --file test/integration/analysis-recovery.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/unit/editor/config-analysis-host.test.mjs \
  --file test/unit/editor/config-analysis-transfer.test.mjs
```

| Поле | Значение |
|---|---|
| Итог | **43/43 GREEN** |
| CUT-03.01–03.03 | GREEN |
| Журнал | [analysis-recovery-green-0200-implementation.log](./analysis-recovery-green-0200-implementation.log) |

### Манифест prod (preview review 1, дополнение к frozen TESTS)

```sh
python3 -B .cursor/scripts/test_manifest.py preview --task 0200-worker-recovery.md --review 1 \
  --include src/modules/analysis-recovery/application/index.mjs \
  --include src/config-analysis-host.js
```

`sha256` preview: `56e3a06012e0694eb679edfc9455619026b0750a375855d4fba0e59c6e917f50`.

Коммит не выполнялся.

**Продолжение:** [0200-implementation-evidence-r02.md](./0200-implementation-evidence-r02.md) (manifest `check` rev.2, без правок frozen).