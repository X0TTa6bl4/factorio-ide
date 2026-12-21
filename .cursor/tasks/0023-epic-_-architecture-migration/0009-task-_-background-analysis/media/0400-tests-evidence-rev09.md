# 0400 — TESTS rev.09 (после Grok tests-08)

**Этап:** TESTS · **Основание:** [grok-0400-tests-08.md](./grok-0400-tests-08.md) (**T03** ложный журнал).  
**Предшественник:** [0400-tests-evidence-rev08.md](./0400-tests-evidence-rev08.md).  
**Остановка:** до Grok `grok-0400-tests-09.md`. **`preview` / `save` не выполнялись.**

## 1. T03 rev09 — убран ложный журнал

| Было (rev08) | Стало (rev09) |
|---|---|
| `consumer-apply-journal.mjs` + `notifyTopologySync` + `MutationObserver` штамповал один `graphKey` на 4 потребителей | **Удалено** (`consumer-apply-journal.mjs` deleted) |
| `assertSurfacesAligned` по `appliedGraphKey` журнала | **Контентные oracle** + `expectedWire` из текста + `acceptedGraphKey.includes(wire)` + перекрёстные panel/index/hints/diagnostics |
| Chromium T03: `journal.length` + подмена объекта | **4 integration-теста** с `tamper*DomStale` на живом DOM после GREEN B |

**DOM-снимок:** `consumer-surfaces-dom.mjs` → `readConsumerDomSnapshot()` в `page.evaluate` (без побочных эффектов).

## 2. Самопроверка grok-08

- Нет общего `graphKey` на четырёх потребителей через observer/sync.
- Диагностика: `items`/`kind`/`binding`/`summary`; отказ при `red_1` в item при wire `red_9`.
- Панель: `networks`/`jumps`; wire должен присутствовать в panel и в accepted.
- Индекс: `wire` + `jumps` + `badges`; jump[0] = panel jump для wire; badge≠jump ловит stale badge.
- Подсказки: `options`/`activeValue`, обязательны `signal_clock` в options и activeValue.
- **Chromium 4× negative DOM:** панель `data-network`, diagnostics list inject, index fake badge, hints option values (меню остаётся открытым).
- **T05b:** без изменений.

## 3. Прогоны

| Область | Исход | Лог |
|---|---|---|
| Unit | **9/9 PASS** | [analysis-worker-surfaces-unit-0400-tests-rev09.log](./analysis-worker-surfaces-unit-0400-tests-rev09.log) |
| Worker + T03 chromium ×4 | **9/9 PASS** | [analysis-worker-0400-tests-rev09.log](./analysis-worker-0400-tests-rev09.log) |
| BG-READY | 5/6 (01 RED) | [analysis-ready-0400-tests-rev09.log](./analysis-ready-0400-tests-rev09.log) |
| BG-01–05 | 2/5, no SIGKILL | [background-project-analysis-0400-tests-rev09.log](./background-project-analysis-0400-tests-rev09.log) |
| Timing | RED | [topology-debounce-timing-rev09-run.log](./topology-debounce-timing-rev09-run.log) |

## 4. Diff (TESTS rev09)

- `test/fixtures/analysis-worker/consumer-apply-journal.mjs` — **удалён**
- `test/fixtures/analysis-worker/consumer-surfaces-dom.mjs` — **новый**
- `test/fixtures/analysis-worker/harness.mjs` — assert/read/tamper/chromium helpers
- `test/unit/analysis-worker-surfaces.test.mjs`
- `test/integration/analysis-worker.test.mjs` — 4 chromium negative, без journal test

**Манифест:** заменить `consumer-apply-journal.mjs` на `consumer-surfaces-dom.mjs` в includes.

## 5. RED (продукт)

BG-READY.01, BG-02–04, timing — без изменений от rev08 (не T03).

**T03 TESTS:** готов к **grok-0400-tests-09**.