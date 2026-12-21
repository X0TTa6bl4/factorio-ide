# 0400 — TESTS rev.11 (после Grok tests-10, доп. цикл)

**Этап:** TESTS · **Основание:** [grok-0400-tests-10.md](./grok-0400-tests-10.md) · **Предшественник:** [0400-tests-evidence-rev10.md](./0400-tests-evidence-rev10.md)  
**`preview` / `save` не выполнялись.**

## 1. Test-only наблюдение (`__flConsumerObserve`)

| Точка | Файл | Запись в `__flConsumerApplyJournal` |
|---|---|---|
| `renderStatus` | `page.js` | diagnostics: kind, itemsFingerprint, documentState, **statusDatasetRevision** |
| `renderSignals` | `page.js` | panel: networkFingerprint |
| `syncSchemePaintOptions` / `visibleIndexMarks` | `page.js` | index: marksFingerprint, combinatorFingerprint (activeCombinatorIndex) |
| `suggest` + caret `render` | `page.js`, `caret-complete.js` | hints: options + domOptionsFingerprint |

Флаг включается в `openConfigureRealWorker` initScript; без `__flConsumerObserve === true` поведение страницы не меняется. graphKey в журнале берётся из `topologyPlanner.current.graphKey` при опережении bridge.

## 2. T03 rev11 (закрытие grok-10)

- **CUT-02.01:** `readRevisionUnity` всегда строит/применяет `baselineB`; hints обязаны содержать сеть B; диагностика по `renderStatus` journal + `domDiagnosticsMark` (не только `editor.revision`); индекс — journal + topology combinator fallback.
- **Негатив hints:** DOM после restore, без подстановки composite fingerprint.
- **Контрпример panel B + hints/diag A:** падает на `domDiagnosticsMark` / `подсказки: нет сети B` / устаревшая сеть.

## 3. Прогоны

| Область | Исход | Лог |
|---|---|---|
| Unit + T05b | **10/10 PASS** | [analysis-worker-surfaces-unit-0400-tests-rev11.log](./analysis-worker-surfaces-unit-0400-tests-rev11.log) |
| Worker CUT-02 + T03 ×4 | **9/9 PASS** | [analysis-worker-0400-tests-rev11.log](./analysis-worker-0400-tests-rev11.log) |
| analysis-ready (вместе) | 14/15 — BG-READY.01 RED (продукт) | тот же worker+log |
| Timing | см. лог | [topology-debounce-timing-rev11-run.log](./topology-debounce-timing-rev11-run.log) |

**T05b:** без изменений.

## 4. Diff

- `pages/configure/page.js`, `pages/caret-complete.js` — test-only journal (dedupe, cap 240)
- `test/fixtures/analysis-worker/*` — journal oracle, baseline B, negatives DOM
- `test/unit/analysis-worker-surfaces.test.mjs`, `test/integration/analysis-worker.test.mjs`

**T03 TESTS:** готов к **grok-0400-tests-11**.