# 0200 — TESTS rev.01

**Этап:** TESTS (остановка до ревью Grok `grok-0200-tests-01.md`).  
**Предшественник:** [0100 TESTS/IMPLEMENTATION PASS](./grok-0100-implementation-01.md).

## Содержательные изменения

| Файл | Изменение |
|---|---|
| `test/integration/analysis-recovery.test.mjs` | **CUT-03.01–03.03**, реестр, контроль заглушки |
| `test/fixtures/analysis-recovery/*` | envelope, worker-mock, harness, expected |
| `src/modules/analysis-recovery/application/index.mjs` | Заглушка `ANALYSIS_RECOVERY_STUB_MARKER` |
| `test/unit/editor/config-analysis-host.test.mjs` | A3: нет автоматического main fallback; явный sync отдельно |
| `test/unit/editor/config-analysis-transfer.test.mjs` | A3: CUT-03 через recovery harness |
| `dev/runner-test-registry.mjs` | `test/integration/analysis-recovery.test.mjs` в `network-panel` |

## Контракт probe (ожидается на IMPLEMENTATION)

`createAnalysisRecoveryHost({ workerFactory, snapshotProvider, sessionId, productionMode, allowSyncOnMain })` — методы:

| Метод | Назначение |
|---|---|
| `requestInspect(envelope)` | Отправка inspect с конвертом A3 |
| `scheduleInspect({ revision, snapshot, profile })` | Планирование как у host |
| `completeRecovery(envelope)` | Подтверждение успешного ответа нового поколения |
| `failRecovery()` | Срыв до подтверждения |
| `deliverResult(message)` | Доставка ответа Worker (тесты) |
| `switchSession(sessionId)` | Смена сессии B |
| `readTelemetry()` | `status`, `recreateCount`, `mainFallbackCount`, `episodeCount`, `sessionId`, `publishedGraphKey`, `inputAvailable`, `recoveryLoopCount`, `pendingRequestCount`, `listenersAttached`, `acceptedInspectCount` |
| `dispose()` | Снятие слушателей и Worker |

## CLI — обязательный перечень

```sh
./dev/f-logic test:select --file test/integration/analysis-recovery.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/module/workspace.test.mjs \
  --file test/unit/editor/config-analysis-host.test.mjs \
  --file test/unit/editor/config-analysis-transfer.test.mjs
```

| Срез | Результат |
|---|---|
| Всего | **36/43 GREEN**, **7 FAIL** (ожидаемый RED) |
| RED | **CUT-03** (3 integration + 2 transfer + 2 host) |
| GREEN | реестр, контроль заглушки, analysis-controller (30), регрессия workspace/transfer/host |
| Журнал | [analysis-recovery-red-0200-tests.log](./analysis-recovery-red-0200-tests.log) |

### Причины RED (кратко)

1. **Заглушка** `createAnalysisRecoveryHost` — integration CUT-03.01–03.03 и unit transfer.
2. **Legacy host** — `productionMode` / `active` ещё не по A3: host-тесты CUT-03.02.

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0200-worker-recovery.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/integration/analysis-recovery.test.mjs \
  --include test/fixtures/analysis-recovery \
  --include test/unit/editor/config-analysis-host.test.mjs \
  --include test/unit/editor/config-analysis-transfer.test.mjs \
  --include dev/runner-test-registry.mjs \
  --include src/modules/analysis-recovery/application/index.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `2cc72730b69d44c1ad9aa71f40cc7779e89658ba1a7a2d3ab8e96e84d4a94ca3` |
| Файлов | 9 |
| `save` | После `grok-0200-tests-01.md` PASS |

Карта ID: [tests-id-map-0200.md](./tests-id-map-0200.md).

Коммит не выполнялся.

**Продолжение:** [0200-tests-evidence-r02.md](./0200-tests-evidence-r02.md) (манифест review 2, **0200-I01**).