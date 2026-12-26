---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ../0000-project.md
predecessor: ../0003-task-_-tree/0000-tree.md
created: 2026-12-26
updated: 2026-12-26
---

# 0034/0004. Провести правки через ProjectWorker

## Контракт

Только после [0003](../0003-task-_-tree/0000-tree.md) и архитектурного допуска [0031](../../0031-epic-_-workers/0000-workers.md). До изменения продукта провести PW-00 на фактических `createChannel`, `bootstrap`, `createWorkers`, `Catalog.open` и `createProject`. Если активная версия не проводит сценарий [WL-04](../../0031-epic-_-workers/0002-task-_-lifecycle/0100-tests.md#тест-кейсы), сначала вернуть стык владельцу 0031.

В 0200 добавить единственную точку композиции `src/application/project-worker.js`, загружаемую как модульный Worker. Для неё в `dev/architecture-import-boundaries.mjs` разрешить публичные `src/project/index.js`, `src/catalog/index.js`, `src/workers/index.js`. Использовать транспорт [0001](../../0031-epic-_-workers/0001-task-_-protocol/0000-protocol.md) и [жизненный цикл 0002](../../0031-epic-_-workers/0002-task-_-lifecycle/0000-lifecycle.md) без второго протокола, журнала или новой страницы. Выбор активной сессии здесь делает вызывающий на стенде 0031. Команды Workspace появятся в 0037.

### Кандидат и клиент

- До Scope — одноразовый bootstrap по [WRK-005](../../../docs/v2/modules/workers/protocol.md#wrk-005). `create` принимает {name}, открывает Catalog.base, создаёт Content и передаёт в open. `open` принимает Content. В обоих случаях готовить отдельный экземпляр Project **внутри ProjectWorker**, проверить весь кандидат и настоящий Catalog выбранного профиля в фоне, вернуть только R готового кандидата либо Fault. Отличие версии исходного файла допустимо. Вычислительный код из текста не запускать. Не поддерживать decode до 0039.
- Ровно один активный ProjectWorker. Кандидат не имеет прав действующей сессии. Дождаться явного решения клиента 0031. При отказе или отмене оставить прежний Scope и освобождать только ресурсы кандидата. При подтверждении переключить права, отозвать прежние каналы и вызвать release старого Scope, сохранить новый экземпляр. Старые ответы не применяются даже при том же P и r. Адресовать рабочий запрос получателю по его актуальной epoch.
- От клиента `read`, `children`, `findSection` — операции чтения. В payload поля [запроса](../0001-task-_-document/0000-document.md#контракт) кроме Scope, включая projectRevision. `apply` — изменение с payload `{change}`, operationId из Request. Scope у всех берётся из Header. Не принимать лишних полей, snapshot и операции зеркал с клиентского порта. Возвращать решение Project через Reply. Подтверждать команду по реальному применению у владельца, Ack на стороне клиента только после обработки ответа. До решения нельзя начать второе изменение на том же канале. Потеря Ack не повторяет эффект.
- Операция канала определяется принимающей стороной. Корректный Header с недопустимой нагрузкой даёт invalid-input, испорченный адрес не даёт права на действие. Полный Snapshot не отправлять клиенту. Большой вход open для стенда формировать в фоне. Сервисный доступ к готовому Content заменит Storage в 0039.

### Прямые получатели

В 0300 подключить [WRK-009](../../../docs/v2/modules/workers/roles.md#wrk-009) по отдельным портам к EditorWorker и AnalysisWorker. На каждом из этих портов ProjectWorker отправляет запросы изменения зеркала. Тестовые получатели валидируют фактическую публикацию, применяют её и возвращают Result с null либо Fault. Клиентское подтверждение Project и решение каждого зеркала наблюдаются раздельно. Действующий получатель не теряет принятого изменения при задержке другого.

| op | Payload и метки | Когда |
|---|---|---|
| `snapshot` | Точный Snapshot из Project. Свой новый operationId для каждой самостоятельной синхронизации | Первичная база после подключения и восстановление при разрыве |
| `change` | Полная нагрузка успеха Project.apply, без обёртки Result. Тот же operationId в Request и в нагрузке для каждого получателя | Ровно одно логическое изменение при changed=true. Нет публикации при ошибке, повторе или тождественном результате |

Каждая отдельная доставка имеет новый requestId, seq по каналу 0031. При транспортном повторе сохранять весь исходный Request. Получатель проверяет Scope и previous до применения. При несовпадении вернуть base-mismatch, не применять зависимое изменение. Project передаёт на этот порт один актуальный snapshot, до его подтверждения не отдаёт туда зависимые изменения. После восстановления продолжить с принятой базы без потери более новых правок. Не откатывать исправное зеркало другого адресата. Протокольный gap требует сверки и нового канала по 0031.

После потери ProjectWorker подтвердить worker-lost, прекращение отправок и отсутствие автоматического повтора. Ответ, не принятый до сбоя, не становится основанием обновить подтверждённый префикс у клиента. В этом эпике нет операции записи на носитель. Разбор её неизвестного исхода остаётся в 0039.

## Критерии приёмки

- [ ] C1. Один владелец, кандидат, отказ и переключение без чужого ответа, границы импортов. PW-01–04 и PA-02 в 0200.
- [ ] C2. Клиентский вход, порядок решений, повторы и отказ в доступе. PW-05–07 в 0200.
- [ ] C3. Прямые данные, восстановление, нагрузка и независимая проверка двух получателей. PW-08–12 в 0300.
- [ ] C4. Потеря владельца после изменения до принятия ответа. PW-13 в 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Подключить кандидата и команды клиента](./0200-worker.md)
- [ ] [0300. Доставить изменения и остановить потерянную сессию](./0300-mirrors.md)

## Проверка

До правок продукта написать и запустить [кейсы](./0100-tests.md#тест-кейсы). Все проверки [итоговой выборки](./0100-tests.md#итоговый-green) обязательны на корне и последнем шаге. Сопоставить исходы каждого варианта с принятой версией. Материалы корня хранить в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
