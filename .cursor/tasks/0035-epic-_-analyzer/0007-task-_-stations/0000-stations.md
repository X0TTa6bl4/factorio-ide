---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs, test/fixtures/analyzer-stations
tests: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/integration/analyzer/stations.test.mjs, test/fixtures/analyzer, test/fixtures/engine-events, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/engine-history, data/v1-control, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-analyzer.md
predecessor: ../0006-task-_-execution/0000-execution.md
created: 2026-12-26
updated: 2026-12-26
---

# 0035/0007. Проверить рабочие маршруты станций R41 и R146

## Контракт

Применить [Q29](../../0041-epic-_-acceptance/0000-acceptance.md#вопросы-владельцу) и [нагрузки V2](../../../docs/v2/testing/workloads.md#реальные-примеры). В 0100 отдельно зафиксировать проверяемый состав, явные подключения, модель расчёта и ожидаемые контрольные точки по исходным примерам. В 0200 подготовить полные документы V2 в `test/fixtures/analyzer-stations/`. Это результат шага с собственной ревизией. Никакой загрузки старого формата в продукт. Не менять контроли V1, не включать в них адаптацию. Не запускать старый JS.

- Использовать только tree в [R41](../../../../data/v1-control/rail-stations.f-logic-draft.json) и [R146](../../../../data/v1-control/rail-stations-dispatcher.f-logic-draft.json). Сверить с одноимёнными файлами в `1233dcb:data/examples/`, указать фактические отличия. Не считать копии из корня и вспомогательные поля дополнительными устройствами. Каждому устройству и служебному блоку назначить соответствие с точным источником configuration либо events. При переносе фиксировать изменения синтаксиса и вызовов по каждому типу.
- Сохранить названия и порядок разделов, локальность, роли устройств, цвета, направления, маски чтения, параметры, приоритеты, имена глобальных шин и причины отправок. Канонизировать ключи через действующий Catalog. Не создавать в events несуществующие сети. Перенести старые этапы StationSim в осмысленный порядок единственного main, считывая предыдущее состояние сетей. Инициализацию собственных полей перенести без чтения внешних владельцев из constructor. Рабочие порты указывать явно, вычисляемые обращения к устройствам заменить конечными ветвями по фактическим адресам, на входящие сообщения отвечать по message.from после проверки получателя.
- Проверить в [обоих маршрутах 0006](../0006-task-_-execution/0000-execution.md#контракт). Проект открыть и изменить через Project, собрать из Analysis. До первого запуска сверить схему с независимым перечнем. После первого запуска доказать маршрут по входным данным и решениям каждой роли. Не заменять сообщения непосредственной правкой счётчика. Back, повтор и новое открытие переданного документа выполнить здесь. Файловый round-trip, хранение, реальный интерфейс и сквозная приёмка остаются в 0039–0041.
- Если для сохранения роли требуется иная семантика, сначала [согласовать](../../../docs/v2/architecture/principles.md#arch-013) с владельцем. Отличающийся состав получает другой ID. До подтверждения привязок и траектории не считать R146 пройденным.

## Критерии приёмки

- [ ] C1. Точные роли, адреса и связи R41 и R146. AR-01, AR-04, AR-07 в 0200.
- [ ] C2. Базовый и дополненный R41, точные границы C/T. AR-02, AR-03 в 0200.
- [ ] C3. Рабочий маршрут R146 с балансом, контрольными точками, Back и повторным открытием. AR-05–07 в 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Адаптировать и проверить оба состава](./0200-stations.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
