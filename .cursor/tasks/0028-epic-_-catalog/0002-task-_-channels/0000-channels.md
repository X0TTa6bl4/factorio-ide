---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src/catalog/profile.js, src/catalog/channels.js, dev/architecture-import-boundaries.mjs
tests: test/module/catalog/channels.test.mjs, test/module/catalog/profile.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-catalog.md
predecessor: ../0001-task-_-profile/0000-profile.md
created: 2026-12-26
updated: 2026-12-26
---

# 0028/0002. Проверить допустимость сигнала и передать Facts

## Контракт

Требуется [результат предыдущей задачи](../0001-task-_-profile/0000-profile.md) на принятой версии. [CAT-004–005](../../../docs/v2/modules/catalog/README.md#cat-004), [решение о каналах](../0000-catalog.md#допуск-канала). На проверенном экземпляре 0001 реализовать в `src/catalog/channels.js` общие для 0003 операции supportsQuality, getQualities, validateSignal и getEngineData. Для тестов модуля использовать локальный именованный экспорт `channels(profile)` с экземпляром из 0001. Он синхронно возвращает объект четырёх методов. Не добавлять поля в Entry и не делать повторную загрузку данных.

Каждая операция возвращает Result. Форма [Grade и Facts](../../../docs/v2/modules/project/contract.md) обязательна. Проверять структуру Channel до проверки существования и роли записи, затем доступность качества. Недопустимое значение не превращать в предмет. Проверку текстовых ссылок выполняет Analyzer в 0035.

## Критерии приёмки

- [x] C1. Качества профиля и корректная форма DTO. Проверки CC-01–CC-03, шаг 0200.
- [x] C2. Состав каналов согласован с проверенным снимком. Проверки CC-04–CC-06, шаг 0200.
- [x] C3. Facts сохраняют все доступные факты без утечек и подмен. Проверки CC-07–CC-08, шаг 0200.

## План

- [x] [0100. TESTS — проверки и контроль входов](./0100-tests.md)
- [x] [0200. Проверить допустимость сигнала и передать Facts](./0200-channels.md)

## Проверка

Написать и запустить все [кейсы этой задачи](./0100-tests.md#тест-кейсы) до реализации. Принять результат только на [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить каждый ID с фактическим результатом. Для корня использовать материалы `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
