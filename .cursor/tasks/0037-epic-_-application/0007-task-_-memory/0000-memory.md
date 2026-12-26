---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, full, audit
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/application, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles, ui/fixtures/editor, ui/tests, test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/integration/application/networks.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/fixtures/analyzer, data/v1-control, test, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ../0000-application.md
predecessor: ../0006-task-_-networks/0000-networks.md
created: 2026-12-26
updated: 2026-12-26
---

# 0037/0007. Принять сессию в памяти до подключения носителей

## Контракт

До подключения носителей пройти [внутренние команды сессии](../0000-application.md#действующие-входы) на принятой общей версии 0001–0006. Проверить все документы, пути, parent, predecessor, checks, revision и testsRevision. Если исходники либо тесты общего модуля изменились, сначала повторить приёмку затронутых частей. Проверка не вносит исправлений в продукт и не закрывает 0037. Её результат отдельный [допуск потребителей](../0000-application.md#допуск-потребителей) к рабочим командам в памяти.

## Критерии приёмки

- [ ] C1. Общий Workspace, открытие, редактор, отмена, единая публикация и смена сессии приняты на реальных владельцах.
- [ ] C2. Команды симуляции, остановка и продолжение не теряют состояние. Отказ последнего шага и lost различаются.
- [ ] C3. Реальные Full и Delta, уведомления, версии и освобождение подтверждены. Для будущих носителей и страницы остаются явные проверки.

## Проверка

| Граница | Сценарии | Решающее наблюдение |
|---|---|---|
| C1 | [SW-00–09](../0001-task-_-workspace/0100-tests.md#тест-кейсы), [SD-00–10](../0002-task-_-documents/0100-tests.md#тест-кейсы) | Реальный отказ кандидата, сохранённый ввод, новая сессия, выбор без сброса |
| C1 | [SA-00–10](../0003-task-_-analysis/0100-tests.md#тест-кейсы) | Два срока до носителей, подлинная готовность и устаревание по каждой поверхности |
| C2 | [SS-00–10](../0004-task-_-simulation/0100-tests.md#тест-кейсы), [SY-00–11](../0005-task-_-playback/0100-tests.md#тест-кейсы) | Момент принятия шага, неизменность seed и истории, свободный канал при Pause и новая идентичность после Reset |
| C3 | [SN-00–14](../0006-task-_-networks/0100-tests.md#тест-кейсы), [GX-01](../0001-task-_-workspace/0100-tests.md#импорты), RUN-F4 | Ответ выдаёт действующее расширение SimulationWorker, правдоподобная подмена обнаруживается |

По [TST-008](../../../docs/v2/testing/acceptance.md#tst-008) последовательно выполнить suite, architecture, registry и full. В suite шесть файлов 0001–0006, 70 имён с шестью контролями, и все 42 файла [приёмки 0036](../../0036-epic-_-editor/0007-task-_-acceptance/0000-acceptance.md#проверка). В architecture полный файл с GX-01 и всеми прежними правилами. В registry RUN-F4 с реальным дочерним запуском. В full весь актуальный состав и политика покрытия.

```sh
./dev/f-logic --timeout 3600 test:select --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/application/networks.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
./dev/f-logic --timeout 3600 test:full
```

### Ручная проверка audit

1. C1. В одном реальном прогоне открыть F2, ввести изменение, удержать подтверждение, допечатать, перейти к порту и переключить раздел. По журналу сверить префикс, R, D и Scope. Удержать B, доставить A, B и повтор A. Отдельно отвергнуть устаревшее действие каждой поверхности. Отказ замены оставляет действующий прогон.
2. C2. Полностью повторить SY-01, SY-02 и гонку до и после commit. Проверить реальный Worker, команды и внутреннюю историю. На том же пути различить ERR 75 с последними данными 74, успешный Back к 74, следующий к 73 и неизвестный исход с обязательным Reset.
3. C3. Проследить K09–10 до подготовленного окна, включая восстановление. Повторить 20 циклов открытие → изменение → запуск с событиями → закрытие по [P07](../../../docs/v2/testing/performance.md#tst-005). После каждого сверить отсутствие активных портов, таймеров, подписок и гостевого Worker предыдущей сессии. Память и удержание истории оценивать на одинаковой фазе после прогрева, указывать недоступные данные. Разделить фактически проверенные вызовы Workspace и будущие UI и носители. Сопоставить состав запусков с назначением и независимым графом. Копия с повтором SS-01 вместо SS-02 не проходит.

Зафиксировать эти три исхода, точные версии, возможности команды, известные ограничения, журналы и наблюдения в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства). После независимого ревью передать архитектору для сверки допуска 0038 и 0039. Итоговое решение по всему эпику остаётся после 0010.
