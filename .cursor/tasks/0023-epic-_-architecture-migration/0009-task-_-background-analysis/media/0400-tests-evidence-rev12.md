# 0400 — TESTS rev.12 (после Grok tests-11)

**Этап:** TESTS · **Основание:** [grok-0400-tests-11.md](./grok-0400-tests-11.md) · **Предшественник:** [0400-tests-evidence-rev11.md](./0400-tests-evidence-rev11.md)  
**`preview` / `save` не выполнялись.**

## 1. Закрытие grok-11

| Пункт | Статус | Реализация |
|---|---|---|
| Baseline B независимый oracle | **закрыт** | `cut0201-baseline.mjs` — `wire red_9`, diag `ok\|\|Код проверен`, hints probe `red_output`; без `baselineBFromSurfaces` в CUT-02.01 |
| Диагностика: mark без revision | **закрыт** | `contentMark` без `statusDatasetRevision`; сравнение DOM↔journal через `diagnosticsContentMarkPlain` |
| Пустой journal consumer | **закрыт** | `requireJournal: true` в `readRevisionUnity` для diagnostics/panel/index |
| Индекс: wire из textarea, map из journal | **закрыт** | `index.wire = textareaWire`; combinator/marks только из journal (не planner fallback) |
| Hints negative: red_output live DOM | **закрыт** | restore A → `readConsumerDomSnapshot` без повторного probe (меню не пересобирается) |
| Restore + journal | **закрыт** | `captureDomConsumerSnapshots` + `restoreDomConsumerFromSnapshot` восстанавливают slice журнала |
| T05b: bridge обязателен | **закрыт** | `analysis-topology-readiness.mjs`, `analysis-ready/harness.mjs`, `openConfigureRealWorker`, `topology-debounce-timing.mjs` |

Test-only flush при `__flConsumerObserve`: `__flFlushDiagnosticsObserve`, `__flFlushPanelObserve`, `__flFlushIndexObserve` + `graphKey` journal = bridge accepted.

## 2. Прогоны

| Область | Исход | Лог |
|---|---|---|
| Unit T03 + T05b | **11/11 PASS** | `test/unit/analysis-worker-surfaces.test.mjs` |
| Worker CUT-02 + T03×4 | **9/9 PASS** | [analysis-worker-0400-tests-rev12.log](./analysis-worker-0400-tests-rev12.log) |
| analysis-ready | **5/6** — BG-READY.01 RED (продукт, timeout `waitFreshAcceptedPublication`) | [analysis-ready-0400-tests-rev12.log](./analysis-ready-0400-tests-rev12.log) |

## 3. Diff (ключевое)

- `test/fixtures/analysis-worker/cut0201-baseline.mjs` (новый)
- `test/fixtures/analysis-worker/harness.mjs`, `consumer-surfaces-dom.mjs`, `consumer-surface-snapshots.mjs`
- `test/browser/analysis-topology-readiness.mjs`, `test/fixtures/analysis-ready/harness.mjs`
- `test/browser/performance/editor-timing/topology-debounce-timing.mjs`
- `test/unit/analysis-worker-surfaces.test.mjs`
- `pages/configure/page.js` — test-only journal flush + `bridgeGraphKey` первым в observe

**T03 TESTS:** готов к **grok-0400-tests-12**.