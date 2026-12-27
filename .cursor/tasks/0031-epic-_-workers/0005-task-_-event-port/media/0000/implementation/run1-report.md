# 0031/0005. Проверка EventPort после допуска TESTS

Версия задачи `1dccf738d3b1b0238f4f51f5f7335b8b860dbad04df3bea83d5df8cdd777d1e7`, версия 0200 `05283e0469d031ff019641b3076936b48b48eae875f280cf92af0fce954104b7`. Исполнитель Codex Astra продолжил задачу после трёх отказов Composer. В 0200 добавлены точка входа EventPort и её граница импортов. Для WE-10 повторно принят тест после исправления ожидания обязательного close. Прежние результаты сохранены.

## Проверки в Docker

В [основном прогоне](run1-cases.log) и [с preload](run1-preload-cases.log) прошли 11/11, по 22 завершённых проверки режима. В каждом запуске выполнились два контроля WE-00 и 143 варианта WE-01–10. Их перечни совпали. По наблюдениям стенда созданы и завершены 189 Worker за запуск.

| ID | atomic | cooperative | Проверенные варианты |
|---|---:|---:|---|
| WE-00 | 1 | 1 | control |
| WE-01 | 1 | 1 | origin |
| WE-02 | 2 | 2 | commit, phantom |
| WE-03 | 2 | 2 | discard, init |
| WE-04 | 6 | 6 | genuine, missing, stale, unproved, foreign-port, page |
| WE-05 | 24 | 24 | constructorBudget/undefined, constructorBudget/0, constructorBudget/-1, constructorBudget/0.5, constructorBudget/x, constructorBudget/9007199254740992, constructorBudget/1, constructorBudget/9007199254740991, stepBudget/undefined, stepBudget/0, stepBudget/-1, stepBudget/0.5, stepBudget/x, stepBudget/9007199254740992, stepBudget/1, stepBudget/9007199254740991, timeoutMs/undefined, timeoutMs/0, timeoutMs/-1, timeoutMs/0.5, timeoutMs/x, timeoutMs/9007199254740992, timeoutMs/1, timeoutMs/9007199254740991 |
| WE-06 | 10 | 9 | step, open, fetch, token, project, drive, executionProfile, port, sab, positive / cooperative: step, open, fetch, token, project, drive, executionProfile, port, positive |
| WE-07 | 10 | 10 | commit/runId, commit/commandId, commit/stepId, commit/tick, reply/runId, reply/commandId, reply/stepId, reply/tick, reply/epoch, reply/sessionId |
| WE-08 | 9 | 9 | commit/ack, commit/reply, commit/guest-reply, restore/ack, restore/reply, restore/guest-reply, discard/ack, discard/reply, discard/guest-reply |
| WE-09 | 2 | 2 | timeout, worker-lost |
| WE-10 | 6 | 6 | loss, loss/reset, close, close/reset, session, session/reset |

[Регрессия](run1-regression.log) прошла 162/162. [Архитектура](run1-architecture.log) прошла 13/13, в WA-03 подтверждены положительный маршрут и причины запрета обходных импортов и цикла. [RUN-F4](run1-registry.log) прошёл 1/1 с 15/15 в дочернем журнале. [Контроль WE-00](run1-test-controls.log) прошёл 1/1.

## Граница результата

WE-02 и WE-03 подтверждают шесть позиционных операций и формирование сообщений. WE-06 проверяет отказ до доставки получателю. WE-07 проверяет чужой Turn до применения и Ack. WE-08 различает потерю ответа и потерю Ack, WE-09 проверяет таймер и потерю исполнителя, WE-10 проверяет отзыв, закрытие и новый запуск.

В пределах K16 испытан транспорт с инертным обработчиком. Исполнение Program, контроль исполнения и полную изоляцию проверяет 0032. Завершение гостя проверено при штатной работе доверенного отзыва. Сбой или зависание самого callback revoke в выборке отдельно не воспроизводились.
