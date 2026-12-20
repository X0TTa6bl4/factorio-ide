# 0400 — TESTS rev.01

**Этап:** TESTS (остановка до ревью Grok `grok-0400-tests-01.md`).  
**Предшественник:** [0300 closure](./grok-0300-implementation-01.md).

## Содержательные изменения

| Файл | Изменение |
|---|---|
| `test/integration/analysis-worker.test.mjs` | **CUT-02.01–03**, реестр, контроль заглушки; Chromium **без** fast-hooks |
| `test/integration/analysis-ready.test.mjs` | **BG-READY.01–02**, реестр, контроль заглушки; входы `/` и `/factorio-ide/pages/configure/` |
| `test/fixtures/analysis-worker/*` | хелперы реального Worker и единой ревизии |
| `test/fixtures/analysis-ready/*` | готовность, stale-ответ, debounce 1000/0 |
| `src/modules/analysis-editor-bridge/application/index.mjs` | Заглушка `ANALYSIS_EDITOR_BRIDGE_STUB_MARKER` |
| `dev/runner-test-registry.mjs` | `network-panel` + профиль `browser` для новых integration-файлов |

## Контракт probe (ожидается на IMPLEMENTATION)

`createAnalysisEditorBridge({ controller, host, graphPort, … })` на странице configure как `window.__analysisEditorBridge`:

| Метод | Назначение |
|---|---|
| `readAcceptedRevision()` / `readConsumerRevision()` | Принятая ревизия анализа |
| `readDiagnosticsRevision()` / `readPanelRevision()` / `readIndexRevision()` | Единый токен для потребителей (CUT-02.01) |
| `isGraphSettled()` / `isReady()` | Готовность без legacy `pendingRevision` |
| `deliverStaleForTest(envelope)` | Отклонение чужого ответа (BG-READY.01) |
| `readJournal()` | Режим debounce и корреляция запросов (BG-READY.02) |

## CLI — обязательный перечень

```sh
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs \
  --file test/integration/analysis-ready.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/integration/analysis-recovery.test.mjs \
  --file test/contract/analysis-graph.test.mjs \
  --file test/unit/editor/config-analysis-host.test.mjs \
  --file test/unit/editor/config-analysis-transfer.test.mjs \
  --file test/browser/background-project-analysis.test.mjs \
  --file test/browser/incremental-editor-paint.test.mjs \
  --file test/browser/combinator-run-index.test.mjs \
  --file test/browser/configure-page.test.mjs \
  --file test/browser/shared-run-cleanup.test.mjs
```

| Срез | Результат |
|---|---|
| Всего | **66** тестов в выборке |
| RED (ожидаемо) | **5** — CUT-02.01–03, BG-READY.01–02 (`bridgeInstalled` / `deliverStale` / `isReady`) |
| GREEN | реестр, контроль заглушки, регрессия controller/recovery/graph/host (кроме 2 ниже) |
| Регрессия browser | **2** FAIL в `incremental-editor-paint.test.mjs` (PAINT-04, fast Worker) — см. журнал |
| Итог выборки | **59/66** |
| Журнал | [analysis-editor-red-0400-tests.log](./analysis-editor-red-0400-tests.log) |

### Причины RED (кратко)

1. **Заглушка** `createAnalysisEditorBridge` — нет `window.__analysisEditorBridge` на странице.
2. **CUT-02** — нет единой ревизии потребителей через мост; legacy planner остаётся.
3. **BG-READY** — `deliverStaleForTest` / `isReady` / journal отсутствуют.

## Манифест — preview review 1

```sh
task=.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0400-editor-worker.md
python3 -B .cursor/scripts/test_manifest.py preview --task "$task" --review 1 \
  --include test/integration/analysis-worker.test.mjs \
  --include test/integration/analysis-ready.test.mjs \
  --include test/fixtures/analysis-worker \
  --include test/fixtures/analysis-ready \
  --include dev/runner-test-registry.mjs \
  --include src/modules/analysis-editor-bridge/application/index.mjs
```

| Поле | Значение |
|---|---|
| `sha256` preview | `2253274df56ee29edcd42fc21df17d0c5688d4f16c88c244b3807f028e14217d` |
| Файлов | 8 |
| `save` | После `grok-0400-tests-01.md` PASS |

Карта ID: [tests-id-map-0400.md](./tests-id-map-0400.md).

Коммит не выполнялся.