---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/workers/event-port.test.mjs, test/module/engine/event-program.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/architecture-import-boundaries.mjs, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/runner-acceptance.mjs, dev/test-execution-reporter.mjs, data/signal-catalog/2.1.24, test/fixtures/workers, test/fixtures/engine-events, dev/versions.env, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, test/fixtures/engine-history
parent: ./0000-baseline.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Независимый расчёт и исходные измерения

[Контракт](./0000-baseline.md) · [Правила эпика](../0000-engine-history.md#проверяемый-вход) · [Тестирование](../../../skills/testing-ru/SKILL.md)

## Проверки

Написать `test/contract/engine/baseline.test.mjs`. Статическое имя test совпадает с ID без дополнительных слов. Варианты строки запускать на раздельных входах, кроме явно связанных переходов. Каждый тест готовит данные, выполняет кейс и сравнивает наблюдаемый результат. Не исправлять ответ перед проверкой.

Файлы под test/fixtures/engine-history/. В reference.mjs считать только используемые операции на явном срезе предыдущего тика. Для каждой операции сначала отдельный ручной пример. Историю образца хранить полными копиями. Использовать независимые таблицы ожидаемого поведения событий из 0032. В corpus.mjs зафиксировать генератор, входы и точные параметры до первых замеров. Фикстуры возвращают исходные данные и наблюдения, утверждения остаются в тестах.

| Критерий | ID | Подготовка | Действие | Ожидание к 0200 |
|---|---|---|---|---|
| C1 | `HR-01` | Ручной контур X=X+1 пишет в R и G. mul суммирует X с обеих сетей и умножает на 2 | Проверить эталон и отдельно Engine на t0…3 | X на каждой сети 0,1,2,3. Результат mul 0,0,4,8. Вклады совпадают по ID, цвету и количеству. |
| C1 | `HR-02` | На копии ряда t2 изменить 4 на 5. Отдельно сдвинуть +12/−12 в +14/−14 при том же нуле | Проверить сравнение траекторий на исходной и повреждённых копиях | Исходная проходит. Для каждой подмены первое расхождение ровно в заданном тике, сети и канале с отличающимся значением либо вкладом. |
| C2 | `HR-03` | 20 фиксированных семян схем 1…20. По пять для цикла, веера, разреженной и плотной топологий. У каждой есть активные и постоянные входы | На каждой схеме выполнить 100 одиночных шагов от t0 | Все 2000 шагов завершены. На каждой границе сравнить тик, все выходы, суммы и вклады с полным эталоном. Различие порядка обхода не меняет соответствия по ключам. На границах 1, 50 и 99 сопоставить с независимо ожидаемыми читателями следующего изменения. |
| C2 | `HR-04` | Сохранить у каждого входа предыдущего кейса checkpoint на 50 и независимый ряд до 100 | От 100 выполнить 50 Back с чтением каждой границы, повторить шаги до 100. Перенести снимок в отдельный экземпляр и повторить | Обратные значения и оба прохода после 50 совпадают с эталоном. У перенесённого экземпляра история начинается с 50. |
| C2 | `HR-05` | Дополнительный фиксированный вход guardScenario({fault:false}), параллельно TIME с world как KT-06 и RANDOM interval=3 с постоянными A=7,B=4 на отдельных сетях | От одного начального checkpoint пройти до 80, сохранив снимок на 72. Сравнить t73…80 после возврата к 72 и переноса t72 | Поля, обе случайные выдачи, почта, активные импульсы, удержание и будущие шаги совпадают с первым рядом. Выбор на 72, удержание на 73…74, повторные выборы только на 75 и 78. У Sender сверить чтения 72…79. На 73 и 74 независимо проверить остаток импульса 2 и 1 и следующую границу выбора 75. Служебные версии и ID доставки меняются. Для t73…76 сверить ещё и заранее заданные значения EF-02. Не считать повтор доказательством правильности операции. |
| C3 | `HR-06` | Определённые ниже P04, P06, P07 и одинаковые начальные снимки | Дважды получить описания и сверить ID, размеры, версии, исходное и конечное состояние. В копии изменить одно число | Чистые описания идентичны, подмена обнаружена. Для P06 ровно 1000 сетей и 1002 устройства. Серия A фиксирует исходные показания до 0004. |

## До реализации

Контроль `HR-00` работает на принятой базе. На X=3 сохранить checkpoint, сделать два шага, восстановить и прочитать 3, затем 4 после шага. Получить это через API 0002 без эталона. Будущие входы загружать только в соответствующих тестах. Команда `test-controls` должна выполнить этот контроль ровно один раз.

```sh
./dev/f-logic --timeout 600 test:select --file test/contract/engine/baseline.test.mjs --name HR-00
```

Внести только реально добавленный путь в EXPECTED_CLEANED_SUITE согласно [правилу эпика](../0000-engine-history.md#приёмка-версии). Исполняемые вспомогательные файлы для измерений не регистрировать в test:full. Здесь создаётся инструмент сравнения. Для его RED показать управляемую подмену из HR-02, успешная сверка с принятым кодом допустима. Запустить cases на исходном коде. Зафиксировать ожидание и факт по каждому ID, исходный RED и сохраняемые PASS отдельно от контроля. Отсутствие API описать отдельно, после подключения доказать выполнение утверждений. Проверить чувствительность к неверному ожидаемому значению на контрольном повторе. Восстановить правильный тест до ревью. Журналы в `media/0100/`.

## Итоговый GREEN

Обязательны 7 тестов cases включая HR-00 и HR-01, HR-02, HR-03, HR-04, HR-05, HR-06. В regression — предыдущие файлы целиком с их принятыми именами, контрольными тестами и исправленными ожиданиями. Все команды обязательны на 0200 и на корне.

- `cases` — `./dev/f-logic --timeout 1800 test:select --file test/contract/engine/baseline.test.mjs`
- `regression` — `./dev/f-logic --timeout 1800 test:select --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/workers/simulation.test.mjs --file test/integration/workers/event-port.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs`
- `architecture` — `./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs`
- `registry` — `./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"`
- `measurement` — [снять исходную серию A](#измерения) в режиме baseline.

## Измерения

В 0100 задачи 0003 подготовить test/fixtures/engine-history/measure.mjs для отдельного запуска в образе из dev/versions.env. Путь не входит в автоматический полный прогон. В 0200 запустить measurement, сверить фактические результаты с независимым расчётом. Ошибка, пропуск входа или контроль без ожидаемого изменения делают результат непригодным. Сохранять stdout, stderr и исход каждого процесса. Считать measurement отдельной проверкой с фактическими счётчиками проверенных сценариев и результатом, указанным самим измерителем.

### Состав

- P04. Выбрать цикл с семенем 1, веер 6, разреженную схему 11, плотную 16 из HR-03. В фиксированных вариантах без событий и с добавленным изолированным сценарием EF-02 измерить один шаг, сто одиночных и пакет step(100). Последовательно через Engine и SimulationWorker. От выдачи команды до принятого состояния, без работы будущего UI. Для всех вариантов сохранить завершённые тики, длительность, тики/с и состояние. Для пакета проверить один итог 100 и равенство конечной границы одиночным шагам. Сравнивать при одном исходном checkpoint на входе для прямого и фонового маршрутов в пределах пары, восстанавливать вне интервала.
- P06. Специальный вход из [TST-005](../../../docs/v2/testing/performance.md#tst-005) отдельно от L1000. У 999 сетей по Constant с A=1. На последней пустой Constant и два события. На первом шаге события пишут A=+12 и −12, на втором +14 и −14. Во втором варианте отрицательный вклад остаётся −12. До шага 2 прогреть индексы, получить и подтвердить базу. Ожидаются соответственно сумма 0 при двух изменённых вкладах и 2 при одном. Отдельно измерить поиск до готовности дельты, её сборку, передачу и принятие данных. Посчитать реальные посещения, копии, размер сообщений по одной объявленной методике и полные снимки в отдельном прогоне. Сериализацию для оценки размера не включать в тайминг. Показания DOM и проверка адреса появятся в 0038.
- P07. Один длинный сценарий из 20 циклов на EF-02. На цикл открыть контекст, 120 шагов, 100 раз Back до 20, повторить до 120, Reset, открыть другую Scope через новый acquire, connect и load, затем закрыть. Проверить тик и будущие события, отсутствие переноса. Снять количество живых портов, подписок, таймеров, экземпляров, снимков и память процессов от начальной базы и после каждого закрытия. Дождаться подтверждённого завершения. Ноль оставшихся ресурсов закрытого владельца. Сравнивать свойства и количество ресурсов, не требовать равенства runId или случайных значений разных стартов. Динамику памяти привести целиком и отдельно разобрать рост, без вывода по единственной точке.

### Версии и протокол

Для A взять локальный коммит принятой 0002. При первом допуске проверить отсутствие отличий в его продуктовых файлах. В manifest зафиксировать Git ID, хеши продукта, стенда и фактических входов, параметры среды и профилей, seed схем и контрольные итоги. Неизменяемый источник A — сам принятый коммит 0002. Извлекать только принятые исходники src из Git указанного коммита, использовать те же данные, сервер и приборы для A и B. Не добавлять копию продукта в репозиторий. Для обеих команд A_COMMIT обозначает полный проверенный хеш из журнала допуска 0002. Перед подачей архива сверить путь, версию и полноту. A_MANIFEST обозначает относительный путь от корня до принятого manifest.json в каталоге первой серии 0003. При первичном baseline он пуст, измеритель выдаёт manifest вместе с сырыми данными. При повторе и в compare он обязателен. Сверить точный набор путей и хеши извлечённого src с manifest или с текущим src при первом baseline. Загрузить архив в изолированный временный каталог контейнера. Выводить измерения в stdout. При повторном допуске 0003 использовать прежнюю версию A, не заменять её кандидатом.

В 0003 использовать mode baseline. В 0004 для measurement заменить только baseline на compare. При последующем изменении источника или измерителя сохранить прошлые серии, установить сопоставимость или снять новую пару от зафиксированного A. Для B читать рабочую версию /workspace/src. Использовать стенды и сервер из 0031–0032, ограничить разрешённые корни и не смешивать импорты A и B. Проверять известный ответ каждого варианта на отдельном запуске.

```zsh
docker run -i --rm --init --ipc=host --user "$(id -u):$(id -g)" -e A_COMMIT="$A_COMMIT" -e A_MANIFEST="$A_MANIFEST" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 1800s sh -ec 'mkdir /tmp/reference && tar -xf - -C /tmp/reference && exec node test/fixtures/engine-history/measure.mjs --mode baseline' < <(git archive --format=tar "$A_COMMIT" src)
```

До серии записать окружение по [методике](../../../docs/v2/testing/performance.md#методика-сравнения). На каждую короткую операцию и вход 5 прогревов, затем 3 серии по 20 измерений каждого варианта. В 0003 только A, те же три серии по 20. В 0004 повторить A наряду с B на том же оборудовании, чередовать пары AB и BA. Не смешивать статистику с покрытием, полными проверками или наблюдением операций. Для длинного P07 привести все циклы. Без конкурирующих тестов. По таймауту сохранить неуспех, при необходимости разделить серии по заранее указанным входам через --group P04, P06 либо P07 и --input с ID входа. Сверить объединённый состав с полной матрицей.

Приложить сырые ряды, ошибки и исключённые пары с причинами, медиану, p95 по позиции ceil(0.95×N) от 1, максимум и абсолютную разницу. При нарушении чистоты опыта повторить пару целиком. Сбои продукта не отбрасывать. Критерии обязательны для совпадения состояний, структурной работы HS, завершения и освобождения ресурсов. До калибровки длительности сообщать как измерения, рост разбирать отдельно. Не заявлять ускорение по несопоставимым сериям или отзывчивость экрана. Первую базу сохранить в media/0200/implementation/baseline/ задачи 0003, результат сравнения в media/0200/implementation/comparison/ задачи 0004. При повторе отдельный подкаталог по ревизии и запуску.

## Критерии приёмки

- [ ] Контроль выполнен. Все C1–C3 сопоставлены с проверками, результатом исходного прогона и контрпримером.
- [ ] Состав назначенных проверок точен, итоговые ожидания достижимы. Продуктовые файлы не изменены.

## Контекст шага

- [TST-002](../../../docs/v2/testing/strategy.md#tst-002)
