---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/application, .cursor/docs/v2/modules/workers/protocol.md, ui/index.html, ui/components, ui/scripts, ui/styles
tests: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/playback.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-application.md
predecessor: ../0004-task-_-simulation/0000-simulation.md
created: 2026-12-26
updated: 2026-12-26
---

# 0037/0005. Согласовать Play и Pause с ручными командами

## Контракт

После [0004](../0004-task-_-simulation/0000-simulation.md) реализовать play() и pause() по [APP-011](../../../docs/v2/modules/application/runtime.md#app-011). Частоты редактора 1,2,4,10 тиков/с по [UI-14](../../../docs/v2/06-interface.md). Планирование принадлежит SimulationWorker. Одна очередь переходов, не зависит от rAF или частоты публикаций. При отставании нет пропуска вычисления, истории, сообщения и ошибки. Не создавать отдельный прогон на каждое возобновление.

- Через существующий канал передать play с {analysisId,rate}. Дождаться реальной готовности прогона и подтверждения начала цикла. Сам запрос завершается, не занимая полосу изменений на всё время Play. Следующие переходы последовательно выполняет этот же Worker. Получать текущее состояние чтением по последней принятой версии, на отдельной заменяемой полосе с одним ожидающим запросом. Долгое чтение уступает обработке управляющих команд. При отмене закрывать именно это поколение, не продолжать выдачу кадров после release. Старый ответ не возвращает playing и не меняет предыдущее решение владельца.
- Передать pause с {analysisId,reason} для user или edit. У пользователя не назначать следующего перехода, дождаться решения уже начатого. Для ввода дополнительно передать внутреннему шагу сигнал отмены до commit. У ручного пакета использовать [Cancel с полным Header](../../0032-epic-_-engine-events/0004-task-_-event-faults/0000-event-faults.md#контракт). Начавшийся commit завершить согласованно в старом schemeId и не запускать оставшиеся шаги. Отделить решение о паузе от подтверждения получения сигнала. Перед Reset и закрытием пройти тот же барьер остановки. Сбой до доказанного результата не обозначать паузой с известным состоянием.
- В pending и invalid закрыть допуск к продвижению. При восстановлении эквивалентной схемы сохранить целое состояние, включая ERR и обновлённый Source. Возобновление только отдельной командой. Не переносить поздние данные в новый прогон даже при равном tick.

## Критерии приёмки

- [ ] C1. SY-01–05 доказывают преемственность, порядок и незанятость канала Pause. Шаг 0200.
- [ ] C2. SY-06–11 доказывают точку фиксации, сохранённую ошибку и обработку потери. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Управлять циклом и границей commit](./0200-playback.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
