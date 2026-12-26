---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, src/catalog/index.js, dev/architecture-import-boundaries.mjs
tests: test/contract/catalog/search.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-catalog.md
predecessor: ../0002-task-_-channels/0000-channels.md
created: 2026-12-26
updated: 2026-12-26
---

# 0028/0003. Подключить публичный Catalog и поиск по игровым группам

## Контракт

Требуется [результат предыдущей задачи](../0002-task-_-channels/0000-channels.md) на принятой версии. [CAT-003](../../../docs/v2/modules/catalog/README.md#cat-003) и [порядок выдачи](../0000-catalog.md#поиск). Реализовать публичный вход `src/catalog/index.js` с именованным экспортом Catalog. Подключить реальные реализации 0001 и 0002. Сделать доступными все запросы договора и добавить groups и search. Тесты обращаются только к публичному API. load(path) возвращает Promise с разобранным JSON из текущего проекта. Для отрицательных проверок использовать копии.

На странице отрисовывается только запрошенная часть. Сам поиск, общий обход и подготовка индексов в приложении принадлежат фоновому владельцу. UI, текстовый синтаксис и Worker не входят в задачу.

## Критерии приёмки

- [x] C1. Рабочий вход и общая допустимость. Проверки CS-01–CS-03, шаг 0200.
- [x] C2. Детерминированные результаты поиска и пагинации. Проверки CS-04–CS-07, шаг 0200.
- [x] C3. Группы, границы параметров и целостность выдачи. Проверки CS-08–CS-10, шаг 0200.

## План

- [x] [0100. TESTS — проверки и контроль входов](./0100-tests.md)
- [x] [0200. Подключить публичный Catalog и поиск по игровым группам](./0200-search.md)

## Проверка

Написать и запустить все [кейсы этой задачи](./0100-tests.md#тест-кейсы) до реализации. Принять результат только на [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить каждый ID с фактическим результатом. Для корня использовать материалы `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
