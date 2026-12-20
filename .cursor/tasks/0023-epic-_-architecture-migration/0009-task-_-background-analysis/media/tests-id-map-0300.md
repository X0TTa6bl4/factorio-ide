# 0300 — карта ID (TESTS rev.01)

| ID | Файл | Имя теста |
|---|---|---|
| (реестр) | `test/contract/analysis-graph.test.mjs` | реестр 0002 — analysis-graph.test.mjs в области network-panel |
| (контроль) | `test/contract/analysis-graph.test.mjs` | контроль заглушки — createAnalysisGraphPort бросает ANALYSIS_GRAPH_STUB_MARKER |
| BG-GRAPH.01 | `test/contract/analysis-graph.test.mjs` | BG-GRAPH.01 — провести через порт Analysis перестановки PUB-07 и перенос выхода с неизменным набором имён |
| BG-GRAPH.02 | `test/contract/analysis-graph.test.mjs` | BG-GRAPH.02 — переставить глобальных кандидатов с владельцем и без него, подтвердить rename блока |

Регрессия обязательного `test:select`: analysis-controller, analysis-recovery, publication-keys, publications, analysis-reuse, config-incremental.