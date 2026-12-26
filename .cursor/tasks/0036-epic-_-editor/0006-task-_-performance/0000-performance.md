---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog, timing
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/project/contract.md, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles, ui/README.md
tests: test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/performance/editor/series.test.mjs, test/fixtures/editor, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-editor.md
predecessor: ../0005-task-_-browser/0000-browser.md
created: 2026-12-26
updated: 2026-12-26
---

# 0036/0006. Проверить длинную серию ввода и отмену

## Контракт

После [полной браузерной проверки](../0005-task-_-browser/0000-browser.md) пройти C01–07 по [K14](../../../docs/v2/testing/cases.md) и [структурным бюджетам TST-005](../../../docs/v2/testing/performance.md#tst-005). Проверить работу реального обработчика с длинной серией, последней позицией и двумя режимами отмены. Считать фактические чтения, копии, передачи и изменения DOM. На точном входе выполнить отдельные временные серии P02 и P05. Синтетический проход 0031 и измерения Analyzer без поля не заменяют эти результаты.

До оптимизации сохранить исходную серию и наблюдения, зафиксировать ревизию через CLI. Если работа уже укладывается в структурный бюджет, не вводить без замеров виртуализацию строк или другие механизмы. При нарушении устранить причину внутри принятой границы. Временные ориентиры не превращать в обязательные пороги без утверждённой калибровки. Итог на корректных полных вариантах обязателен даже при отсутствии сравнимой истории. Повторить с приложением на рабочем адресе в 0038 и итоговой приёмке.

## Критерии приёмки

- [ ] C1. Настоящий ввод и сохранённая последовательность на обеих длинах, локальные и полные ответы, отсутствие лишней работы. EO-01–06 в 0200.
- [ ] C2. Ограниченная очередь и реально прекращённые вычисления в каждом режиме. EO-07–10 в 0200.
- [ ] C3. Воспроизводимые P02 и P05, тождественные входы и сырые результаты. EZ-01, EZ-02 в 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Подтвердить объём работы и полноту ввода](./0200-series.md)
- [ ] [0300. Измерить задержки на тех же данных](./0300-timing.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
