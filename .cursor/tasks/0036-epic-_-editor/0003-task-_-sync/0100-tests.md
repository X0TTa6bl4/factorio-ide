---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/editor/sync.test.mjs, test/fixtures/editor, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-sync.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Подтвердить пакет и сохранить следующий ввод

[Контракт и критерии](./0000-sync.md) · [Входы и регрессия](../0000-editor.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/editor/sync.test.mjs` (integration, default, Chromium).

В реальном браузерном подключении открыть через Project «AB» в s1.configuration, второй документ «XY» в s1.events. Подготовить D7 семью подтверждёнными текстовыми изменениями до подключения окна. Регистрировать в тестовом окружении оба конца каждой реальной доставки с requestId, operationId, seq, поколением и содержимым без подмены порта. Отдельно сравнивать DOM с направлением выделения, видимое значение EditorWorker, подтверждённый результат Project.read и состояние второго зеркала. Реальную базу проверить вне наблюдения за трафиком. В вариантах с удержанием ждать фактического события. Вставку правдоподобного журнала вместо передачи обнаруживать разрывом одного сообщения в контролируемом опыте.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `ED-01` | Подключить оба документа и два вида, показать активный фрагмент, вернуть прежний. Удержать подтверждение первого набора | Один snapshot на роль. Нет пересылки полного буфера для attach и отдельного полного экземпляра для помощи. При вызове input клиентский текст изменён до ответа. Команды просмотра не изменили D. |
| C1 | `ED-02` | На D7 заменить B на C, установить pending для m до seq1. После привязки дописать D и E до завершения prepared. Повторить с доставкой change до и после settle | У prepared для m только [1,2) → C. На странице ACDE, в Project после первого решения AC на D8. Второй пакет даёт ACDE на D9, localSeq=3. Для каждого пакета одно применение и по одному change на роль с тем же m либо следующим ID. |
| C1 | `ED-03` | До первой отправки добавить и удалить C, после pending ввести D. Удержать settle. Отдельно заменить обе буквы удалением и вставкой прежних | При тождественном решении changed=false, documents=[], нет change, D7. Сняты только первые действия. Для ABD единственный реальный переход к D8. Переотправка тождественного решения не снимает D. |
| C1 | `ED-04` | В двух удалённых фрагментах одной D исправить по одному символу. Затем несколько смежных замен, вставка внутрь уже набранного и удаление части вставки. Проверить итог отдельным последовательным эталоном | В prepared диапазоны D отсортированы, не пересекаются, нет повторных начал и копии неизменного промежутка. Результат, каретка и Undo-группы совпадают с эталоном. Несвязанный второй документ цел. |
| C1 | `ED-05` | Отказать pending. Далее отдельно подменить D, through, projectOperationId, Scope, epoch или тип команды. Отправить prepared с клиентского порта, попробовать запустить изменение со стороны Editor | При отказе pending ноль applyPending. При ошибке полномочий либо формы отказ в точном месте по 0031. Ни одного лишнего чтения текста, применения или продвижения базы. После каждого опыта введённый остаток доступен. |
| C1 | `ED-06` | Успешно применить m. Убрать принятый префикс, повторить тот же запрос до Ack и после него. После нового подтверждённого пакета вернуть старый m, затем отдельно подменить нагрузку последнего ID и тип applyPending на apply | Ровно одно чтение prepared и одно фактическое действие m. Повтор последнего решения из Project не требует наличия префикса. Для старой базы нет нового применения. Подмена последнего ID даёт invalid-input. Транспортный и прикладной повторы отмечены раздельно. |
| C1 | `ED-07` | Удержать prepared, поставить в ожидание ещё один пакет и изменение второго документа. На отдельном запуске передать частично испорченную Patch. После release барьера дождаться последней команды | Нет взаимного ожидания prepared и change. Один активный изменяющий запрос на канал, после ответа полоса свободна. Нарушение последней замены не даёт частичной записи. Успешный вариант заканчивается точными строками в обоих документах. |
| C2 | `ED-08` | На D7 локально заменить B на C. Перед приёмом в Project в отдельном опыте подтвердить вставку X в начало известной базы. Затем повторить со сторонней заменой B на Z | При известной независимой вставке над новой D результат XAC после явной сверки и нового ID. При пересечении в Project AZ, локально AC с conflict. Следующий символ D сохранён как продолжение ACD, не вставлен в AZ. |
| C2 | `ED-09` | Удержать решение клиента после принятия, потерять Reply или Ack. Отдельно потерять Reply тождественного пакета. Проверить новый запрос на том же документе после сверки | Для обоих исходов решение одной операции восстанавливается без второго prepared. Ветвь с реальным изменением продвинулась один раз, тождественная не получила change. У более позднего ввода свой ID, старый ответ не продвигает его. |
| C2 | `ED-10` | В одном зеркале вызвать base-mismatch до приёма pending, затем в другом опыте после приёма change. Отдельно вызвать gap и вернуть запоздалый snapshot или старый ответ | Восстановление одного получателя одним актуальным snapshot. При gap новый канал. После установки правильной базы принятый текст встречается один раз и сверх него весь остаток. Исправное зеркало не повторяет синхронизацию. |
| C2 | `ED-11` | Потерять EditorWorker до выдачи Patch. Повторить после получения Patch Project, до клиентского ответа и после него. Ввести E во время восстановления и в одном варианте повторно потерять роль до завершения | У не принятого Project пакета нет скрытого применения. После принятия Project именно его решение и снимок определяют снятый префикс. Набранное E присутствует один раз. Экземпляр и порты заменены однократно, после второй потери onFault и worker-lost, без перехода вычислений на страницу. |
| C2 | `ED-12` | Подготовить «A» + 65 536 букв x + «B». Поставить каретку после последнего x без выделения. Через input удалить [1,65537) и подтвердить AB с кареткой 1. Выполнить Undo с восстановлением первоначальной позиции. Удержать окно, ввести Ж, затем Я, доставить прежнее и новое окна | Продолжение видно сразу. Подтверждённый итог «A» + 65 536 x + «ЖЯB», head=65 539. Ноль передач восстановленного документа через main. Второй Undo снимает группу ЖЯ, не исходную операцию. |
| C2 | `ED-13` | У ED-12 до получения Patch потерять EditorWorker. Отдельно потерять роль после получения Patch. Повторить с недоказанной базой, длинным Redo и подготовленной заменой origin=format через тот же канал. Фактическую команду форматирования проверит EM-14 | При доказанном отказе Undo явно не выполнен, история недоступна. После однозначной сверки AЖЯB. При подтверждённом Undo итог ED-12. При неоднозначности оставлены оба варианта и ЖЯ с conflict. Копии истории в Project нет. |
| C2 | `ED-14` | Во время применения потерять ProjectWorker, отдельно закрыть сессию и открыть тот же UUID и r. Доставить старые ответы зеркала и клиента | Отдельно outcome-unknown записи, worker-lost роли и сохранённое локальное продолжение без автоматического применения. У новой сессии другой Scope и подключения. Старые сообщения не меняют ни буфер, ни View, ни историю. |

### Граф и передача

EG-03 в test/unit/architecture.test.mjs. Разрешить фоновой точке Editor только чистый публичный вход, композиции страницы только view.js и необходимые публичные зависимости. Запретить обратное ребро из Editor к Worker или Application, импорт DOM из обеих фоновых точек, обход публичного входа и встречную инициацию Project из Editor. Направление портов проверять реальными отказами ED-05. Сохранить все проверки PA, WA, AA, EG и прежних операций.

В ED-01 и ED-12 отдельно повторить [AW-05](../../0035-epic-_-analyzer/0005-task-_-workers/0100-tests.md#тест-кейсы). Отслеживать диапазон и объём каждого обращения, размер сериализуемых данных и бинарных передач, включая скрытые копии в applied. Удержать и отпустить каждое решение независимо от другого участника. На неповреждённой версии сопоставить обе строки, View и порядок изменений с обычным исполнением без инструментирования.

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-editor.md#версии-и-проверки). `test-controls` — только ED-00. На принятом AW-03 и реальном Project.read отличить AC от ACC и ACD, повторное продвижение и подменённую D. В контрольной копии добавить полный applied на клиенте при правильном конечном тексте. Все нарушения обнаруживаются до сравнения с будущим входом.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/editor/sync.test.mjs --name ED-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 выполнить локальные cases и полные regression, architecture, registry и catalog. В 0300 и на корне все пять полных проверок.

```sh
./dev/f-logic --timeout 900 test:select --file test/integration/editor/sync.test.mjs --name ED-00 --name ED-01 --name ED-02 --name ED-03 --name ED-04 --name ED-05 --name ED-06 --name ED-07
```

- `cases` — весь новый файл, 15 имён. ED-00, ED-01, ED-02, ED-03, ED-04, ED-05, ED-06, ED-07, ED-08, ED-09, ED-10, ED-11, ED-12, ED-13, ED-14.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [отдельный запуск UI](../0000-editor.md#проверка-каталога) с обоими префиксами.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/editor/sync.test.mjs
./dev/f-logic --timeout 1800 test:select --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только ED-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
