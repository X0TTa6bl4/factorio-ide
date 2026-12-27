---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs
parent: ./0000-history.md
created: 2026-12-26
updated: 2026-12-27
---

# 0100. TESTS — Обратимые тики, Back и ветвление истории

[Контракт](./0000-history.md) · [Правила эпика](../0000-engine-history.md#проверяемый-вход) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Проверки

Написать `test/contract/engine/history.test.mjs`. Статическое имя test совпадает с ID без дополнительных слов. Варианты строки запускать на раздельных входах, кроме явно связанных переходов. Каждый тест готовит данные, выполняет кейс и сравнивает наблюдаемый результат. Не исправлять ответ перед проверкой.

Использовать [петлю X](../../0029-epic-_-engine-circuit/0000-engine-circuit.md#петля-и-изменение-вкладов). Значение X в R совпадает с тиком. Для событий брать guardScenario из test/fixtures/engine-events/guard.mjs. После каждого Back проверять идентичность runId, возрастание версии публикации и фактическое чтение сети.

По [карте переноса V1](../../../docs/v2/stage-6-review.md#614-переход-от-проверок-v1) уже в TESTS сопоставить имена и параметры из `2dea0f6:test/unit/runtime/history.test.mjs` с наблюдениями HB и HC. Включить дополнительные варианты в те же случаи. Не переносить рабочий код V1 или прежнюю нумерацию глубины.

- HIST-1 → HB-02, HB-05 и HC-06. Пройти 4→5→Back→5, ожидать X=5, повторить с RANDOM interval=1 и сравнить выход после возврата 3→2. HIST-2 → HB-07. Дополнительно при глубине 8 отправить на t=1 ping с n=1, вернуться 3→2, подтвердить единственную доставку при повторном шаге и отсутствие исполнения при самом возврате.
- HIST-3 → HB-04 и HC-01. При глубине 8 испортить выданную копию границы 2 (tick=90, значение 99), исходная неизменна. HIST-4 → HB-05. Дополнительно 3→recall(1)→2, граница 3 недоступна.
- HIST-5 → HB-01, HB-03, HB-08 и HC-03–04. Учитывать предел V2 как число возвратов. Неверные типы глубины, неполный снимок, цикл в полях или почте и busy не изменяют состояние. HIST-6 и поздний reset → HC-05, HC-07. В 0001 проверить очередь через HB-07, перенос и новый запуск остаются за 0002.

| Критерий | ID | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `HB-01` | Глубина 1, три шага | Снять historyTicks, выполнить два back | Доступны [2,3]. Первый Back оставляет [2] и X=2. Второй history-exhausted без сдвига или новой версии. |
| C1 | `HB-02` | Явно 100 и отдельно значение по умолчанию. Пройти 101 тик | Проверить historyTicks, затем 100 возвратов и ещё один | Границы 1…101 без разрывов. После 100 успешных Back текущая 1 и X=1. Последний отказ history-exhausted, состояние прежнее. |
| C1 | `HB-03` | Глубина 3 при пяти шагах. Отдельно 0, −1, 1.5 и строка "8" | Прочитать доступные тики. Для неверных вариантов создать новый прогон | [2,3,4,5]. Для неверных глубин invalid-input до создания. Чужой отказ не очищает рабочую историю. |
| C2 | `HB-04` | Глубина 5, текущий тик 4 | Вызвать historySnapshot(2), попытаться изменить полученную запись и запросить снова | Оба чтения соответствуют границе 2. До и после рабочий X=4, версия и список прежние. Отсутствующая граница 5 даёт history-exhausted. |
| C2 | `HB-05` | Тот же вход | Вызвать recall(2), затем recall(4), потом step() | Список [0,1,2], X=2. Старое будущее недоступно. Новая ветвь до 3 показывает X=3 и прежние вкладчики петли, с новой версией. |
| C3 | `HB-06` | guardScenario({fault:true}) и команда step(100) | Сразу после ответа и после каждого из двух back прочитать сеть, поля, историю и видимый статус ошибки | До Back tick=74, completed=74, fault.tick=75. Первый Back снимает ERR без удаления 74. Второй возвращает 73. Состояния в точности как в EF-01, 75 не появляется в historyTicks. В отдельном прогоне после первого Back версия возрастает. Немедленный step без второго Back принимается на новой base и повторяет script-error на 75. |
| C3 | `HB-07` | После предыдущих двух возвратов на 73 | Повторить шаг на 74 и следующий отказ на 75 | A=74, B=100, count=74, seen=73, в очереди n=74. Оба случайных значения точно воспроизведены. Следующий script-error на 75 без утечек. После restore в EventWorker сначала полное зеркало. Отдельно на EV-07 вернуться с 7 на 6 и выполнить шаг. Оба чтения дают [],null,M. При возврате к 5 следующие чтения [M],M,M и затем [],null,M. |
| C3 | `HB-08` | Исполнитель потерян во время подтверждения commit по 0032 | Запросить back, recall и следующий step. В отдельном случае потерять подтверждение restore при Back | Состояние lost, старый прогон не продвигается. Нет ложного подтверждения возврата и автоматического повтора. Возобновление только после явного Reset в 0002. При удержанном ответе незавершённого шага отдельно проверить busy для back и recall. |

### События в истории

В HB-00 и HB-06–08 загружать [общий стенд](../../0032-epic-_-engine-events/0003-task-_-event-turns/0100-tests.md#общий-стенд-событий) внутри событийного случая. Использовать [варианты Guard и перехват](../../0032-epic-_-engine-events/0004-task-_-event-faults/0100-tests.md#подключение-к-общему-стенду) на обоих маршрутах и в обоих режимах. HB-00 исполняется на принятом входе 0032 без вызовов истории. В 0100 добавить в тестовую фикстуру асинхронные `back()`, `recall(tick)`, `historyTicks()` и удержание Reply операции restore. В 0200 подключить рабочие команды. Для каждой записи через адаптер брать новый operationId. Вызов historyTicks возвращает исходный Result владельца по явному запросу теста. Не восстанавливать список тиков из журнала. Параметр historyLimit допустим только при прямом создании Simulation.

В HB-07 сравнивать сохранённую пару random только внутри одного прогона. В первом evaluate после restore сверить только закреплённые входы Event. У Guard-сценария нет читающих сетевых портов событий, ожидается networks=[], даже если Arithmetic читает O. На станции EV-07 обязательны R, O и G целиком, включая неизменившиеся сигналы. На повторе с 6 сверить A(R)=10, A(O)=11 и C(G)=3. При Back с границы 7 на 6 восстановлены данные main(t=5), обе тройки равны `[M],M,M`. Следующий шаг читает t=6 и даёт обе тройки `[],null,M`. После recall(5) восстановленная последняя почта пуста. В первом evaluate снова доставлен M, во втором новой доставки нет.

В HB-08 на двух свежих прогонах после отправки commit либо restore удержать именно доменный Reply до срока. В обоих случаях проверить outcome-unknown, retryable=false, отзыв порта без повтора, lost, отказ обоих возвратов и not-ready следующего шага без продвижения. Для busy удержать evaluate, до истечения срока выполнить оба возврата и отпустить ответ. На прямом маршруте вызвать методы в том же Worker во время шага, без последовательной очереди тестового клиента. На втором маршруте проверить отказ канала и отсутствие эффекта. После снятия задержки завершён ровно один шаг. Отдельный положительный контроль с доставленным Reply и потерей только транспортного Ack сохраняет принятое решение, без потери роли или повторного эффекта.

## До реализации

Контроль `HB-00` работает на принятой базе. Запустить петлю без Back через 3 шага, после третьего X=3. Затем на контроле EF-01 через принятый вход 0032 получить 74 завершённых шага и script-error на 75. Будущие входы загружать только в соответствующих тестах. Команда `test-controls` должна выполнить этот контроль ровно один раз.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/history.test.mjs --name HB-00
```

Внести только реально добавленный путь в EXPECTED_CLEANED_SUITE согласно [правилу эпика](../0000-engine-history.md#приёмка-версии). Запустить cases на исходном коде. Зафиксировать ожидание и факт по каждому ID, исходный RED и сохраняемые PASS отдельно от контроля. Отсутствие API описать отдельно, после подключения доказать выполнение утверждений. Проверить чувствительность к неверному ожидаемому значению на контрольном повторе. Восстановить правильный тест до ревью. Журналы в `media/0100/`.

## Итоговый GREEN

Обязательны 9 тестов cases включая HB-00 и HB-01, HB-02, HB-03, HB-04, HB-05, HB-06, HB-07, HB-08. В regression — предыдущие файлы целиком с их принятыми именами, контрольными тестами и исправленными ожиданиями. Все команды обязательны на 0200 и на корне.

- `cases` — `./dev/f-logic --timeout 1800 test:select --file test/contract/engine/history.test.mjs`
- `regression` — `./dev/f-logic --timeout 1800 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`

## Критерии приёмки

- [ ] Контроль выполнен. Все C1–C3 сопоставлены с проверками, результатом исходного прогона и контрпримером.
- [ ] Состав назначенных проверок точен, итоговые ожидания достижимы. Продуктовые файлы не изменены.
