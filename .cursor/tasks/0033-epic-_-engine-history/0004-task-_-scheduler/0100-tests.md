---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, test/fixtures/engine-history
parent: ./0000-scheduler.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Выборочная активация и адресная передача изменений

[Контракт](./0000-scheduler.md) · [Правила эпика](../0000-engine-history.md#проверяемый-вход) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Проверки

Написать `test/contract/engine/scheduler.test.mjs`. Статическое имя test совпадает с ID без дополнительных слов. Варианты строки запускать на раздельных входах, кроме явно связанных переходов. Каждый тест готовит данные, выполняет кейс и сравнивает наблюдаемый результат. Не исправлять ответ перед проверкой.

В отдельном прогоне пассивно считать tick, deviceId на фактическом входе вычислителя каждого типа до любого его досрочного выхода, независимо от числа опубликованных изменений. Дополнительно видеть посещения устройств при построении очереди. Ставить наблюдение только в изолированном тестовом процессе. На том же экземпляре вызвать известную операцию и проверить точный прирост, затем отсчитывать от новой базы. Ни счётчиков в публичном API, ни вычислений на подменном планировщике.

| Критерий | ID | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `HS-01` | Петля X=X+1 читает R и пишет в R и G, mul читает оба цвета и умножает на 2 в H | Сделать два шага. Различать читаемый тик и публикуемую границу | На t1 в H ноль, на t2 значение 4. По одному вызову каждого вычислителя на шаг. На втором шаге у mul две причины и ровно один вызов. |
| C1 | `HS-02` | R с постоянным A=5, читатель A MUL 2, читатель B MUL 3 и COUNT на R. В отдельном входе добавить на R только B=4 с t1 от 2 SUM 2 | Сравнить t1 и t2, затем t3 | На первом шаге вызваны все. На t2 в неизменной схеме ни один читатель не вызван. При изменении B вызваны лишь его читатель и COUNT по разу, результаты 10,12,2 в разных сетях. На t3 все три пропущены. До выбора активных устройств нет полного обхода всех устройств или каналов для последующей фильтрации. Ещё проверить ET-09 с отдельными читателями Z MUL 2 и COUNT на G. На шагах 3–4 parts изменились, сумма Z осталась 0, оба читателя вызваны ноль раз. |
| C1 | `HS-03` | Веер от петли X с 32 читателями X SUM 1 на отдельных выходах и одним независимым читателем D | Сделать два шага | На t2 ровно 32 разных читателя X по разу, каждый публикует 2. Для D после первого шага нет вызовов. В очереди видны только реальные причины активации, лишней проверки каждого устройства перед фильтрацией нет. |
| C2 | `HS-04` | TIME как KT-06. RANDOM interval=3 на неизменном одиночном A=7. Отдельно событие из 0032 с set 50 и pulse 100 сроком 3 на первом шаге без повторной записи | Выполнить 6 шагов и наблюдать чтение времени, настоящий выбор, main и суммарный выход | Время 5…10, шесть вызовов main. Для RANDOM два выбора на границах публикации 3 и 6. Вклад события 150,150,150,50,50,50. |
| C2 | `HS-05` | Вход с отсроченными изменениями предыдущей строки. На t2 сохранить снимок, пройти до 6 | Вернуться к 2 через Back. Сравнить последующие шаги, отдельно повторить от checkpoint | В обоих повторениях границы выбора 3 и 6, спад импульса на 4. Суммы и активации совпадают, ни одной дублированной отправки. Отдельно повторить HR-03…05 из regression. |
| C3 | `HS-06` | Разогретая P06 из 0003, до изменения известна версия base. Установить наблюдение чтений, сборки дельты, копирования и сообщений | За один шаг поменять обе части. Отдельно только положительную. Вызвать getChanges(base) и сопоставить с чтением на другой стороне | Одна сеть и канал, total=0 затем в отдельном варианте 2. В parts всегда обе части, изменены две либо одна. После готовности изменений ноль обходов и копий остальных сетей и новых Full. |
| C3 | `HS-07` | Тот же P06 с полным независимым чтением вне окна. Отдельный контроль в измеряемой границе выполняет лишний проход по всем сетям, не меняя ответ | Сопоставить наблюдения по каждой стадии до и после передачи | Контроль обнаружил лишние 1000 посещений. У реальной дельты нет скрытого прохода. Отдельный счёт до готовности дельты показывает фактическую стоимость поиска. |
| C3 | `HS-08` | На прогретой базе запросить getChanges через настоящий SimulationWorker для P06. Отдельно на t1 запросить недоступную базу v1+1 | Проверить поля и объём ответа до отправки и после получения, при gap собрать контрольный срез отдельно через read и getContributions для A на всех 1000 сетях вне окна, подтвердить +12/−12 и выполнить шаг 2 от v1 | В обычном ответе только изменённый канал, без снимка всех сетей. На разрыве явный gap. После синхронизации корректная дельта. Проверку представления панели и её Ack продолжает 0038. Замеры A и B в отдельной серии. |

## До реализации

Контроль `HS-00` работает на принятой базе. На петле из HR-01 ручные числа t1…2 совпадают с эталоном. В отдельном запуске добавить ещё одно настоящее вычисление mul на том же срезе в тестовой границе без публикации и подтвердить прирост на 1. При пропавшем наблюдателе остановиться. Будущие входы загружать только в соответствующих тестах. Команда `test-controls` должна выполнить этот контроль ровно один раз.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/scheduler.test.mjs --name HS-00
```

Внести только реально добавленный путь в EXPECTED_CLEANED_SUITE согласно [правилу эпика](../0000-engine-history.md#приёмка-версии). Существующее поведение может уже совпадать с частью требований. Для таких проверок показать чувствительность на контроле, не создавать искусственный дефект в продукте. Запустить cases на исходном коде. Зафиксировать ожидание и факт по каждому ID, исходный RED и сохраняемые PASS отдельно от контроля. Отсутствие API описать отдельно, после подключения доказать выполнение утверждений. Проверить чувствительность к неверному ожидаемому значению на контрольном повторе. Восстановить правильный тест до ревью. Журналы в `media/0100/`.

## Итоговый GREEN

Обязательны 9 тестов cases включая HS-00 и HS-01, HS-02, HS-03, HS-04, HS-05, HS-06, HS-07, HS-08. В regression — предыдущие файлы целиком с их принятыми именами, контрольными тестами и исправленными ожиданиями. Все команды обязательны на 0200 и на корне.

- `cases` — `./dev/f-logic --timeout 1800 test:select --file test/contract/engine/scheduler.test.mjs`
- `regression` — `./dev/f-logic --timeout 1800 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`
- `measurement` — [сравнить A с B](../0003-task-_-baseline/0100-tests.md#измерения) в режиме compare на окончательной версии.

## Критерии приёмки

- [ ] Контроль выполнен. Все C1–C3 сопоставлены с проверками, результатом исходного прогона и контрпримером.
- [ ] Состав назначенных проверок точен, итоговые ожидания достижимы. Продуктовые файлы не изменены.

## Контекст шага

- [0033/0003/0100. Проверки](../0003-task-_-baseline/0100-tests.md#проверки)
- [TST-002](../../../docs/v2/testing/strategy.md#tst-002)
