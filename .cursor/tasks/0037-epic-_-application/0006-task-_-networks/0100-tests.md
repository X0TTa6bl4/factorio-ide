---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/integration/application/workspace.test.mjs, test/integration/application/documents.test.mjs, test/integration/application/analysis.test.mjs, test/integration/application/simulation.test.mjs, test/integration/application/playback.test.mjs, test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/performance/editor/series.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/integration/application/networks.test.mjs, test/fixtures/application, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, test/fixtures/editor, ui/fixtures/editor, ui/tests, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-networks.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Подготовить окно сетей в фоне

[Контракт и критерии](./0000-networks.md) · [Входы и регрессия](../0000-application.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/integration/application/networks.test.mjs` (integration, default, Chromium).

Проверить выход через настоящий канал и независимо восстановить ожидаемое окно из исходных деклараций, вручную заданных соединений и покадровых сумм. Для игнорирования и resync использовать проверяемый получатель по контракту UI без собственного пересчёта сети. Сформировать участника ↔ на одной красной сети и отдельный зелёный выход. В другом примере два участника на общей сети меняют +12 и −12 на +14 и −14 без смены суммы, затем оба снимают вклад. Для каждого разрешённого перехода проверить адрес через действующий navigate. При stale подтвердить блокировку.

| Критерий | Имя | Подготовка и действие | Независимое ожидание |
|---|---|---|---|
| C1 | `SN-01` | В F до Play запросить сети, раскрыть r.a, повторить с локальной и глобальной регистрациями | Реальные подключения Src и Calc до constructor. Цвет и раздел верны, нет тиковой выдачи до запуска. Глобальные сгруппированы по цвету, красные первыми. |
| C1 | `SN-02` | Смешать глобальные имена a10 и a2, локальные в порядке упоминания, два безымянных устройства и совпадающие имена в разных разделах | Локальный порядок по тексту, глобальный естественный a2 перед a10. Временные номера только для показа, ID и ключи не зависят от подписи. |
| C1 | `SN-03` | Проверить устройство ↔ и зелёный выход. Перейти по соединению и по вкладу. Отдельно два направления на разных сетях | Один connection на пару сеть и устройство. Для ↔ цель входная, для part выходная. На двух сетях две строки с разными адресами. Фактический Source соответствует цвету и направлению. |
| C1 | `SN-04` | Подать разные регистры имени сети, ключа сигнала, ID, русской подписи, типа и качества. Переключить профиль на новом проекте | Сеть, совпавшая целиком, сохраняет каналы. Иначе только совпавшие каналы с родителями. Не смешивать профили, типы и качества при равном имени. |
| C1 | `SN-05` | Запросить оконную середину от part, затем предел списка и выход за него. Развернуть и свернуть строку | Нужные родители один раз. total до ограничения, абсолютный rank и последовательность ключей проверены для каждого окна. За пределами пусто. Каждая смена Query получает новый viewId и Full. |
| C1 | `SN-06` | Пройти компенсацию +12/−12 → +14/−14 → отсутствие частей | В первом и втором случаях две строки part и сумма 0. Обе части обновлены с неизменившейся суммой. После снятия нет прежней строки значения. |
| C1 | `SN-07` | Запросить состояние одного изменившегося устройства и getChanges(base) для отладчика, затем несуществующий ID и недоступную базу | Действительные поля соответствуют принятому тику. Нет выдачи полного проекта или необработанного состояния всех устройств. Неверная цель и gap различаются. |
| C2 | `SN-08` | В одном viewId пройти Full v1, Delta v2, подменённый Full v2 и Full v3. Сделать Back | Равная версия проигнорирована. После v3 положительное приращение version при уменьшении tick, значения ровно восстановленного тика. |
| C2 | `SN-09` | Получить первой Delta, нарушить base либо пропустить версию. Несколько раз доставить повреждённый ряд до ответа | Ранее применённая модель цела. Один resync, правильный Full заменяет окно целиком. Некорректный восстановительный Full даёт явный отказ. |
| C2 | `SN-10` | Заменить ключ A на B одним remove и upsert. В копиях вставить дублированный ключ, отсутствующего родителя, цикл, неверное направление, удаление отсутствующего ключа и пересечение remove с upsert | Исправный ряд применён одним решением с явным удалением исчезнувших детей. При дефекте последнего элемента ноль частичных применений, один resync для текущего потока. |
| C2 | `SN-11` | Начать новый прогон, Reset, заменить схему и вернуть запоздалое прежнее сообщение с более высокой version | На том же viewId версия возрастает, при каждом изменении идентичности обязательный Full. Проверка прав потока до version. Чужой результат не изменяет модель. |
| C2 | `SN-12` | Анализ A → удержанная B → ошибка C по SA-06,07. Проверить также отсутствие первой готовой A | До B нет полупринятого перехода. Для stale новая R и прежний analysisId как происхождение, tick=null, нет чисел. Для пустого состояния нет вымышленной связи. У error показывается последний успешный тик. |
| C2 | `SN-13` | На 1000 сетях P06 изменить одну из них при постоянных окне и раскрытии, повторить обмен компенсирующих вкладов | После начальной базы нет нового Full и чужих строк, набор remove и upsert точно соответствует независимому изменению. Отдельно учтены работа до отправки и размер передачи. |
| C2 | `SN-14` | Сменить раздел и фильтр посреди старого чтения. Вернуть запоздалый ответ, повторить действительный переход из новой модели | Только новый viewId имеет права. Старый ответ не меняет данные или фокус. Новый переход разрешён по актуальной публикации и правильному порту. |

Для SN-13 взять точный [специальный P06](../../../docs/v2/testing/performance.md#tst-005), отдельно от L1000. После снятия наблюдения повторить без инструментирования. Не подменять проверку производителя отрисовкой виджета.

## До реализации

Добавить путь этого файла в `EXPECTED_INTEGRATION_TESTS` по [правилу RUN-F4](../0000-application.md#версии-и-проверки). `test-controls` — только SN-00. В настоящем F сопоставить подключение с источником. В копии удалить одно направление ↔, поменять знак у двух частей и переставить родителя последней строки, сохранив число строк. Сверка отвергает все варианты.

```sh
./dev/f-logic --timeout 300 test:select --file test/integration/application/networks.test.mjs --name SN-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

В 0200 выполнить локальные cases и все остальные проверки в полном составе. В 0300 и на корне выполнить полный перечень.

```sh
./dev/f-logic --timeout 900 test:select --file test/integration/application/networks.test.mjs --name SN-00 --name SN-01 --name SN-02 --name SN-03 --name SN-04 --name SN-05 --name SN-06 --name SN-07
```

- `cases` — весь новый файл, 15 имён. SN-00, SN-01, SN-02, SN-03, SN-04, SN-05, SN-06, SN-07, SN-08, SN-09, SN-10, SN-11, SN-12, SN-13, SN-14.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.

```sh
./dev/f-logic --timeout 1800 test:select --file test/integration/application/networks.test.mjs
./dev/f-logic --timeout 3600 test:select --file test/integration/application/workspace.test.mjs --file test/integration/application/documents.test.mjs --file test/integration/application/analysis.test.mjs --file test/integration/application/simulation.test.mjs --file test/integration/application/playback.test.mjs --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/performance/editor/series.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только SN-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
