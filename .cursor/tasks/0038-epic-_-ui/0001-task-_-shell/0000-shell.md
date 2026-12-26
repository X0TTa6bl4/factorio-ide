---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry, catalog
files: src, dev/architecture-import-boundaries.mjs, .cursor/docs/v2/modules/ui, ui/index.html, ui/README.md, ui/components, ui/scripts, ui/styles
tests: test/browser/smoke.test.mjs, test/unit/smoke.test.mjs, test/ui-component/ui/shell.test.mjs, test/fixtures/ui, ui/fixtures, ui/tests, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-ui.md
created: 2026-12-26
updated: 2026-12-27
---

# 0038/0001. Собрать оболочку и диалоги

## Контракт

Начать с [компонентов](../../../../ui/README.md), [диалога](../../../../ui/components/dialog.html), [showAppConfirm](../../../../ui/scripts/app-dialog.js) и [mountDetailsMenu](../../../../ui/scripts/details-menu.js). По [UI-001–002](../../../docs/v2/modules/ui/README.md#ui-001) и [UI-004–006](../../../docs/v2/modules/ui/editor.md#ui-004) собрать оболочку с областями заголовка, меню, основного содержимого и статуса. Выбор и подтверждение возвращают решение и идентификатор показанного запроса переданному обработчику. Только владелец команды может открыть проект, сменить сессию или начать запись.

Отдельно принять контракт выбора для [0039](../../0039-epic-_-storage/0000-storage.md). Для разных решений обеспечить открытие, явное подтверждение, отказ и закрытие без подтверждения, показ отказа команды и возврат к вводу. Конкретные действия Local и Drive проверяются на 0009 и 0010. Рабочие адреса до 0005 не менять.

Для UI-001 `createShell(container)` из `src/ui/index.js` привязывает один контейнер. Экземпляр предоставляет `mount(model, handlers)`, `update(publication)` и `dispose()`. Публикация с диалогом содержит `requestId`, заголовок, описание и варианты с уникальными `id`. Подтверждение и выбор вызывают `handlers.onChoice({requestId, choiceId})` один раз и ожидают `Promise<Result>`. Закрытие без выбора передаёт только `handlers.onCancel({requestId})`. Владелец возвращает отказ через Fault. Окно показывает причину и сохраняет ввод. Поздний ответ прежнего запроса не меняет следующий диалог с таким же заголовком.

В `choose` оболочка хранит выбор пользователя локально для текущего `requestId`. С момента выбора ровно один вариант отмечен визуально и доступен как выбранный для вспомогательных технологий. Пока обработчик не ответил, отметка сохраняется, изменить выбор или отправить его повторно нельзя. При отказе окно остаётся открытым, показывает причину и сохраняет отметку. Пользователь снова может выбрать другой вариант. При смене `requestId` прежняя отметка не переносится.

## Критерии приёмки

- [ ] C1. UH-01–03 проверяют доступность и независимость экземпляров. Шаг 0200.
- [ ] C2. UH-04–07 подтверждают единственность выбора и возврат фокуса. Шаг 0200.
- [ ] C3. UH-08–09 и UG-01 подтверждают изолированную раздачу и границы компонента. Шаг 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Смонтировать общие контролы и диалоги](./0200-shell.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
