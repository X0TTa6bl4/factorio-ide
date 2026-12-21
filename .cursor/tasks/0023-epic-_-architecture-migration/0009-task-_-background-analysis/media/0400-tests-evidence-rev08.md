# 0400 — TESTS rev.08 (после Grok tests-07)

**Этап:** TESTS · **Основание:** [grok-0400-tests-07.md](./grok-0400-tests-07.md) (**T03**).  
**Предшественник:** [0400-tests-evidence-rev07b.md](./0400-tests-evidence-rev07b.md).  
**Остановка:** до Grok `grok-0400-tests-08.md`. **`preview` / `save` / `check` не выполнялись.**

## 1. Закрытие T03 (grok-07)

| Требование grok-07 / 0400 | Реализация | Доказательство |
|---|---|---|
| Диагностика: renderStatus/список, не `editor.revision` | `#document-state` / `#status-list` + `#diagnostics-list [data-notice]`; `appliedGraphKey` из журнала при `notifyTopologySync` | `consumer-apply-journal.mjs` `readDiagnosticsDom`; `harness.mjs` `assertConsumerRecord('диагностика',…)` |
| Подсказки: `editor.suggestions` путь → вариант/диапазон в меню | DOM caret-меню: `options[].value/text`, `activeValue`; не `#editor-status` | `probeCaretSuggestRevision` + journal `consumer:'hints'` |
| Индекс: wire + jumps по сети, constLine, badges; не `paint.builds` alone | `index.wire` из текста, `jumps` только для этой сети, `bindingFingerprint` | `readIndexDom`; assert wire ∈ panel networks |
| Панель: live-signals networks/jumps, не planner getter | `panel.networks`, `panel.jumps`, `networkFingerprint` | `readPanelDom` |
| Пустая запись потребителя = fail | `assertConsumerRecord` на пустой `appliedGraphKey` / контент | unit «пустая запись…» |
| Не getter `markConsumers` для доказательства | Сравнение `appliedGraphKey` журнала с `acceptedGraphKey`; getter только ловушка расхождения | `assertSurfacesAligned` |
| 4 негативных контроля unit | diag / panel / index / hints на GRAPH_A | `analysis-worker-surfaces.test.mjs` |
| Контрпример diag+hints=A, panel+index=B | Отдельный unit + Chromium `assertSurfacesAligned(counter)` | unit + `analysis-worker.test.mjs` T03 |
| Chromium раздельная чувствительность | Журнал `__flConsumerApplyJournal` 4 consumer; CUT-02.01 + T03 | log integration 6/6 |

**Журнал:** `installConsumerApplyJournal` — пассивный `MutationObserver` + обёртка `bridge.notifyTopologySync` (только запись `graphKey/sourceRevision` из sync, вызов прозрачен).

## 2. Прогоны

```sh
./dev/f-logic test:select --file test/unit/analysis-worker-surfaces.test.mjs
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs
./dev/f-logic test:select --file test/integration/analysis-ready.test.mjs
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs
docker run --rm ... node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

| Область | Исход | Лог |
|---|---|---|
| Unit T03/T05b | **10/10 PASS** | [analysis-worker-surfaces-unit-0400-tests-rev08.log](./analysis-worker-surfaces-unit-0400-tests-rev08.log) |
| CUT-02 + T03 Chromium | **6/6 PASS** | [analysis-worker-0400-tests-rev08.log](./analysis-worker-0400-tests-rev08.log) |
| BG-READY | **5/6** (01 RED) | [analysis-ready-0400-tests-rev08.log](./analysis-ready-0400-tests-rev08.log) |
| BG-01–05 | **2/5**, без SIGKILL | [background-project-analysis-0400-tests-rev08.log](./background-project-analysis-0400-tests-rev08.log) |
| Timing | **RED** | [topology-debounce-timing-rev08-run.log](./topology-debounce-timing-rev08-run.log) |

## 3. Самопроверка grok-07

- **Не `editor.revision`:** в `observableAnalysisRevisions` только `appliedGraphKey` журнала; чтение `#editor-status.dataset.revision` удалено из assert path.
- **Не две копии `planner.graphKey`:** panel/index DOM не читают `__topologyPlanner.current.graphKey`; `appliedGraphKey` берётся из последней записи журнала после `notifyTopologySync`.
- **Контрпример проходит в fail:** unit «grok-07: diag+hints A…»; Chromium T03 с `stale-graph-a` на diagnostics/hints.
- **CUT-02.01 GREEN** без `menu.dataset.revision`: integration log.
- **T05b не тронут:** `waitTopologyIdle` / `isTopologyIdleSnapshot` без изменений в rev08.

## 4. Diff путей (TESTS rev08)

- `test/fixtures/analysis-worker/consumer-apply-journal.mjs` — **новый**
- `test/fixtures/analysis-worker/harness.mjs` — T03 read/assert/probe
- `test/unit/analysis-worker-surfaces.test.mjs` — переписан под журнал/контент
- `test/integration/analysis-worker.test.mjs` — journal install + T03 Chromium

**Манифест (для управляющего):** к rev05 includes добавить  
`test/fixtures/analysis-worker/consumer-apply-journal.mjs`,  
`test/unit/analysis-worker-surfaces.test.mjs`,  
`test/browser/analysis-topology-readiness.mjs`.

## 5. Остаётся RED (продукт)

| ID | Причина |
|---|---|
| BG-READY.01 | нет свежей accepted после stale |
| BG-02–04 | `pendingTopology`, мост не ready — строгий T05b idle |
| timing | `topology-metrics-idle-timeout` |

**T03 на уровне TESTS:** закрыт для Grok tests-07. Gate: **`grok-0400-tests-08.md`**.