# 0400 — карта ID (TESTS rev.01)

| ID | Файл | Имя теста |
|---|---|---|
| (реестр) | `test/integration/analysis-worker.test.mjs` | реестр 0002 — analysis-worker.test.mjs в области network-panel |
| (контроль) | `test/integration/analysis-worker.test.mjs` | контроль заглушки — createAnalysisEditorBridge бросает ANALYSIS_EDITOR_BRIDGE_STUB_MARKER |
| CUT-02.01 | `test/integration/analysis-worker.test.mjs` | CUT-02.01 — Chromium без fast изменить реальный порт; Worker, ID и единая ревизия |
| CUT-02.02 | `test/integration/analysis-worker.test.mjs` | CUT-02.02 — незавершённый порт: связь сохранена до валидной правки |
| CUT-02.03 | `test/integration/analysis-worker.test.mjs` | CUT-02.03 — две быстрые правки с Worker: PAINT-04 не откатывает свежую ревизию |
| (реестр) | `test/integration/analysis-ready.test.mjs` | реестр 0002 — analysis-ready.test.mjs в области network-panel |
| (контроль) | `test/integration/analysis-ready.test.mjs` | контроль заглушки — createAnalysisEditorBridge бросает ANALYSIS_EDITOR_BRIDGE_STUB_MARKER |
| BG-READY.01 | `test/integration/analysis-ready.test.mjs` | BG-READY.01 — открыть / и configure, старый ответ не завершает ожидание |
| BG-READY.02 | `test/integration/analysis-ready.test.mjs` | BG-READY.02 — debounce 1000 и 0 мс: режимы различены, не planner recalc |

Регрессия обязательного `test:select`: controller, recovery, graph, host/transfer, browser BG/PAINT/configure/shared-run.