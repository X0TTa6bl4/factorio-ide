---
type: fix-up
status: done
priority: high
created: 2026-12-21
updated: 2026-12-22
parent: ./0000-background-analysis.md
predecessor: ./0400-editor-worker.md
---

# 0401. Повторная приёмка подключения редактора

[Контракт 0400](./0400-editor-worker.md) · [Точки наблюдения](./0400-editor-worker.md#наблюдение-за-применением) · [Разрешённые файлы](./0400-editor-worker.md#разбор-исходного-снимка)

**Единственное задание нового цикла — этот файл.** `predecessor` указывает исправляемый открытый шаг. Вход — принятый 0300 и снимок `fef547e`. Не жди закрытия 0400. Номера 01–15 TESTS и 01–02 IMPLEMENTATION по 0400 остаются историей. Не запускай старый маршрут. Управляющий использует путь 0401 для обоих этапов, route и манифеста по [схеме 3+3](../../../skills/sequential-task-launch/launch.md#выбор-исполнителя). Все пункты ниже входят в одну приёмку. При старте открой раздел 1 и границы TESTS из 0400. При возврате открывай только затронутую группу и её критерий. Исторические отчёты нужны лишь для разбора конкретного расхождения. Управляющий проверяет маршрут из корня проекта перед выдачей задания.

```sh
python3 -B .cursor/scripts/task_queue.py route --path .cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/0401-editor-verification.md --stage TESTS
```

## 1. Окружение

Первый короткий шаг TESTS. Работай только с тестовым окружением. В третьем цикле все пять BG ожидали по 120 с при `bridgeInstalled=false`. Проверь фактические флаги после инициализации. Браузерный профиль раннера подключает `playwright-test-setup.mjs` даже без явного вызова fast в тесте. `fastAnalysisInitScript` устанавливает `__configAnalysisNoWorker=true`. При нём страница не создаёт мост. Устрани конфликт в источнике выбора режима, не полагайся на порядок двух конкурирующих init-скриптов.

| Профиль | Выбор и признак готовности |
|---|---|
| Рабочий | CUT-02, BG-01–05, реальные BG-READY, PAINT-04 с настоящим Worker и все открытия, доказывающие публикацию через мост. Изолированный контекст, Worker включён, штатные 1000 мс. Для реального пути подтверди создание Worker и обмен. Применяй [готовность 0400](./0400-editor-worker.md#готовность-и-неполный-ввод). |
| Управляемый | Сценарии гонок используют задержку доставки настоящего или контролируемого сообщения на границе транспорта. Фиксируй фактический профиль. У стенда 0 мс изменяет только debounce, Worker остаётся включён. |
| Локальный UI | Явный fast без Worker допустим только для изолированных проверок UI, не доказывающих публикацию. Жди конкретный UI-эффект на загруженной фикстуре. Для проверки публикации в том же файле выдели рабочий контекст. Никогда не выбирай fast автоматически при отсутствии моста. |

Исправь общие открытия `configure-page`, `combinator-run-index`, `incremental-editor-paint` и `shared-run-cleanup`. Сохрани по одному рабочему открытию через каждый помощник с реальным мостом. В короткой выборке ниже каждое браузерное открытие использует этот режим. Прогон без Worker не засчитывается за это открытие. Сверь профиль, URL, ключ хранилища и схему. Закрывай страницу, контекст и браузер при любом исходе.

**Бюджет ожидания.** Заведомо неверный профиль, ошибка загрузки, явный отказ транспорта или отсутствующий обязательный мост после завершённой инициализации дают немедленную диагностическую ошибку. До завершения инициализации отсутствие моста ещё не доказывает сбой. Для обычного UI-условия начни с 5 с, для открытия и свежего ответа — с 10 с, для подтверждённо тяжёлой фикстуры — с 30 с. Это предел отдельного ожидания. Общий предел теста должен дать вложенным ожиданиям завершиться и оставить время на диагностику и очистку. Для увеличения срока предъяви длительность успешного контрольного случая и причину. Не сокращай продуктовые 1000 мс. Не глотай тайм-аут и не повторяй тот же запуск вслепую.

При сбое выведи URL, профиль, последнее достигнутое действие, ожидаемую и принятую сессии/ревизии, requestId, pending, наличие и готовность моста, состояние кнопки и число сетей. При первой общей ошибке открытия не запускай остальные файлы с тем же помощником до разбора. Такие кейсы остаются непроверенными.

**Минимальная выборка.** Запускай строки отдельно в указанном порядке. Проверяй результат каждой. Если изменён только один помощник, повторяй его строку и зависимые сценарии. До исправления общей причины не запускай целиком configure-page и PAINT.

```sh
./dev/f-logic test:select --file test/unit/analysis-worker-surfaces.test.mjs
./dev/f-logic test:select --file test/integration/runner-browser.test.mjs
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs --name "BG-01: лёгкий ввод без inspectSectionsWork и recalc"
./dev/f-logic test:select --file test/browser/configure-page.test.mjs --name "запуск, шаг и отказ ошибочной схемы"
./dev/f-logic test:select --file test/browser/combinator-run-index.test.mjs --name "метки видны только во время прогона и не попадают в текст"
./dev/f-logic test:select --file test/browser/shared-run-cleanup.test.mjs --name "многосекционный прогон очищается тем же способом"
./dev/f-logic test:select --file test/browser/incremental-editor-paint.test.mjs --name "PAINT-04 Worker (настоящий): две правки без устаревшей диагностики"
```

- [x] Неверный профиль обнаруживается до долгого ожидания. Отдельный отрицательный контроль не принимает старую панель за готовую. Подтверждены изоляция RUN-04 и профили открытий. Для ошибки продукта укажи точную остановку по правилам допуска ниже.

## 2. Проверки контракта

Сохрани существующие имена пяти автоматических ID. При повторе запускай только изменённую группу и её затронутых потребителей. Для `--name` передавай полное имя. `--list` подтверждает выбор файлов, факт исполнения по имени проверяй в логе. На обеих стадиях применяй одинаковые критерии [матрицы 0400](./0400-editor-worker.md#проверка).

**CUT-02.01 и T03.** Сначала доведи до GREEN unit-проверки из раздела 1. Сравнение должно быть доступно без запуска браузера. На фиксированных входах A/B для каждого потребителя покажи успех B, отказ одного устаревшего среза при остальных B и отказ без записи. Отдельно проверь одинаковую пустую диагностику A/B, неверную строку при правильной версии карты и допустимое переиспользование. Эталонные значения задай из схемы до чтения факта. Не подставляй наблюдаемый fingerprint подсказки в собственный эталон.

Для Chromium подготовь положительный сценарий и четыре существующих отрицательных. Выполняй их через тот же код сравнения, что и положительный. Для отрицательного случая изолированно подай сохранённое значение A со своим происхождением вместо B на вход проверяемого потребителя либо на вход сравнения реальных снимков этого потребителя. В отчёте явно различай два способа. Сохрани настоящие данные остальных трёх. Перезапись ключа или удаление записи вместо подмены значения не доказывает отказ. В idle проверь отсутствие меток, активную карту проверяй в прогоне. После изменения наблюдений запусти первую строку и четыре негатива.

```sh
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs --name "CUT-02.01 — Chromium без fast изменить реальный порт; Worker, ID и единая ревизия"
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs \
  --name "T03 chromium negative — панель устарела (DOM)" \
  --name "T03 chromium negative — диагностика устарела (DOM)" \
  --name "T03 chromium negative — индекс устарел (DOM)" \
  --name "T03 chromium negative — подсказки устарели (DOM)"
```

**CUT-02.02 и CUT-02.03.** Проверка ввода должна уметь заменить и `red_1`, и незавершённое `red_`. После действия проверь точный текст. Не исправляй его при ожидании. Для PAINT раздели управляемый порядок и реальную работу Worker.

```sh
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs --name "CUT-02.02 — незавершённый порт: связь сохранена до валидной правки"
./dev/f-logic test:select --file test/browser/background-project-analysis.test.mjs --name "BG-04: незавершённый порт не обнуляет панель до валидной правки"
./dev/f-logic test:select --file test/integration/analysis-worker.test.mjs --name "CUT-02.03 — две быстрые правки с Worker: PAINT-04 не откатывает свежую ревизию"
./dev/f-logic test:select --file test/browser/incremental-editor-paint.test.mjs \
  --name "PAINT-04 Worker: отложенный ответ не откатывает свежую ревизию" \
  --name "PAINT-04 Worker (настоящий): две правки без устаревшей диагностики"
```

**BG-READY.01 и BG-READY.02.** Удержи ответ B до проверки отклонения A. Ожидаемую B зафиксируй при вводе. Нельзя ждать ещё одну публикацию после уже принятой B. Откажись от `deliverStaleForTest` и ожидания роста журнала как единственного условия. Перенеси проверки I06 с planner на состояния моста и наблюдаемую готовность. Сохрани проверку неправильного ключа черновика.

**I04 и I06, решение 22 декабря 2026.** Контракт — [стартовый пример на `/`](./0400-editor-worker.md#стартовый-пример-на--и-чужой-ключ-черновика). Прежний TESTS PASS review 5 и манифест `c23652029f0bd00af6bcd74946e3cc6223ea6b48dffa18ce3719be91a5fecf5a` утратили силу: меняются утверждённый тест I06 и план проверок. Счётчики, сводки и прежние результаты сохраняются. Задание возвращается на TESTS. Продукт не прячет панель ради `networkCount === 0`.

I04. На `/` и `/factorio-ide/` без собственного черновика, после готовности анализа и до Play, панель показывает сеть `red_1` из `CONFIGURATION_EXAMPLE`. Наблюдение добавь в тест «корень показывает редактор, прогон и две сети одного сигнала» либо в отдельный тест того же открытия. Проверь имя сети, а не только число блоков.

I06. Тест `BG-READY.I06 — корень: без draftKey pathname схема не подхватывается` одновременно подтверждает шесть пунктов контракта 0400. Ожидание фактической готовности заменяет `waitForTimeout(1500)`. Принадлежность сети примеру проверяй по видимому `red_1` и по отсутствию сетей и метки чужой фикстуры.

Сверка эквивалентных условий на снимке возврата: утверждение пустой панели есть только в этом тесте I06. `BG-READY.01` и `openEditorEntry` открывают страницу с собственным черновиком фикстуры под верным ключом и ждут сети этой фикстуры. Это другое начальное условие, его не меняй на ожидание стартового примера. Тест `BG-READY.I06 — pending только через metrics и мост` пустую панель не требует.

```sh
./dev/f-logic test:select --file test/integration/analysis-ready.test.mjs --name "BG-READY.01 — открыть / и configure, старый ответ не завершает ожидание"
./dev/f-logic test:select --file test/integration/analysis-ready.test.mjs --name "BG-READY.02 — debounce 1000 и 0 мс: режимы различены, не planner recalc"
./dev/f-logic test:select --file test/integration/analysis-ready.test.mjs --name "BG-READY.I06 — корень: без draftKey pathname схема не подхватывается"
./dev/f-logic test:select --file test/browser/configure-page.test.mjs --name "корень показывает редактор, прогон и две сети одного сигнала"
```

### Контроль стенда

Сделай один контроль совместимости на текущем снимке до ревью TESTS. В IMPLEMENTATION повтори на исправленном снимке, если изменились входы или прежний контроль не прошёл. Из корня проекта подготовь **отдельную копию** с текущими изменениями, включая новые файлы. Сверь копию с рабочими входами. Укажи версию, фактический `pwd` и пути выходов. Ниже команды выполняются последовательно в одной оболочке. Перед Docker проверь успешное копирование, отличие пути от рабочего дерева и отсутствие другого тестового контейнера.

```sh
repo="$PWD"
copy=$(mktemp -d) && test -n "$copy" && test "$copy" != "$repo" &&
out="$repo/.cursor/tasks/0023-epic-_-architecture-migration/0009-task-_-background-analysis/media/0401/tests/measurements" &&
mkdir -p "$out" &&
run=$(mktemp -d "$out/topology.XXXXXXXX") &&
rsync -a --exclude=.git --exclude=node_modules --exclude=.env --exclude='.env.*' --exclude=dev/artifacts --exclude=coverage --exclude=media/ "$repo/" "$copy/" &&
cd "$copy" && test "$PWD" != "$repo" && pwd
```

В IMPLEMENTATION замени `/tests/measurements` на `/implementation/measurements` до создания каталога. При ошибке подготовки остановись. Не запускай команду на рабочем дереве. Проверь `test "$PWD" = "$copy" && test -d "$run"` непосредственно перед запуском.

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -e EDITOR_TIMING_REPS=1 -e EDITOR_TIMING_WARMUP=0 \
  -e F_LOGIC_TOPOLOGY_TIMING_OUTPUT=/results/timing.json \
  -e F_LOGIC_TOPOLOGY_TIMING_LOG=/results/run.log \
  -e F_LOGIC_TOPOLOGY_TIMING_WRITE_LEGACY=0 \
  -v "$PWD:/workspace" -v "$run:/results" -w /workspace \
  f-logic-dev:1.56.1 node test/browser/performance/editor-timing/topology-debounce-timing.mjs
```

Вернись в `"$repo"`. Убедись, что открылась схема фикстуры, различимы оба режима и исторические результаты 0020 не изменены. Сохрани журнал при любом исходе. При падении до второго режима предъяви отдельный контроль его настройки. Парные серии здесь не требуются.

## Допуск к реализации

- [x] Для каждого ID предъявлены тест, наблюдаемое утверждение, исход, режим и контроль. Сверены эквивалентные исходные условия и ожидания с существующими тестами. Укажи прежние и новые имена и фактические пути по [реестру](../pilot-test-inventory.md).
- [x] Зелёные unit-контроли и исправный стенд различают успех, нарушение и непригодную проверку. В TESTS допустим **RED продукта**, включая отсутствие предусмотренного наблюдения. Покажи точный вход, ожидаемое и фактическое значение, место отсутствующего подключения и проходящий контроль на тех же правилах сравнения. Если из-за этого Chromium-негатив пока недостижим, укажи зависимость и предъяви его код и работающий контроль на данных. Не объявляй его зелёным.
- [x] Ревьюер блокирует дефект проверки, противоречие, скрытый пропуск, ложный успех, неподтверждённую причину RED, подмену режима или неполный состав. Сам по себе ожидаемый дефект ещё не исправленного продукта не блокирует TESTS. Тайм-аут без локализации, чужая фикстура и запуск стенда из рабочего дерева непригодны. При повторе передавай только изменения и оставшиеся блокеры.
- [x] Для манифеста передай все файлы итоговой выборки, каталоги `test/fixtures/analysis-worker/` и `test/fixtures/analysis-ready/`, помощники готовности, стенд, используемые фикстуры, профили, preload, реестр и настройки отбора. Не включай `pages/`, `src/`, изменяемые документы, результаты и логи. После TESTS PASS и успешных save/check реализация идёт по [разбору снимка](./0400-editor-worker.md#разбор-исходного-снимка). Изменение утверждённых тестов возвращает задание на TESTS без сброса счётчиков.

## Итоговый GREEN

После локальных исправлений прогони все случаи перечисленных файлов целиком. Сначала сверь команду с `--list`. Включены пять потребителей прежнего DOM, все PAINT-04, T03, I06, проверки раннера и регрессия 0100–0300. Шестой потребитель — [стенд](#контроль-стенда). Для изменения подключения контроллера сначала проверь module/analysis-controller, integration/analysis-recovery, contract/analysis-graph и оба unit/editor из этой команды, затем соответствующую группу раздела 2. При правке профиля или реестра первыми запусти `./dev/f-logic test:select --file test/unit/runner-selection.test.mjs --file test/integration/runner-browser.test.mjs`. Не повторяй полный список на каждое замечание.

```sh
./dev/f-logic test:select --file test/unit/analysis-worker-surfaces.test.mjs \
  --file test/unit/runner-selection.test.mjs \
  --file test/integration/runner-browser.test.mjs \
  --file test/integration/analysis-worker.test.mjs \
  --file test/integration/analysis-ready.test.mjs \
  --file test/module/analysis-controller.test.mjs \
  --file test/integration/analysis-recovery.test.mjs \
  --file test/contract/analysis-graph.test.mjs \
  --file test/unit/editor/config-analysis-host.test.mjs \
  --file test/unit/editor/config-analysis-transfer.test.mjs \
  --file test/browser/background-project-analysis.test.mjs \
  --file test/browser/incremental-editor-paint.test.mjs \
  --file test/browser/combinator-run-index.test.mjs \
  --file test/browser/configure-page.test.mjs \
  --file test/browser/shared-run-cleanup.test.mjs
```

- [x] Все пять ID подтверждены на текущей версии. Обязательны реальное применение B, четыре отдельных отказа Chromium, фактическое отклонение A и успешный контроль стенда. В IMPLEMENTATION нет допустимого RED, отмен и пропусков. Нет активных обращений к прежнему planner в потребителях, ожиданиях или стенде. Повторный render не выполняет `prepareEditorTopology → sync`.
- [x] Записаны команды, профили, результаты по ID и ссылки на доказательства в `media/0401/<этап>/` по назначению. Оба вердикта относятся к 0401. После подтверждения управляющего закрой 0401 и 0400 через `task_status.py` отдельно. Далее [0500](./0500-tests.md) получает собственный манифест по 0000.

## Результаты

- Карта пяти ID и регрессии TESTS — [media/0401/tests/id-results.md](./media/0401/tests/id-results.md)
- TESTS PASS и `media/0401/tests/manifest.json` — черновик iteration 5, preview SHA256=`c23652029f0bd00af6bcd74946e3cc6223ea6b48dffa18ce3719be91a5fecf5a` (35 файлов); PASS подтверждён управляющим. Это одобрение утратило силу 22 декабря 2026: решение по I04/I06 возвращает задание на TESTS. Сводки `grok-0401-tests-01`…`05` и манифест review 5 сохраняются как история.
- IMPLEMENTATION ит.3 — [id-results.md](./media/0401/implementation/id-results.md): **I03/I04 сняты** (02); **I06 RED** (networkCount vs heavy на `/`); `iter17b-portion-B-ids.log`, `iter17-stand.log`; 0400/0401 **не закрыты**. Сводки `grok-0401-implementation-01`…`03` сохраняются.
- Возврат на TESTS после решения архитектора: ожидаются новые результаты I04 и I06, повторное ревью TESTS и новый манифест. Прежние GREEN с неизменными входами можно сохранить со ссылкой.
- TESTS возврат I04/I06 — [id-results.md](./media/0401/tests/id-results.md): контрпример I06 [iter6-i06-before.log](./media/0401/tests/contract/iter6-i06-before.log); после правки проверок I06 [iter6-i06.log](./media/0401/tests/contract/iter6-i06.log), I04 [iter6-i04.log](./media/0401/tests/contract/iter6-i04.log); согласованность [iter6-i04-i06.md](./media/0401/tests/evidence/iter6-i04-i06.md). Продукт не менялся. 0401 и 0400 не закрыты.
- TESTS PASS review 6 — [grok-0401-tests-06.md](./media/0401/tests/reviews/grok-0401-tests-06.md), манифест `media/0401/tests/manifest.json` SHA256=`e912d3881baf95a8da65b153031bacd0603d043b055dae883d7257000e9dba1c`, check ok.
- IMPLEMENTATION ит.18 — [id-results.md](./media/0401/implementation/id-results.md): E01/I06 снят; I04/I06 GREEN; полный GREEN 140/140 [iter18-full-green.log](./media/0401/implementation/contract/iter18-full-green.log); стенд [iter18-stand.log](./media/0401/implementation/measurements/iter18-stand.log). Продукт и утверждённые тесты не менялись.
- Приёмка 0401 подтверждена управляющим после двух PASS. TESTS: [grok-0401-tests-06.md](./media/0401/tests/reviews/grok-0401-tests-06.md), манифест SHA256=`e912d3881baf95a8da65b153031bacd0603d043b055dae883d7257000e9dba1c`. IMPLEMENTATION: [grok-0401-implementation-04.md](./media/0401/implementation/reviews/grok-0401-implementation-04.md). Корень 0009 остаётся в работе; к 0500 не переходили.
