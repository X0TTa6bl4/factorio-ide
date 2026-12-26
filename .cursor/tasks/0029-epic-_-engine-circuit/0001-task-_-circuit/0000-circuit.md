---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, src/engine/circuit.js, dev/architecture-import-boundaries.mjs
tests: test/module/engine/circuit.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-engine-circuit.md
created: 2026-12-26
updated: 2026-12-26
---

# 0029/0001. Проверить Definition и собрать неизменяемую топологию

## Контракт

Требуется принятая версия [0028](../../0028-epic-_-catalog/0000-catalog.md) с обоими профилями. [ENG-001–002](../../../docs/v2/modules/engine/README.md#eng-001), [Circuit и поля устройств](../../../docs/v2/modules/engine/circuit.md), [граница 0029](../0000-engine-circuit.md#что-проверяем-сейчас). В `src/engine/circuit.js` реализовать синхронную сборку через именованный экспорт `prepareCircuit(definition, facts)` с Result и запросами топологии. Этот же путь использует Engine.createCircuit в 0003. Подготовить индексы разрешения ID и зависимостей по сети и каналу. Никаких вычислений, DOM, сетевых запросов, импорта Catalog или конструирования событий.

[Контрольная схема](../0000-engine-circuit.md#контрольная-схема) содержит две формы устройств. В рамках этой волны валидировать все их обязательные поля и закрытые формы. Остальные режимы реализуются по мере расширения общего описания. Не добавлять учебные типы, обходы валидации и отдельный движок для тестов.

## Критерии приёмки

- [x] C1. Целостный вход из 0028 и отказ до создания при несовпадении профиля, версии или ID. Проверки EC-01–EC-04, шаг 0200.
- [x] C2. Ссылки, порты, числа и режимы проверены по единой форме. Проверки EC-05–EC-09, шаг 0200.
- [x] C3. Доступ к неизменяемой топологии, связям и диапазонам. Проверки EC-10–EC-12, шаг 0200.

## План

- [x] [0100. TESTS — проверки и контроль входов](./0100-tests.md)
- [x] [0200. Проверить Definition и собрать неизменяемую топологию](./0200-circuit.md)

## Проверка

Написать и запустить все [кейсы этой задачи](./0100-tests.md#тест-кейсы) до реализации. Принять результат только на [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить каждый ID с фактическим результатом. Для корня использовать материалы `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
