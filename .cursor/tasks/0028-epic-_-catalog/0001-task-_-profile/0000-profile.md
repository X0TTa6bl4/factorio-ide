---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, architecture, registry
files: src/catalog/profile.js, dev/architecture-import-boundaries.mjs
tests: test/module/catalog/profile.test.mjs, data/signal-catalog/2.1.24, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-catalog.md
created: 2026-12-26
updated: 2026-12-26
---

# 0028/0001. Открыть один профиль и построить проверенные индексы

## Контракт

Вход — подготовленные данные проекта. Предварительная генерация не требуется. [CAT-001–002](../../../docs/v2/modules/catalog/README.md#cat-001) и [решения 0028](../0000-catalog.md#данные-и-границы). Реализовать загрузку и индексацию одного профиля в `src/catalog/profile.js`. До 0003 это локальный именованный экспорт `openProfile(profile, load)`. Он асинхронно возвращает Result с profile, version, get, getByKey, getById, has и getLabel. Далее Catalog.open использует тот же путь. Никакого чтения второго профиля или зависимости от DOM.

`load(path)` читает подготовленный JSON. В тесте адаптер возвращает Promise с разобранным JSON, читает реальные файлы проекта и запоминает запросы. При проверке отказа он изменяет одно поле копии либо отклоняет чтение. Публиковать экземпляр только после проверки всех записей, включая последнюю. Передать следующей задаче доступ к проверенным данным и признаку channel внутри модуля, сохранив публичный Entry закрытым.

## Критерии приёмки

- [x] C1. Целостная загрузка без чужого профиля и частичной выдачи. Проверки CP-01–CP-03, шаг 0200.
- [x] C2. Отдельные ключи, поиск по идентичности и независимость чтения. Проверки CP-04–CP-06, шаг 0200.
- [x] C3. Свойства, уровень локализации и исправность индексов. Проверки CP-07–CP-10, шаг 0200.
- [x] C4. Проверка на реальных исходниках отличает допустимый граф от пустого, неполного и запрещённого. CA-01–CA-04 и RUN-F4, шаг 0300.

## План

- [x] [0100. TESTS — проверки и контроль входов](./0100-tests.md)
- [x] [0200. Открыть один профиль и построить проверенные индексы](./0200-profile.md)
- [x] [0300. Подключить политику импортов и проверить реальный состав](./0300-policy.md)

## Проверка

Написать и запустить все [кейсы этой задачи](./0100-tests.md#тест-кейсы) до реализации. Принять результат только на [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить каждый ID с фактическим результатом. Для корня использовать материалы `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
