---
type: task
status: done
priority: medium
workflow: STRICT
checks: cases, architecture, registry
files: src, dev/architecture-import-boundaries.mjs
tests: test/contract/workers/protocol.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs
parent: ../0000-workers.md
created: 2026-12-26
updated: 2026-12-27
---

# 0031/0001. Провести запрос, решение и подтверждение через порт

## Контракт

После [приёмки 0030](../../0030-epic-_-engine-devices/0000-engine-devices.md) на принятой версии. [WRK-005–008](../../../docs/v2/modules/workers/protocol.md) и [формы, ошибки и повтор](../../../docs/v2/architecture/terminology.md#arch-006). В `src/workers/index.js` открыть `createChannel({port,scope,epoch,operations,apply})` и `bootstrap(port,envelope)`. Первый вход создаёт привязанный к получателю канал, второй выполняет одноразовый обмен до появления Scope. Для канала передать допустимые операции данной стороны, их тип (изменение либо чтение), проверку формы и обработчик владельца, для отправителя — применение результата. Право изменения определяет принимающая сторона.

- `channel.request(envelope)` получает Request и возвращает Promise с Result из Reply. Ответ, Cancel и Ack повторяют Header назначения без operationId. После проверки корреляции вызвать apply один раз. Отправить Ack только после применения решения, включая явную ошибку. При потере Ack повтор Reply допускает повтор Ack без повторного применения. Пока изменение не решено, другое на том же канале даёт busy. Дубль текущего запроса присоединяется к его решению. До Ack владелец хранит вход и результат. Если до Ack поступила сырая копия изменения с тем же полным Header, но с другой нагрузкой или ошибкой её формы, у двух ответов нет отдельного адреса. Сохранить одно указание на конфликт и выдать один invalid-input только после подлинного Ack исходного решения. До него подлинный повтор получает исходное решение. Другой requestId при том же operationId и другой нагрузке либо локальный конфликт двух request отклонять немедленно. Ответ busy следующему изменению не должен лишать первое возможности повторного Ack.
- Неверная версия даёт unsupported-version, неверная структура или несовпадение вложенных меток — invalid-input. Чужой контекст и старый номер — stale, разрыв изменяющей последовательности — gap с запретом дальнейших изменений до сверки базы. При принятом Header возвращать Fault в Reply. Пакет с непригодным Header или постороннего канала отбрасывать без ответа. Некоррелированный Reply не снимает ожидание и не получает Ack.
- `seq` начинается с 1 на пару порт/lane. При замене чтений допустим пропуск снятого поколения. При транспортном повторе сохраняются requestId, seq и operationId. При разрыве нужна сверка состояния до нового канала. Двоичную нагрузку явно назначенной операции передавать через transfer с передачей владения получателю. Порты и управляющие буферы допустимы только при connect.
- В 0300 дополнить [политику 0028](../../0028-epic-_-catalog/0001-task-_-profile/0300-policy.md) корнем `src/workers`. Разрешены только собственные импорты без циклов. У Catalog и Engine прежние ограничения.

## Критерии приёмки

- [x] C1. Корреляция и закрытые DTO, bootstrap и владение. WP-01–05, WP-11–12 в 0200.
- [x] C2. Порядок применения, повтор и разрыв. WP-06–10 в 0200.
- [x] C3. Изоляция нового корня. WA-01, architecture и registry в 0300.

## План

- [x] [0100. TESTS — проверки всей задачи](./0100-tests.md)
- [x] [0200. Проверить порядок запросов и решений](./0200-protocol.md)
- [x] [0300. Закрепить изоляцию транспорта](./0300-policy.md)

## Проверка

Подготовить и запустить [все кейсы](./0100-tests.md#тест-кейсы) до изменения продукта. Принимать корень по [итоговой выборке](./0100-tests.md#обязательные-проверки-для-итогового-green). Сверить наблюдения каждого варианта с фактическим завершением. Доказательства корня в `media/0000/` по [правилам CLI](../../../scripts/README.md#доказательства).
