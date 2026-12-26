---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/integration/analyzer/workers.test.mjs, test/fixtures/analyzer, test/fixtures/engine-events, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-workers.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Доставить актуальный анализ и прервать заменённый расчёт

[Контракт и критерии](./0000-workers.md) · [Входы и регрессия](../0000-analyzer.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/analyzer/workers.test.mjs` (интеграция, Chromium).

В [стенде](../0000-analyzer.md#входы-и-исполнители) 0031 открыть [F](../0001-task-_-configuration/0100-tests.md#тест-кейсы) через bootstrap настоящего Project. На отдельных прямых портах связать Project с Editor и Analysis, Analysis с Editor и Simulation. Роли через manager.client наблюдать как независимый потребитель. Прямые сообщения и ответы регистрировать до применения на обоих концах вместе с метками, точным составом и объёмами. Не ставить тестовый процесс между рабочими портами. Подтвердить на тех же исходниках без наблюдателей совпадение значений и порядка обязательных действий без требования равенства выданных UUID. В 0200 запрашивать анализ явно, с 0300 использовать реальное расписание.

| Критерий | Имя | Управляемое действие | Проверяемое следствие |
|---|---|---|---|
| C1 | `AW-01` | Подключить зеркала до первого анализа. Запросить F, complete около r.a, resolve выхода Src, createSimulation и step | По одному snapshot с разными operationId. Один analyze, один index и один load. Все ответы одной R и analysisId, адрес r.a с точным Span. Реальные read и getContributions на t1 дают B=20 от Calc. |
| C1 | `AW-02` | По одному подменить роль поставщика index, канал load, вложенную R и requestId курсора. На прямой передаче Project изменить operationId только внутри change | Отказ по закрытой операции или форме 0031, нет изменений, загрузки и готовности от подмены. Оригинальный вход после каждого отказа принят один раз. Для трёх независимых диагностик при limit=2 получить 2, 1 и 0 записей со смещений 0, 2 и 3, total=3. Для limit=0 отказ, для прежнего analysisId stale. |
| C1 | `AW-03` | В 10 вставить справа 2, pending до localSeq=1, удержать решение Project. Дописать 3 на местной версии. Доставить change до settle, после него и с потерей клиентского ответа. Затем подтвердить остаток | Видимо 1023, первая база 102, подтверждён только префикс 1. Проверить диапазон и токен у конца. По потере ответа до сверки не считать следующую запись разрешённой. После решения r=2 и D=2 ровно за два изменения, B=2046. Дубль позднего ответа не удваивает 2 или 3. |
| C1 | `AW-04` | Вставить и убрать 2 до отправки одного пакета, дописать 3 во время ожидания. Отдельно отказ pending, отказ apply, потеря ответа changed=false и отсутствие change, разрыв при неясной базе | При changed=false ноль change, по подтверждению сняты ровно первые две операции, r и D прежние, видимо 103. При отказе pending 0 apply. При ошибке либо неизвестном исходе сверка с Project, без самоподтверждения и повтора записи. Неразрешённый остаток сохранён. Успешный следующий пакет даёт 103 ровно один раз. |
| C1 | `AW-05` | Повторить набор одного символа в начале, середине и конце комментария F сначала для одного, затем для 1000 разделов с разными локальными именами и уникальными маркерами длиной 1024. Запросить подсветку окна 64 единицы и complete | На подключении по одному полному снимку на фоновое зеркало. При каждой принятой правке одна дельта на каждое, нет полного снимка, текста и повторов чужого маркера. На main нет проекта, индекса, AST, Program и Definition. У highlight только запрошенный диапазон, данные ввода по одному символу. Проверить полезные поля, размер сериализованной нагрузки без Header и размеры бинарных передач. Их рост для ввода и того же окна допускается только на размер меток и чисел. |
| C2 | `AW-06` | На управляемых часах ввод в 0 и 200 мс, сохранение в 400. Проверить t=299,300,499,500,999,1000,1199,1200. Повтор с завершённым значением, затем при подтверждении в 1500. Отдельно непрерывная работа с реальными таймерами | Подсветка и complete сразу. Первый validate только в 500, при завершении значения сразу без дубля в 500. Нет analyze до 1200, один в 1200 либо по позднему подтверждению в 1500. При реальных часах проверить порядок и нижние границы относительно каждой правки, записать фактические задержки. |
| C2 | `AW-07` | Остановить обе доставки B по очереди на последнем подтверждении. A — F с r.alpha вместо r.a, B — g.beta у обоих портов, source:[g], комментарий перед адресом и неиспользуемая const. Доставить A до B и после него, включая окно диагностик, подсказки и resolve. Затем испортить адрес до g. | С первого ввода допуск к шагу закрыт. Пока B частична, 0 новых публикаций клиенту. После B только зелёный выход Src, точный сдвинутый Span, beta без alpha, одно unused-const, новый schemeId и B=20 при новом запуске. У invalid отозван index, нет load, шага, старого перехода и сетевой подсказки. |
| C2 | `AW-08` | У F после t1 без смены R переместить курсор, сменить вид и раздел на подготовленной паре. Вернуться к F и подтвердить тождественный ввод. Затем добавить комментарий, принять структурное изменение без набора и поменять 10 на 11 | C07. Ответ прежнего курсора не применяется. Тождество сохраняет R, D и готовность после сверки. Комментарий даёт новый analysisId, прежний schemeId, старый analysisId даёт stale. Через load и step того же runId получить t2. Структурный анализ сразу по принятию. Новое число закрывает прежний прогон, на новом t1 B=22. |
| C2 | `AW-09` | Пропустить одно изменение зеркала, отдельно нарушить seq, повторить Ack и закрыть сессию. Открыть тот же UUID и r, доставить старые сообщения | C08, C10. При base-mismatch получатель получает от Project один snapshot, второй не восстанавливается. При gap новый канал после сверки. Второго действия по Ack нет. У новой сессии чистые порты, старые закрыты, ни один результат с прежним Scope либо epoch не принят. |
| C2 | `AW-10` | На активном чтении дважды остановить EditorWorker, затем такой же опыт для AnalysisWorker. Удержать предыдущий ответ до восстановления | C11. Одна попытка recover с новыми портами, подтверждённой базой и одним актуальным запросом. Старый ответ не применяется. После повторной потери один окончательный onFault с worker-lost, нет скрытой работы на странице. |
| C3 | `AW-11` | В занятой полосе A по методике ниже заменить ожидаемое B запросом C, затем ещё 98 замен. Параллельно передать подтверждённое изменение документа и завершить уже начатый шаг другой работы | C01, C05 и часть C09. У отправителя максимум 1+1. На стороне исполнителя только A и последнее ожидание, у промежуточных 0 запусков, итог совпал с чистым. Подтверждение изменения и commit не потеряны. Запись Storage повторить с реальным владельцем в 0039. |
| C3 | `AW-12` | Снять A после подтверждённой порции в каждом режиме. Повторить в длинном разборе, разрешении ссылок и построении схемы, отдельно в локальном форматировании | C02. Счётчики не достигают конца ни в одном проходе, соблюдены границы ниже, 0 новых записей кеша и публикаций A. Независимая полоса доходит до своего конца, у освобождённой следующий B полностью совпал с чистым. |
| C3 | `AW-13` | Снять A после вычисления до записи кеша. Затем сразу после неё до передачи. Отдельно удержать уже отправленный ответ, сменить поколение и отпустить его | C03, C04. В первом опыте прежний кеш цел, во втором допустима только завершённая запись по своей версии. Ноль неподтверждённых применений во всех трёх. После каждого новый запрос выдаёт такой же комплект, как с нуля. |
| C3 | `AW-14` | В изолированной испорченной копии исполнения подавить успех A, но продолжить тот же проход до конца. Отдельно добавить устаревшее применение и третий ожидающий запрос | При внешне правильном ответе каждый дефект должен быть замечен своей проверкой. Не изменять исходники рабочей версии. |

### Наблюдение за работой

Для K14 взять N=12 000 отдельных Constant с уникальными именами и отдельными ссылками на локальные const, каждое значение Signal.A=1 на общей r.sum. В B одно значение 2, в последнем запросе 3. Подтвердить вклады и суммы 12 000, 12 001 и 12 002. Для format использовать тот же текст с заведомо неверными отступами и независимо заданное ожидаемое форматирование. Для каждого прохода указать фактическую единицу и число элементов на чистом входе, сверить с известным составом. Считать по пути реальной обработки данных, не по числу обращений к сигналу. В копии для наблюдения проверить достижимость всех точек и совпадение ответа с исходной ревизией.

Сигнал после первого подтверждённого блока с остатком минимум 10 блоков. На барьере не останавливать доставку Cancel. В atomic считать с фактической записи флага, не более одного дополнительного блока. В cooperative разделять работу до приёма и после обработки сообщения, после неё ни одного нового блока. Зафиксировать размер и наибольшее время порции, самую длинную непрерываемую библиотечную операцию. Для простых элементов ориентир до 256 либо 4 мс до уступки. Длинный неделимый расчёт, обработка всего старого прохода или скрытая очередь — провал. Отдельно откалибровать наблюдатель на заведомо пропущенном элементе.

### Границы импортов

В test/unit/architecture.test.mjs добавить AA-02. Разрешить двум новым фоновым входам только необходимые публичные маршруты Analyzer, Catalog и Workers. Проверить весь граф включая переэкспорт. Копии с импортом внутренних файлов Analyzer, зависимостью расписания от тяжёлого модуля, обратной зависимостью Analyzer от Workers и достижимостью DOM из обработчика должны отбрасываться с фактическим путём. Сохранить AA-01 и прежние проверки.

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-analyzer.md#версии-и-проверки). `test-controls` — единственный AW-00. На рабочих портах 0031 проверить удержание и доставку известного ответа. В копии наблюдений поочерёдно добавить второй полный текст, скрыть обработанный элемент и принять разорванную пару index/load. Проверить, что каждая ошибка обнаружена независимо и целые записи принимаются. Аналогично проверить брак серии AM-01.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/analyzer/workers.test.mjs --name AW-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

Для 0200 и 0300 выполнить отдельно локальные cases в порядке ниже. В каждом шаге также нужны полные regression, architecture с AA-02 и registry из последней группы команд.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/analyzer/workers.test.mjs --name AW-00 --name AW-01 --name AW-02 --name AW-03 --name AW-04 --name AW-05
./dev/f-logic --timeout 600 test:select --file test/integration/analyzer/workers.test.mjs --name AW-00 --name AW-01 --name AW-02 --name AW-03 --name AW-04 --name AW-05 --name AW-06 --name AW-07 --name AW-08 --name AW-09 --name AW-10
```

### Отдельный замер P05

`timing` — единственный статический AM-01 в `test/fixtures/analyzer/p05.mjs` вне обнаружения test:full. Сверить актуальный образ [dev](../../../../dev/versions.env). Запускать последовательно с остальными командами.

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 1800s node --test test/fixtures/analyzer/p05.mjs
```

На том же длинном полном analyze AW-12 запустить замену после сигнала первой порции, без барьера и подробного наблюдения. Не включать задержку ввода. На одной шкале отправителя измерить от фактической посылки отмены до известия о доступности исполнителя для B. Подтвердить реальную занятость A при отмене, отличимый старт и итог B. В контроле отвергать запись без начала A, замену после его завершения и ошибочный итог B. Сохранить все причины брака. Сбой продукта не исключать как шум.

По [методике](../../../docs/v2/testing/performance.md#методика-сравнения) на каждый режим 5 прогревов и 3 серии по 20, пары чередовать. Записать код, данные, окружение, интервалы, по 60 сырых результатов на режим, медиану, p95 и максимум. Нагрузка требует повтора затронутой пары. Отдельно от покрытия. Бюджет элементов AW-12 обязателен при любом времени. Ориентир desktop не считать жёстким порогом до калибровки. Телефон здесь не проверяется.

### Общие команды

- `cases` — весь новый файл, 15 имён. AW-00, AW-01, AW-02, AW-03, AW-04, AW-05, AW-06, AW-07, AW-08, AW-09, AW-10, AW-11, AW-12, AW-13, AW-14.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 600 test:select --file test/integration/analyzer/workers.test.mjs
./dev/f-logic --timeout 1800 test:select --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только AW-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
