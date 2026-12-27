---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs
parent: ./0000-checkpoint.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Перенос checkpoint, восстановление и Reset

[Контракт](./0000-checkpoint.md) · [Правила эпика](../0000-engine-history.md#проверяемый-вход) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Проверки

Написать `test/contract/engine/checkpoint.test.mjs`. Статическое имя test совпадает с ID без дополнительных слов. Варианты строки запускать на раздельных входах, кроме явно связанных переходов. Каждый тест готовит данные, выполняет кейс и сравнивает наблюдаемый результат. Не исправлять ответ перед проверкой.

Для переноса использовать приём на совместимом Circuit без запуска обычного конструктора до восстановления. Подготовить исходный снимок одного успешного прогона, сохранить независимо наблюдаемые показания. Не дописывать поля в снимок. Для повреждений использовать независимые копии.

| Критерий | ID | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `HC-01` | Петля с X=3, historyLimit=1 и сохранённым runId | Вызвать capture дважды. Изменить вложенные данные одной выданной копии, сверить независимость второй и прогона. Выполнить step(2), убедиться, что 3 вытеснен, восстановить из целого снимка и сделать ещё шаг | В снимке formatVersion=1 и tick=3. После восстановления прежние runId и seed, версия выдачи vRestore > v(tick=5), история сразу после restore равна [3]. X=3, затем 4. Предыдущая выдача не заменяет восстановленную. |
| C1 | `HC-02` | На исходном прогоне существует история 0…3. Отдельно EF-02 на 73 и новый реальный порт | Передать structuredClone результата capture в другой совместимый экземпляр через circuit.restoreSimulation. Для EF-02 наблюдать первую команду на новом порту и выполнить следующий шаг | Начало истории [3]. back даёт history-exhausted, step даёт 4. Состояние и история первого экземпляра не изменились. У EF-02 первая restore содержит init с настоящими program и seed, нет prepare и constructor, до импорта сверены текущие метки и весь Program с независимой поставкой. На 74 A=74, B=100, seen=73, ожидается n=74. |
| C2 | `HC-03` | Копии исправного checkpoint. Менять отдельно formatVersion, schemeId, profile, version данных на чужую строку или число, runId на чужой для sim.restore, заменить seed на другую строку при том же runId, удалить seed или state. По одному подставить выход 2147483648, цикл внутри JSON-поля, неизвестного адресата или срок −1 | Вызывать restore на рабочем экземпляре, после каждого отказа сделать контрольное чтение | Для каждого повреждения invalid-snapshot, текущее состояние, поколение, активный ID и версия сохранены. Ранее принятый снимок всё ещё пригоден. На новом получателе проверить отсутствие обязательного state, ни одной отправки restore. |
| C2 | `HC-04` | Рабочий EventWorker, удержан дубль уже применённого ответа с прежней generation | Восстановить подтверждённую базу, затем доставить дубль и выполнить шаг. Подать ответ нового шага с заменой только generation, затем подлинный ответ | Принята только новая generation. Первая передача после восстановления полная. Прежние commit и сообщение повторно не применяются. После успешного Reply потерять только транспортный Ack. Не наступает lost, повторной загрузки нет. Отдельно потерять сам доменный Reply после доставки restore. На отдельном прогоне при удержанном ответе шага проверить отказ restore с busy. При потере доменного ответа зафиксировать outcome-unknown, retryable=false и lost. До явного Reset повторно предъявить исправный checkpoint тому же sim.restore, получить not-ready без новой отправки, публикации или снятия lost. |
| C3 | `HC-05` | EF-02, успешный вход guardScenario({fault:false}), зафиксировать тик 73 со входящим письмом и импульсом | Пройти 74…76, восстановить 73, повторить | Равны оба random на каждом шаге, вложенные поля, B=100 на 73 и 74, после clear новый B=9 на 75, исчезновение на 76, почта и порядок. На restore ноль новых constructor и отправок. Ещё перенести границы 5 и 6 EV-07 и проверить следующее чтение как в HB-07. |
| C3 | `HC-06` | Два независимых устройства по два random в main и одному в constructor. RANDOM на отдельных постоянных A=7, B=4 и interval=3 | Сохранить checkpoint внутри интервала на 4. Сравнить с исходным рядом тики 5…9 после повторного восстановления и после переноса в другую Simulation через совместимый Circuit из тех же реальных Facts. На уровне генератора поменять порядок обращений разных ID | Одинаковы значения по каждому ID, удержание и последующие выборы. Фазы constructor и step раздельны при tick=0, внутри main индексы 0 и 1. До capture сверить обе фазы на t=0 и выбор на 3. Повтор без constructor, чтения t=4…8. На тике 5 совпадают type, name, quality удерживаемого канала, актуальное количество и единственный вклад того же устройства. На 6 и 9 сверить фактические вызовы выбора и результаты с исходным рядом. Совпадение чисел разных входов допустимо. |
| C3 | `HC-07` | Обычный прогон после шагов, отдельно потерянный прогон | Выполнить reset и явно начать новый прогон | Прежние показания и история недоступны, топология сохранена. У нового запуска тик 0, новый runId и фактически новый seed, у исправного запуска по одному constructor. Не сравнивать только случайные числа. |
| C3 | `HC-08` | Две копии проверенной схемы с перестановкой независимых устройств без смены ID | Повторить один и тот же набор фактически наблюдавшихся кортежей с seed из checkpoint на входе функции случайности в другом порядке, сверить через журнал вызовов. Между схемами с разными schemeId снимок не переносить | Каждый вход определяется seed, фазой, читаемым тиком, ID и индексом. Равные кортежи дают те же числа. Отдельно убедиться, что в публичном API нет ручной установки seed. |

Для HC-03 отдельно от порчи checkpoint повторить перенос HC-02 на свежих портах с исправным снимком. После проверки Circuit и до проверки доверенной стороны в одном запросе изменить только init.program.modules[0].code (одинаковая длина и допустимая форма) — forbidden-operation. В другом опыте сохранить всё содержимое, убрать доверенную поставку — event-isolation-unavailable. Сверить отказ до импорта, ноль constructor и main, отсутствие нового Simulation и публикации. Первый прогон неизменен. Контроль — исходная поставка и успешный HC-02 на чистом порту.

Для [переноса истории](../0001-task-_-history/0100-tests.md#проверки) в HC-03 отдельно повредить почту циклом и удалить profile. В HC-07 при глубине 6 сохранить на границе 2 письмо с n=4 после отправки на t=1. Проверить доставку при возврате ровно один раз. В V2 reset освобождает прогон, следующий явный старт даёт историю [0] без старой почты. После задержанного ответа прежнего поколения нет второй границы 0 и не стирается ошибка актуального прогона.

## До реализации

Контроль `HC-00` работает на принятой базе. На петле выполнить два шага, получить historySnapshot(1), back() и новый step(). Подтвердить 1 → 2 без смены runId. Будущие входы загружать только в соответствующих тестах. Команда `test-controls` должна выполнить этот контроль ровно один раз.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/checkpoint.test.mjs --name HC-00
```

Внести только реально добавленный путь в EXPECTED_CLEANED_SUITE согласно [правилу эпика](../0000-engine-history.md#приёмка-версии). Запустить cases на исходном коде. Зафиксировать ожидание и факт по каждому ID, исходный RED и сохраняемые PASS отдельно от контроля. Отсутствие API описать отдельно, после подключения доказать выполнение утверждений. Проверить чувствительность к неверному ожидаемому значению на контрольном повторе. Восстановить правильный тест до ревью. Журналы в `media/0100/`.

## Итоговый GREEN

Обязательны 9 тестов cases включая HC-00 и HC-01, HC-02, HC-03, HC-04, HC-05, HC-06, HC-07, HC-08. В regression — предыдущие файлы целиком с их принятыми именами, контрольными тестами и исправленными ожиданиями. Все команды обязательны на 0200 и на корне.

- `cases` — `./dev/f-logic --timeout 1800 test:select --file test/contract/engine/checkpoint.test.mjs`
- `regression` — `./dev/f-logic --timeout 1800 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`

## Критерии приёмки

- [ ] Контроль выполнен. Все C1–C3 сопоставлены с проверками, результатом исходного прогона и контрпримером.
- [ ] Состав назначенных проверок точен, итоговые ожидания достижимы. Продуктовые файлы не изменены.

## Контекст шага

- [0032/0004/0100. Подключение к общему стенду](../../0032-epic-_-engine-events/0004-task-_-event-faults/0100-tests.md#guard-scenario)
- [0033/0001/0100. События в истории](../0001-task-_-history/0100-tests.md#события-в-истории)
- [TST-002](../../../docs/v2/testing/strategy.md#tst-002)
