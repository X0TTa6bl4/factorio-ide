---
type: subtask
status: done
priority: medium
workflow: STANDARD
checks: test-controls
files: test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/contract/analyzer/program.test.mjs, test/fixtures/analyzer, test/fixtures/project/document-expectations.mjs, test/fixtures/project/document-helpers.mjs, test/fixtures/project/text-helpers.mjs, test/fixtures/project/text-pt12-observer.mjs, test/fixtures/project/tree-expectations.mjs, test/fixtures/project/tree-helpers.mjs, test/fixtures/engine-events, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-program.md
created: 2026-12-26
updated: 2026-12-27
---

# 0100. TESTS — Подготовить Program из проверенного дерева событий

[Контракт и критерии](./0000-program.md) · [Входы и регрессия](../0000-analyzer.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/contract/analyzer/program.test.mjs` (контракт, Node). Все строки таблицы нужны в 0200.

В проекте S один локальный раздел с именем S. Обычные порты R=r.storage с A=10, O=r.output с пустым Constant, G=g.control с C=3. Получить их тремя Constant как в [станции EP](../../0032-epic-_-engine-events/0001-task-_-event-program/0100-tests.md#станция-для-положительного-контроля). Привести events к D7 через семь принятых замен, последняя устанавливает этот текст. До неё использовать последовательно «A», «AB», «A», «AB», «A», «AB». Пустые промежуточные выходы не подставлять. Выполнять полную проверку через 0002.

```text
Sender {
  public n = 0
  main() {
    this.n++
    const a = r.storage.get(Signal.A)
    this.old = r.output.get(Signal.A)
    this.c = g.control.get(Signal.C)
    this.a = a
    r.output.set(Signal.A, a + 1)
    if (this.tick === 4) this.send(S.Receiver, {type:"sample", data:{value:a}})
  }
}
Receiver {
  public seen = 0
  main() {
    this.seen = r.output.get(Signal.A)
    this.previous = S.Sender.n
    this.mail = this.messages.getAll()
  }
}
```

### Сценарии AP-01–AP-14

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `AP-01` | Передать S в анализ и проверку Engine. Сравнить с EP-01, EP-02 и EP-05 по устройствам и адресам, без подстановки ID | Ровно три Constant и два Event. У Sender publicFields=[n], входы R,O,G, выход O. У Receiver [seen], вход O, выходов нет. Взаимные peer. В каждом случае ID из принятого устройства. Статически сверить форму экспорта events, пары entry/deviceId и обе функции по подготовленному коду без импорта. До создания Simulation нет ни вызова тела, ни исполнения конструктора. |
| C1 | `AP-02` | В другом разделе Base объявить abstract Station по [примеру](../../../docs/v2/modules/engine/events.md#данные-и-разрешение), в S — Loading extends Base.Station с явным super(), в S зарегистрировать g.inventory. Повторить с обычным родителем и его отдельной регистрацией в Base | В первом варианте один Event в S, унаследованный выход ведёт на g.inventory раздела S. resolve возвращает диапазон ссылки в Base.events. Во втором два отдельных Event и две локальные сети с собственными выходами. |
| C1 | `AP-03` | В Sender добавить повтор r.storage.get и второй r.output.set. Проверить отдельно направления in и out на O, привязки и обе ссылки на R | Один порт на каждую пару и направление. getConnections(O) содержит anchor/out, Sender/in,out, Receiver/in. resolve для чтения ведёт к первому чтению, для записи к первой записи, включая D7 в исходном варианте. |
| C1 | `AP-04` | В S удалить единственную обычную регистрацию O, затем исправить. Отдельно сослаться на r.missing и попытаться присвоить r.storage переменной или вычислить имя сети | Без регистрации unknown-id у ссылки и status=invalid, события не создают O. При исправлении успех. Отсутствующее имя unknown-id. Передача и вычисляемая сеть дают forbidden-operation. |
| C1 | `AP-05` | Перенести Receiver в новый локальный East. Зарегистрировать в East отдельную r.output обычным пустым Constant, оставить O в S. Обновить адрес Sender на East.Receiver, сохранить у Receiver ссылку S.Sender. Переименовать East в West, исправить адрес на West.Receiver и удалить West. На исходной валидной паре разделов отдельно проверить из Receiver чтение S.Sender.old и запись S.Sender.n | Сначала верны адрес East.Receiver и вход Receiver из East, отличный от O раздела S. Переименование даёт unknown-id на East.Receiver, исправление возвращает успех, удаление даёт unknown-id на West.Receiver. Private и запись чужого поля дают forbidden-operation. Никакого автоматического переименования. |
| C2 | `AP-06` | Отдельно отсутствующий родитель, цикл из двух родителей, экземпляр без main, duplicate main, два блока Sender и SENDER, this до super(), чтение сети или почты в constructor | По порядку unknown-id, cyclic-reference, invalid-input, duplicate-name для обоих повторов, forbidden-operation для оставшихся. В каждом отказе Source конкретного нарушения. |
| C2 | `AP-07` | Добавить в разрешённый main именованную локальную переменную, блок, if, switch, for, while, do…while с конечным числом итераций, деструктуризацию массива и объекта, арифметику, сравнения, логические и побитовые выражения, собственный метод и статическую функцию. Покрыть вход [EW-01](../../0032-epic-_-engine-events/0002-task-_-event-runtime/0100-tests.md#проверка-подготовленной-программы-ew-01) | Все формы принимаются, код не исполняется. Для вызова, обработчика и каждой итерации в подготовке есть защищённая точка учёта, действие проверяет AX в 0006. |
| C2 | `AP-08` | Для каждого разрешённого метода Array, String, Object и Math из [перечня](../../../docs/v2/modules/engine/events.md#данные-и-разрешение) задать подходящий получатель и аргументы. Обработчик только синхронный, для sort числовой. Повторить с подменой метода на неизвестный, вынести стрелку в поле | Допустимы все перечисленные формы, новый метод и сохранённый обработчик дают forbidden-operation. Не приписывать подтверждение исполнения статическому разбору. |
| C2 | `AP-09` | По одному добавить в main async-функцию, Promise, Date, браузерный глобал, import, динамическое исполнение строки, обращение к прототипу или конструктору реализации, рекурсию прямую и через два метода | Для каждой формы forbidden-operation до запуска, без Program или успешной выдачи частичной схемы. Слово в строке и комментарии в отдельной пробе допустимо. |
| C2 | `AP-10` | У S задать `const k="a"` и чтение `({a:3})[k]`, затем динамический адрес устройства вместо S.Receiver. В обработчике перебора this.messages.getAll() использовать this.send(message.from,{type:"ok"}) | Собственный ключ данных допустим с проверкой в рантайме, вычисляемое имя устройства запрещено. Разрешён адрес ответа из доставленного сообщения. |
| C2 | `AP-11` | В S задать super.main() у допустимого потомка. Затем убрать main родителя и оставить его abstract без определения. Отдельно поместить вызовы запрещённых методов в неисполняемую ветвь | Реальная ссылка на метод родителя допустима. Нет метода для super.main — unknown-id. Неисполняемая ветвь также проверяется, даёт forbidden-operation. |
| C3 | `AP-12` | В собственном методе использовать return 7 на одной строке. Добавить комментарий с 😀 и пробелы. Затем переместить 7 за LF после return. Отдельно поменять строковый литерал "a // b" | Оформление сохраняет schemeId с новыми D и analysisId. Значащий LF и изменение строки меняют schemeId. Комментарий внутри строки не вырезается. |
| C1 | `AP-13` | У S проверить каждый generated в своём code и каждый original в фактическом документе соответствующей D. Выбрать вызов set и вызов в базовом классе. Подменить в копии D и диапазон без изменения code | Карта ведёт к точным выражениям, тип events, границы UTF-16 целы. Ошибочная D или соседний диапазон обнаружены независимой выборкой исходной строки. |
| C3 | `AP-14` | Передать настоящий выход S в Engine, затем отдельно подменить version, удалить привязку O или сдвинуть конец generated за предел. Повторить чтение ранее собранного Circuit | Исходная сборка успешна. Неверная версия unsupported-version, две остальные ошибки invalid-input по EP-03, EP-05 и EP-09. Прежние связи сохранены. |

## До реализации

Добавить путь этого файла в `EXPECTED_CONTRACT_TESTS` по [правилу RUN-F4](../0000-analyzer.md#версии-и-проверки). `test-controls` — `AP-00`. На реальном 0032/0001 проверить разрешённую станцию через EP-01–02 и отказ без executor. Убедиться, что S открывается как текст с действительной D7. Сравнение Source выявляет потерю последнего символа.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/analyzer/program.test.mjs --name AP-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 и на корне обязательны все четыре команды. Положительная загрузка программы и отличимые состояния проверяются отдельно в 0006.

- `cases` — весь новый файл, 15 имён. AP-00, AP-01, AP-02, AP-03, AP-04, AP-05, AP-06, AP-07, AP-08, AP-09, AP-10, AP-11, AP-12, AP-13, AP-14.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 180 test:select --file test/contract/analyzer/program.test.mjs
./dev/f-logic --timeout 600 test:select --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [x] `test-controls` выполняет только AP-00. Контрпример обнаружен, причина проверена.
- [x] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.

## Контекст шага

- [TST-002](../../../docs/v2/testing/strategy.md#tst-002)
- [0032/0001/0100. Матрица проверок](../../0032-epic-_-engine-events/0001-task-_-event-program/0100-tests.md#матрица-проверок)
