---
type: subtask
status: planned
priority: medium
workflow: STANDARD
checks: test-controls
files: test/module/editor/history.test.mjs, test/ui-component/editor/window.test.mjs, test/integration/editor/sync.test.mjs, test/ui-component/editor/assistance.test.mjs, test/integration/editor/browser.test.mjs, test/contract/analyzer/configuration.test.mjs, test/contract/analyzer/topology.test.mjs, test/contract/analyzer/program.test.mjs, test/module/analyzer/assistance.test.mjs, test/integration/analyzer/workers.test.mjs, test/integration/analyzer/execution.test.mjs, test/integration/analyzer/stations.test.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/integration/project/worker.test.mjs, test/integration/workers/simulation.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/module/engine/circuit.test.mjs, test/module/engine/networks.test.mjs, test/contract/engine/simulation.test.mjs, test/contract/engine/constant.test.mjs, test/contract/engine/arithmetic.test.mjs, test/contract/engine/decider.test.mjs, test/contract/engine/selector.test.mjs, test/contract/engine/random-time.test.mjs, test/module/engine/event-program.test.mjs, test/integration/workers/event-port.test.mjs, test/integration/engine/event-runtime.test.mjs, test/integration/engine/event-turns.test.mjs, test/integration/engine/event-faults.test.mjs, test/contract/engine/history.test.mjs, test/contract/engine/checkpoint.test.mjs, test/contract/engine/baseline.test.mjs, test/contract/engine/scheduler.test.mjs, test/browser/smoke.test.mjs, test/performance/editor/series.test.mjs, test/fixtures/editor, test/fixtures/project, test/fixtures/workers, dev/browser-test-profile.mjs, test/browser/playwright-test-setup.mjs, dev/server.mjs, dev/runner-browser-env.mjs, ui/tests, ui/fixtures/editor, test/fixtures/analyzer, test/fixtures/analyzer-stations, test/fixtures/engine-events, test/fixtures/engine-history, data/v1-control, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, test/unit/architecture.test.mjs, test/fixtures/architecture, test/integration/runner-acceptance.test.mjs, test/fixtures/runner-acceptance, test/fixtures/runner-selection, test/unit/smoke.test.mjs, dev/smoke, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24
parent: ./0000-performance.md
created: 2026-12-26
updated: 2026-12-26
---

# 0100. TESTS — Проверить длинную серию ввода и отмену

[Контракт и критерии](./0000-performance.md) · [Входы и регрессия](../0000-editor.md#версии-и-проверки) · [TST-002](../../../docs/v2/testing/strategy.md#tst-002)

## Тест-кейсы

Написать `test/performance/editor/series.test.mjs` (performance, performance-smoke, Chromium). Все строки таблицы нужны в 0200.

### Вход и независимое наблюдение

По [TST-004](../../../docs/v2/testing/workloads.md#tst-004) в профиле base собрать настоящие тексты L30, L100, L300, L1000 и L5000 с группой из десяти устройств. Варианты одним длинным документом и до десяти групп на раздел. Проверить фактическое число устройств N, сетей 3N/10 и событий N/10, роли и каналы на принятых выходах. У L30 это 30,9,3. При готовом запуске сверить контрольный шаг и установившиеся C/D/E=12/8/20, F/H/I=1/1/1, J=3 и смену K. Отдельно взять оригинальный R41 и полный R146 из [0035](../../0035-epic-_-analyzer/0007-task-_-stations/0100-tests.md#полный-состав). Нельзя обозначать другой состав тем же ID.

Для каждой серии записать точные тексты и позиции либо их повторяемое построение и контрольную сумму, длины UTF-8 и UTF-16, строки, виды и настройки. У долгого испытания C06 каждый символ подаётся настоящим вводом в фокусированное поле, без ожидания подтверждения по одному символу. Выполнять последовательно. На 1000 и 10 000 правок до 300 с на отдельный ряд. Набор детерминированный из цифр 0…9 по кругу в тексте комментария. Заключительное добавление вне ряда — известный запрос MUL либо this.messages. с точным местом каретки. Итоговый эталон складывать последовательно из посланных пользователем символов, без использования результата пакетирования. Проверить всё содержимое через Project.read за пределами наблюдения. Сверить отдельно localSeq, промежуточные префиксы и D в каждом решении.

### Структурные проверки

Наблюдать от события через подготовку ключа и чтение геттера до вызова отправки, фактического клонирования, получения, применения и обновления DOM. Выделить отдельно main, каждую роль и порт. Считать чтения буфера и входящих фрагментов в одном проверяемом месте в штатной и испорченной пробе. Обосновать охват прямых и обходных путей, включая полные строковые преобразования. На том же экземпляре перед проверкой каждого датчика выполнить известную операцию с точным приростом, обнулить базу. Сверить результат с неинструментированной ревизией. Пропуск наблюдателя, пустой вход, незанятый исполнитель или несостоявшийся барьер не закрывают измерение.

| Критерий | Имя | Вход и действие | Проверяемый результат |
|---|---|---|---|
| C1 | `EO-01` | L30, L100, L300 обоих видов, R41 и R146. Прогреть окно, изменить один символ у начала, в середине и у конца. Отдельно переждать публикацию | На main 0 обходов всего дерева, сетей и графа, сборок текста целиком, полных чтений для diff, разбора, сериализаций проекта и полных перерисовок. Ровно введённый фрагмент с ограниченными метками. Обычные ответы не возвращают целую схему или индекс. |
| C1 | `EO-02` | На L1000 и L5000 повторить обычный ввод и отдельно вставить одинаковый большой фрагмент. Проверить длинную строку и дальнее Undo из ED-12 | Объём работы при вставке зависит от размера правки и окна, отсутствует дополнительная копия прочего текста. Сравнить поля и байты на одинаковом входе при разном окружении. У Undo в клиентском ответе нет полного applied. |
| C1 | `EO-03` | На подтверждённой чистой базе переместить каретку на соседний токен, за границу окна и между разделами. Проверить обратное выделение и ошибочную позднюю подсветку | 0 текстовых записей, новых ревизий и полных анализов сетей от перемещения. Применены только нужные диапазоны и разрешённая подсказка для новой цели. |
| C1 | `EO-04` | C06. В L100 выполнить ровно 1000 вводов. Задержать первое pending, следующий prepared и одно подтверждение. Отпускать по наблюдаемой позиции | Все 1000 символов по порядку, ни одного дубля. Число местных изменений выросло на 1000, не требовать 1000 D. На каждый пакет снята только собственная граница. Последняя помощь совпала с курсором. |
| C1 | `EO-05` | На L300 выполнить отдельно 10 000 вводов. Во время незавершённой отправки сменить документ, ввести отличимый символ там и вернуться. Для второго вида поменять роли | В первом документе ровно 10 000 новых символов, во втором один. Независимые последовательности, обе действующие D известны, каретка и актуальное меню у последней выбранной цели. Ни одна старая выдача не возвращает фокус. |
| C1 | `EO-06` | По одной в контрольной копии добавить полное чтение буфера, обход дерева, скрытую передачу снимка и перемонтаж с сохранением текста и фокуса | Каждый дефект отклонён соответствующим счётчиком при верном финальном тексте. Подмена порядка двух символов или повтор префикса выявляется отдельно по содержимому. |
| C2 | `EO-07` | C01, C05. Начать реальную долгую проверку A и сменить запрос 100 раз при занятой полосе. Параллельно подтвердить очередную местную правку | На полосу один активный и один последний ожидающий. Промежуточные запросы не стартуют и не заполняют очередь получателя. Приняты все текстовые изменения. |
| C2 | `EO-08` | C02. Восстановить условия [AW-12](../../0035-epic-_-analyzer/0005-task-_-workers/0100-tests.md#наблюдение-за-работой), начать полный анализ и в отдельном опыте длинное форматирование. На барьере после первой порции нажать клавишу при остатке от десяти блоков | В atomic после сигнала не больше одного дополнительного блока, в cooperative отдельно учтены действия до приёма, после обработки Cancel не начинается ни один новый блок. Старый проход не завершён полностью. Ни одна замена от него не принята. |
| C2 | `EO-09` | C03, C04, C07. Отменить до записи кеша, до отправки и после отправки до применения. Отдельно сменить позицию, вид и документ, подтвердить завершение другого канала | Сохранён прежний корректный кеш в первом случае. Старое сообщение не меняет ни одну поверхность, фокус и каретка остаются у новой цели. Независимая работа не отозвана. Следующий результат совпал с чистым. |
| C2 | `EO-10` | В испорченной копии дочитать все элементы A и скрыть ответ, отдельно принять старый ответ после новой выдачи и допустить третье ожидание | Реальное наблюдение отклоняет каждую подмену независимо от видимого результата. До и после контроля тот же корректный сценарий проходит. |

### Независимые измерения

Подготовить `test/fixtures/editor/timing.mjs` с двумя статическими тестами EZ-01 и EZ-02 вне автоматического обнаружения. Выполнить команду timing отдельно от покрытия, барьеров и подробных счётчиков. Использовать [методику](../../../docs/v2/testing/performance.md#методика-сравнения), фактическую версию образа и production. Раздельно Chromium 1440×900 и 390×700 с касанием, переносом и замедлением CPU 4×. На каждый режим atomic и cooperative. Физическое устройство не подменять эмуляцией.

- EZ-01. На каждом варианте EO-01 отдельно конфигурация и события. Для P02 измерить от обычного ввода до конца обработчика, первого rAF с новым текстом, применения подсказки и видимой подсветки, у каждой свой конец. Для точных позиций 0, середина и length перед началом выбрать допустимые границы UTF-16. Дополнительно заранее зафиксировать ближайший контекст с заведомо непустой выдачей на тех же участках. При отсутствии допустимых подсказок на самом краю не считать пустой ответ измерением их применения. Записать фактические позиции и не смешивать разные варианты. Отличать rAF от наблюдения физического кадра.
- EZ-02. На тех же долгих операциях EO-08 без барьера послать настоящий ввод после сообщения об активной порции. На одной шкале отправителя измерить от отправки отмены до извещения о готовности исполнителя для актуальной операции. Проверить действительную занятость A в момент сигнала, отдельно старт и точный ответ следующей работы. Время ожидания планового запуска после ввода не прибавлять ко времени освобождения.
- До серий проверить, что бракованные повторы не проходят контроль. На каждый вариант 5 прогревов и 3 серии по 20, пары чередовать, восстанавливать данные вне интервалов. Приложить 60 сырых наблюдений, число и причины исключений, медиану, p95 как 57-е значение по возрастанию и максимум. Повторить загрязнённые пары целиком. Не исключать ошибки продукта. Если сравнимой прежней версии нет, представить исходную серию V2 без заявления об ускорении. До согласованной калибровки [TST-006](../../../docs/v2/testing/performance.md#tst-006) фиксировать фактические отклонения.

## До реализации

Добавить путь этого файла в `EXPECTED_PERFORMANCE_TESTS` по [правилу RUN-F4](../0000-editor.md#версии-и-проверки). `test-controls` — только EO-00. На нативном поле и действующих каналах измерить известный прирост датчиков, различить первую порцию и её отсутствие. В контрольном ряде подменить текст при сохранённой длине, нарушить порядок событий rAF и убрать начало активной отмены. Каждый дефект отклоняется явно. До оптимизации выполнить исходные EO и timing, зафиксировать рабочую ревизию и отклонения.

```sh
./dev/f-logic --timeout 300 test:select --file test/performance/editor/series.test.mjs --name EO-00
```

На исходном продукте выполнить также полные cases, regression, architecture и registry из перечня ниже. Для каждого нового требования записать RED с расхождением либо явное отсутствие входа и рабочую проверку на испорченном примере. Сохранить исходные результаты регрессии отдельно. Загрузку будущего API ограничить его кейсами. Контроль повторить на подключённом маршруте, не меняя рабочие файлы ради сбоя. Материалы в `media/0100/`.

## Итоговый GREEN

Для 0200 выполнить полные cases, regression, architecture, registry и catalog. В 0300 и на корне дополнительно выполнить timing целиком. Сверить [образ](../../../../dev/versions.env) и фактический состав запусков EZ-01 и EZ-02 по вариантам. Для длинных серий синхронно дождаться окончания.

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 14400s node --test test/fixtures/editor/timing.mjs
```

- `cases` — весь новый файл, 11 имён. EO-00, EO-01, EO-02, EO-03, EO-04, EO-05, EO-06, EO-07, EO-08, EO-09, EO-10.
- `regression` — предыдущие файлы целиком из команды ниже со всеми контролями.
- `architecture` — весь файл с CA-01–04 и всеми действующими границами.
- `registry` — ровно RUN-F4 с независимым составом и журналом дочернего запуска.
- `catalog` — [отдельный запуск UI](../0000-editor.md#проверка-каталога) с обоими префиксами.

```sh
./dev/f-logic --timeout 1800 test:select --file test/performance/editor/series.test.mjs
./dev/f-logic --timeout 1800 test:select --file test/module/editor/history.test.mjs --file test/ui-component/editor/window.test.mjs --file test/integration/editor/sync.test.mjs --file test/ui-component/editor/assistance.test.mjs --file test/integration/editor/browser.test.mjs --file test/contract/analyzer/configuration.test.mjs --file test/contract/analyzer/topology.test.mjs --file test/contract/analyzer/program.test.mjs --file test/module/analyzer/assistance.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/integration/analyzer/execution.test.mjs --file test/integration/analyzer/stations.test.mjs --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs --file test/integration/project/worker.test.mjs --file test/integration/workers/simulation.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/module/engine/circuit.test.mjs --file test/module/engine/networks.test.mjs --file test/contract/engine/simulation.test.mjs --file test/contract/engine/constant.test.mjs --file test/contract/engine/arithmetic.test.mjs --file test/contract/engine/decider.test.mjs --file test/contract/engine/selector.test.mjs --file test/contract/engine/random-time.test.mjs --file test/module/engine/event-program.test.mjs --file test/integration/workers/event-port.test.mjs --file test/integration/engine/event-runtime.test.mjs --file test/integration/engine/event-turns.test.mjs --file test/integration/engine/event-faults.test.mjs --file test/contract/engine/history.test.mjs --file test/contract/engine/checkpoint.test.mjs --file test/contract/engine/baseline.test.mjs --file test/contract/engine/scheduler.test.mjs --file test/browser/smoke.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
```

## Критерии приёмки

- [ ] `test-controls` выполняет только EO-00. Контрпример обнаружен, причина проверена.
- [ ] Каждому критерию соответствуют воспроизводимый вход, независимое ожидание, исходная проверка и команда. Продуктовые файлы не изменены.
