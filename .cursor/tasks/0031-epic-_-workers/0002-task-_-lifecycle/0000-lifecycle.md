---
type: task
status: planned
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-workers.md
predecessor: ../0001-task-_-protocol/0000-protocol.md
created: 2026-12-26
updated: 2026-12-26
---

# 0031/0002. Подключать, восстанавливать и освобождать роли сессии

## Контракт

После [0001](../0001-task-_-protocol/0000-protocol.md) на принятой версии. [WRK-001–004](../../../docs/v2/modules/workers/README.md) и [WRK-009–015](../../../docs/v2/modules/workers/roles.md). В публичном входе Workers добавить `createWorkers({start,recover,onFault})` с локальными функциями запуска роли, получения подтверждённой базы у владельца и извещения об отказе. Функции и ссылки на владельцев через postMessage не передаются. Менеджер экземпляров не хранит дерево, тексты, версию записи и значения схемы.

- `acquire(role,Scope)` лениво даёт один экземпляр ProjectWorker, EditorWorker, AnalysisWorker либо SimulationWorker и ответ `{role,epoch,mode}`. На одновременные обращения к той же роли и Scope — один запуск. Повторное открытие даже того же projectId требует нового sessionId. Отдельный EventWorker доступен исключительно по выделенному пути 0005. До запуска проверить Worker и возможность общей памяти. Без Worker — unsupported-browser, без crossOriginIsolated либо рабочей общей ячейки — cooperative.
- `connect(role,peer,port)` передаёт конец MessageChannel ровно один раз и подтверждает готовность только после подключения адресата. Доступ Application ограничен четырьмя ролями. Направления данных между ними — Project → Editor и Analysis, Analysis → Editor и Simulation. Обратные ответы идут по тому же порту. Переход готового документа к адаптеру Drive проверять только на выходе Project. Запрещённое направление даёт invalid-input до transfer. Для запросов использовать [канал 0001](../0001-task-_-protocol/0000-protocol.md), включая проверку epoch получателя. Успехи connect и release — Result с null.
- До смены сессии клиент использует bootstrap на выделенном порту ProjectWorker. Сохранить активный Scope при отказе или явном отклонении кандидата. Только подтверждение вызывающим разрешает принять новый Scope и вызвать `release(oldScope)`. Release немедленно отзывает право старого ответа на применение, освобождает каналы и подписки, завершает ожидания и подтверждает очистку. Не прерывать нового владельца при позднем release старого.
- При отказе Editor либо Analysis — один новый экземпляр и новые прямые порты. Предыдущие ответы и снимки отсекаются. Через recover запросить у владельца восстановление конкретной базы. Editor получает также ожидающий ввод сверх подтверждённого префикса. Analysis повторяет один актуальный запрос. Эпизод завершается успешным подтверждением восстановления и актуального результата. Второй отказ до него — явный worker-lost через onFault, без цикла. Потеря Project блокирует подтверждения и синхронизацию, вызывает уведомление и сохраняет локальный ввод. При неясном исходе начатой записи — outcome-unknown. Путь потери Simulation и Event проверяется в 0004–0005.

## Критерии приёмки

- [ ] C1. Запуск, разрешённые каналы и отсутствие Worker. WL-01–03 и 06 в 0200.
- [ ] C2. Изоляция кандидата, смена сессии и освобождение. WL-04–05 в 0200, WL-11 в 0300.
- [ ] C3. Восстановление, остановка при потере Project и разрыве базы. WL-07–10 в 0300.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Связать роли и освобождать сессию](./0200-lifecycle.md)
- [ ] [0300. Ограничить восстановление и остановить неподтверждённые операции](./0300-recovery.md)

## Проверка

Подготовить и запустить [все кейсы](./0100-tests.md#тест-кейсы) до изменения продукта. Принимать корень по [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить наблюдения каждого варианта с фактическим завершением. Доказательства корня в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
