---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/application, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/networks.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-application.md
predecessor: ../0005-task-_-playback/0000-playback.md
created: 2026-12-26
updated: 2026-12-26
---

# 0037/0006. Подготовить окно сетей в фоне

## Контракт

После [0005](../0005-task-_-playback/0000-playback.md) реализовать фоновую проекцию по [UI-008–016](../../../docs/v2/modules/ui/networks.md#ui-008) и [WRK-012](../../../docs/v2/modules/workers/roles.md#wrk-012). На существующем прямом канале Analysis → Simulation до готовности согласовать привязанный к R, analysisId и schemeId статический порядок, имена, исходные адреса и подписи. Сохранить действующую закрытую форму load. Недопустимы новая встречная связь портов, пересылка полного индекса через страницу и собственная копия модели сетей в виджете. Перед принятием проверять наличие всего необходимого в одном поколении.

SimulationWorker обслуживает Query, начальный Full, последующие Delta и восстановительный Full. Выдаёт только окно, требуемых родителей и метки контекста, необходимые для подтверждения и переходов. Номер version возрастает по viewId независимо от тика и внутренней версии Simulation. Обновление только вклада при прежнем total не терять. Выдачу отладчика ограничить текущим запросом по действующим операциям состояния устройства и изменений. Допуск и переключение потока принадлежат Application. Устаревшее окно явно помечено, tick=null, без значений и разрешений на переход. При отсутствии первой схемы передавать отдельное пустое состояние.

В этой задаче проверяется производитель с независимым потребителем по [протоколу](../../../docs/v2/modules/ui/networks.md#ui-013). Настоящий виджет, DOM и полный P06 проверяются в 0038. Нельзя засчитывать стенд за пользовательский маршрут.

## Критерии приёмки

- [ ] C1. SN-01–07 доказывают исходный граф, независимый порядок, окно и значения. Шаг 0200.
- [ ] C2. SN-08–14 подтверждают Full, Delta, stale, ошибку и границу P06. Шаг 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Собрать проекцию в фоне](./0200-projection.md)
- [ ] [0300. Выдать согласованные версии окна](./0300-publish.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
