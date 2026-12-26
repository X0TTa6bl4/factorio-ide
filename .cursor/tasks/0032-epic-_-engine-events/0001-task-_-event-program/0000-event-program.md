---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog, src/engine, src/application, src/workers, dev/architecture-import-boundaries.mjs
tests: test/module/engine/event-program.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/fixtures/workers, test/fixtures/engine-events, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, dev/browser-test-profile.mjs, dev/server.mjs, dev/versions.env, test/browser/playwright-test-setup.mjs
parent: ../0000-engine-events.md
created: 2026-12-26
updated: 2026-12-26
---

# 0032/0001. Проверить Program и привязки Event в Circuit

## Контракт

Сначала проверить [входы эпика](../0000-engine-events.md#цель-и-входы). Расширить существующие src/engine/circuit.js и src/engine/index.js единым описанием пятого типа, проверку [Program](../../../docs/v2/modules/engine/events.md) сосредоточить в src/engine/event-program.js. В [Engine.createCircuit](../../../docs/v2/modules/engine/circuit.md) принимать неизменяемую нормализованную пару Event и Program. Не разрешать имена по тексту и не запускать код. Исполнение требует executor. При его отсутствии для Circuit с Event возвращать not-ready до prepare. Обычные схемы запускаются как раньше.

В TESTS заменить только временные условия [DC-08](../../0030-epic-_-engine-devices/0003-task-_-decider/0100-tests.md) в test/contract/engine/decider.test.mjs. Вместо четырёх устройств ожидать пять. Собрать допустимый Event с Program, затем получить отказ запуска без порта. Проверку отсутствующего обязательного поля повторить для entry. Случай без Program недопустим. В 0003 добавить положительный проход того же устройства через реальный порт в EV-01. Не менять прежние проверки остальных четырёх типов.

## Критерии приёмки

- [ ] C1. Пять типов и закрытая форма, нет запуска при сборке или без executor. EP-01–EP-03, DC-08. Шаг 0200.
- [ ] C2. Идентичности, направления, адреса и регистрации обычных устройств. EP-04–EP-08. Шаг 0200.
- [ ] C3. Согласованная карта исходника и неизменяемое описание. EP-09–EP-10. Шаг 0200.

## План

- [ ] [0100. TESTS — сценарии и контроль стенда](./0100-tests.md)
- [ ] [0200. Проверить Program и привязки Event в Circuit](./0200-event-program.md)

## Проверка

До реализации написать и запустить [кейсы](./0100-tests.md#тест-кейсы). На итоговой версии выполнить [все четыре выборки](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить имена и фактические завершения по каждому варианту. Для корня сохранить подтверждения шагов и свои результаты в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
