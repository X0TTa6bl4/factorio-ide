---
type: task
status: in-progress
priority: medium
workflow: STRICT
checks: cases, regression, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-workers.md
predecessor: ../0004-task-_-simulation/0000-simulation.md
created: 2026-12-26
updated: 2026-12-27
---

# 0031/0005. Ограничить доступ к EventWorker

## Контракт

После [0004](../0004-task-_-simulation/0000-simulation.md) на принятой версии. [WRK-003](../../../docs/v2/modules/workers/README.md#wrk-003) и [EventPort](../../../docs/v2/modules/engine/events.md). В `src/application/event-port.js` предоставить синхронный `createEventPort({scope,channel,executionProfile}) → Result<EventPort>` для SimulationWorker. Здесь channel — выделенный, уже подтверждённый connect с epoch доверенного посредника. Для испытаний [профиль TST-006](../../../docs/v2/testing/performance.md#tst-006) задаёт `{constructorBudget:100000,stepBudget:100000,timeoutMs:1000}`. Каждое поле обязательно и имеет тип pos. Параметры задаёт доверенная сторона до prepare. В запросах и Program их нет. Эпик проверяет внешний срок и канал. Списание бюджета выполняется в 0032.

## Граница посредника

- В [стенде](../0000-workers.md#браузерный-стенд) открыть доверенный frame на втором loopback origin с отдельным динамическим портом и отдельным списком разрешённых ответов. Разделить также хосты приложения и посредника, например 127.0.0.1 и 127.0.0.2. В обоих режимах приложение, frame и Worker должны загрузиться с ожидаемых адресов. У frame и его DedicatedWorker один origin, отличный от origin приложения. В atomic не передавать через границу гостя управляющую ячейку. Ограничить в CSP родителя frame-src этим адресом. Для frame разрешить только родителя приложения, собственные скрипты и собственный Worker, запретить внешние соединения. Для atomic отдать встраиваемый документ и скрипт Worker с совместимой политикой COEP require-corp. Проверить фактические заголовки CSP самого Worker, разрешить загрузку только его собственных модулей, запретить произвольные соединения. В cooperative оставить разграничение адресов и источников в силе. Не раздавать на втором origin корень проекта, данные, страницы приложения или служебные файлы.
- При установлении одноразового канала указывать точный targetOrigin, проверять event.origin, event.source, ожидаемую попытку подключения и единственный переданный порт с обеих сторон frame. Проверяются origin и окно отправителя первоначального сообщения. После connect право обмена определяют фактически привязанный MessagePort и Header, а не поля origin или role в нагрузке. Порт данных создаётся на стороне SimulationWorker, второй конец передаётся посреднику при connect. Страница участвует только в установлении связи, без API команд гостю. У посредника — проверка полного Header и прав канала из [0001](../0001-task-_-protocol/0000-protocol.md), отдельный DedicatedWorker со стендовым инертным обработчиком и собственная проверка допустимых операций. Запретить доступ к Project, Drive, токенам, управляющим портам и SharedArrayBuffer. У гостя только предназначенная ему операция и данные. Успех авторизации нельзя задавать флагом в payload.
- Без подтверждённой изоляции вернуть event-isolation-unavailable до запуска. Обычная схема остаётся доступна. В 0031 тестовый клиент находится в роли SimulationWorker. Для WE использовать отдельные входы только в `test/fixtures/workers/` для этого клиента и инертного получателя. Оба конца подключены к рабочему транспорту и проверяющему посреднику. Запрещены загрузка тестового обработчика из продуктового кода и выбор тестового режима через DTO. При подключении исполнения в 0032 сохранить WE как независимую проверку транспорта, а реальный Program проверять отдельно. Обычному прогону 0004 запрещено создавать EventWorker. В [0032](../../0032-epic-_-engine-events/0000-engine-events.md#порядок-шага) к этим концам подключаются Engine и реальный изолированный исполнитель. Исполнение программ, доступ к сети и хранилищам из кода события, проверка исходного текста и публикация здесь не подтверждаются.
- Политика импортов разрешает event-port.js → workers/index.js. В 0032 при подключении реального исполнителя его владелец добавит разрешение simulation-worker.js → event-port.js. Посредник не импортирует Engine, Catalog или приложение страницы. Вызовов из Workers в Application нет.

## Передача операций

Позиционные вызовы возвращают Promise с Result. Каждый проходит как отдельный изменяющий Request с новым operationId. При транспортном повторе сохраняется исходный Header, operationId и нагрузка. Привязка к одному runId происходит при prepare, на пути восстановления от 0033 — при первой restore. Рабочий runId:uuid и seed:id назначает Engine. Turn содержит runId, общий для пакета UUID commandId, новый UUID stepId перехода и читаемый tick=t.

| Метод | payload | Успешное значение |
|---|---|---|
| prepare(runId,program,seed) | `{runId,program,seed}` | EventState[] |
| evaluate(turn,inputs) | `{turn,inputs}` | `Turn & {changes}` |
| commit(turn,newVersion) | `{turn,newVersion}` | null |
| discard(turn) | `{turn}` | null |
| restore(runId,version,states,inbox,init?) | `{runId,version,states,inbox,init?}` | null |
| close(runId) | `{runId}` | null |

Для первой restore на ещё не связанном порту обязателен init={program,seed} с типами как у prepare. На связанном порту init запрещён. Пропуск при первой привязке и повторная передача init в новой команде после привязки дают invalid-input. Подлинный дубль одной и той же операции получает тот же ответ без повторной привязки. В 0031 проверяется только доставка, в [0033](../../0033-epic-_-engine-history/0002-task-_-checkpoint/0000-checkpoint.md) — настоящая загрузка программы и состояния без конструктора.

На рабочем порту чужой runId или несогласованный Turn даёт stale, неизвестная операция и неверная структура — invalid-input. Чужой порт не даёт права на ответ. Проверять форму до передачи гостю. Подробную семантику записей и привязок проверяют владельцы 0032. Закрытие и смена проекта отзывают доступ и завершают EventWorker.

Внешний наблюдатель у доверенной стороны отсчитывает timeoutMs от отправки запроса готовому исполнителю независимо от кода гостя. Превышение срока evaluate даёт timeout, потеря исполнителя вне ожидаемого подтверждения — worker-lost. При недостоверном результате уже отправленного commit, discard либо restore вернуть outcome-unknown. Во всех трёх случаях retryable=false, отозвать порт, известить о lost и не повторять команду до явного Reset. Потеря транспортного Ack после достоверного ответа commit, discard или restore не меняет принятое решение. Фиксация тика — [ответственность Engine](../../../docs/v2/modules/engine/events.md#eng-014).

## Критерии приёмки

- [ ] C1. Подключение разрешено только с действительным портом и профилем. WE-01, 04–06, WA-03 в 0200.
- [ ] C2. Прямой и обратный обмен шести операций, привязка и повтор. WE-02–03, 07 в 0200.
- [ ] C3. Различение неясного исхода и потери Ack, освобождение и Reset. WE-08–10 в 0200.

## План

- [ ] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [ ] [0200. Проверить вход и обеспечить отзыв выделенного порта](./0200-event-port.md)

## Проверка

Подготовить и запустить [все кейсы](./0100-tests.md#тест-кейсы) до изменения продукта. Принимать корень по [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить наблюдения каждого варианта с фактическим завершением. Доказательства корня в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
