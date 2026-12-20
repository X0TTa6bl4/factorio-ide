CHANGES_REQUIRED `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0300-tests-01.md`

# Grok: TESTS 01 — 0023/0001/0300

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0300-worker-and-input.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 01
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущая сводка этого этапа:** нет (первое ревью TESTS 0300). После самостоятельной проверки открыты история корня [grok-0000-tests-03.md](./grok-0000-tests-03.md) и [grok-0000-tests-05.md](./grok-0000-tests-05.md) только как контекст требования «После ревью 03» в шаге 0300. Сводки 0100/0200 к критериям BASE-02.01/02.04 не относятся.
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`. Evidence [0300-tests-evidence.md](./0300-tests-evidence.md) sha256 `53ea9f1a5ff986288a95fd023edf70f9ead5bf91057b9d00577835b643a99906`. Probe [worker-mode-probe.json](./worker-mode-probe.json) `capturedAt` 2026-12-20T00:24:01.353Z sha256 `c875f71be6d60188cafbc4e6734d061e53ec3e3fa10aa0a7e300ef8af51a3cee`. Control [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) `capturedAt` 2026-12-19T23:27:21.578Z sha256 `4d2d5ad825b266454be638f1b8ff5dac2e4346ed69144718252231b7bbcc350b`, `runContext: host-working-tree`. Verify [baseline-protocol-verify.json](./baseline-protocol-verify.json) 2026-12-20T00:24:14.353Z, `sha256Match: true`, `controlGreen.pass: true`. Контроли [verify-worker-mode-probe-control.json](./verify-worker-mode-probe-control.json) и [verify-port-space-control.json](./verify-port-space-control.json) от 2026-12-20T00:24:14Z.
- **Область diff:** методика и контроли шага 0300 в `media/` задачи 0001. Продуктовый код и продуктовые тесты не менялись. Контрольные скрипты, которые перезаписывают JSON, ревьюер не запускал. Хеши, журналы и исходники сверены чтением. Перед осмотром `docker ps --no-trunc`: тестового `f-logic-dev` нет, работают только `app` и paused `rabbitmq`.

На TESTS шаг обязан предъявить методику BASE-02.01 и BASE-02.04 с положительным и отрицательным контролем. 30 повторов относятся к 0500. Готовая реализация не требуется. Утвердить этап нельзя: методика всё ещё принимает вспомогательный `checkSection` как доказательство принятия результата проекта, а контрольный журнал порта/пробела переиспользован с host при конкурирующих контейнерах и без раздельных интервалов debounce/публикации.

## Полная проверка текущей версии

Сначала сверка с нуля по шагу 0300, родителю 0001, `protocol.md`, probe, драйверу, validation, verify, фикстурам и предъявленным JSON.

Хеши методики, совпадающие с evidence и копией `isolated-snapshot/tree`:

| Файл | sha256 |
|---|---|
| `protocol.md` | `9d482e6e9388c3828c9c9d2507d15aee0aa4dec8bc01ab9f4198616d2d1bdd0d` |
| `baseline-performance-protocol.mjs` | `f3c08a91e1a98b8fa90ae91bb2b49cf0ce858682b06709dad1e978a5aca25a8a` |
| `worker-mode-probe.mjs` | `6b7809860f2f02322800815a8a041b26228e5cab42c7d2428d407096fbf30eee` |
| `baseline-protocol-verify.mjs` | `f04f2606860682f81278ec56ff4b198cf30a815db86b9a83a040dee8a69bc1da` |
| `baseline-protocol-validation.mjs` | `27d8fd8eb184566af5cbe1d9249f309c3016630682391dbebd02b920f4a9e2e5` |
| `baseline-protocol-dom.mjs` | `c596a6bedc539848fcbc2115b28192d09195891fa29edae48a0888176b148790` |
| `baseline-protocol-fixtures.mjs` | `d9bde62113436ebd01332545933992e4ddedaa5cdfeff8fbabfa3522f974cf12` |

Продуктовые входы probe совпадают со снимком: `src/config-analysis-host.js`, `pages/configure/page.js`, `src/config-editor.js`, `src/incremental-topology.js`, `data/examples/rail-stations-dispatcher.f-logic-draft.json`, `test/browser/fast-analysis-hooks.mjs`.

Рабочий путь принятия топологии после правки документа — `pages/configure/page.js`: `configAnalysis.inspectProject({ revision: targetRevision, snapshot })` и сверка `outcome.revision !== targetRevision`. `checkSection` в `src/config-editor.js` проверяет текст секции и сам по себе не публикует граф.

### Покрытие по ID

| ID | Утверждение | Что должно ловить | Факт на TESTS 01 |
|---|---|---|---|
| BASE-02.01 | Рабочий Chromium: реальный Worker, запрос и ответ одной актуальной ревизии, таймер 1000 мс; отдельно legacy без Worker. Для rail — реальный запрос анализа к изменённому документу | Ложный Worker; принятие чужой/старой ревизии; доказательство только через `checkSection` | Probe production: `workerCreated: true`, `revisionMatch: true`, `effectiveDebounceMs: 1000`. Preload: `workerCreated: false`, `noWorkerFlag: true`. Сценарий probe: `import rail-stations-dispatcher + checkSection on configure`. Документ после загрузки не меняется. Protocol `workerProduction`: `usedCheckSection: true`, `inspectProjectAvoided: true`. Отрицательный контроль ловит только `workerCreated = false`. |
| BASE-02.04 | Порт `red_1→red_2` и связь; пробел сохраняет граф; восемь случаев 390/1440 × 0/1000; отдельно ввод, фактический debounce и публикация; пауза не доказывает готовность | Неизменённый порт; потерянная связь; смена рёбер от пробела; sleep вместо ожидания публикации | В control journal все 8 строк есть. Порт: `red_1→red_2`, `revision` 1→2, `acceptedLinkOnRed2: true`. Пробел: digest рёбер и структурный digest совпали. `inputMs` записан. `publicationWaitMs` у порта ≈1054/1050 при 1000 мс и ≈40/47 при 0 мс; у пробела при 1000 мс равен 2 и 4 мс. Полей `debounceWaitMs` / отдельной публикации нет. `waitForPortPublication` ждёт `revision > before` и `pending === ""`. Состояние Worker в восьми строках не записано. |

Сохраняемое поведение: исходный GREEN контрольного журнала допустим только вместе с контролем, который ловит ошибку. Текущие валидаторы зелёные на предъявленном журнале, но не требуют `inspectProject`, изменённый rail-документ, раздельный debounce и происхождение isolated-прогона.

### Согласованность ожиданий

Противоположных утверждений при одинаковых входе, режиме и моменте наблюдения нет.

- Probe/protocol production ждут Worker и debounce 1000; preload ждёт отсутствие Worker и debounce 0. Это разные профили, различие объяснено `fast-analysis-hooks.mjs`.
- Порт требует смену `red_1→red_2` и новую связь; пробел требует прежний состав рёбер. Разные действия.
- `validatePortJournal` / `validateSpaceJournal` и `verify-port-space-control.mjs` согласованы между собой: оба принимают текущие 8 строк.
- Конфликт методики с шагом: probe, `workerProduction` и evidence считают пару revision `checkSection` достаточным положительным контролем BASE-02.01. Шаг 0300 прямо говорит, что вспомогательный `checkSection` сам по себе не подтверждает принятие результата проекта. Это не два теста с разными числами, а методика, которая закрывает критерий более слабым наблюдением.

Совместимый дубль: свежий host probe 00:24:01Z и более ранний probe 23:21:57Z дают те же флаги Worker/revision/`checkSection`. Содержание совпадает, происхождение и время различаются.

## Сверка прошлых замечаний

Отдельных сводок TESTS 0300 нет. Требование шага «После ревью 03» на текущей версии не закрыто: rail по-прежнему не связан с `inspectProject` изменённого документа; isolated-копия probe JSON осталась от 2026-12-19T23:21:57.285Z.

## Блокеры

Порядок — по причине: сначала наблюдаемое доказательство Worker на изменённом rail, затем происхождение контрольного журнала, затем раздельные интервалы BASE-02.04. Правка скриптов после возможного PASS вернула бы шаг на TESTS, поэтому методику нужно закрыть сейчас.

### 1. BASE-02.01 — `checkSection` после загрузки rail не доказывает принятие результата проекта

- **Что и где сломано.** `media/worker-mode-probe.mjs` строки 43–62: после `"Код проверен"` читается текущая revision и вызывается `host.checkSection({ revision, text })`. Порт не меняется, `inspectProject` не вызывается, ответ не привязан к новому документу. `media/baseline-performance-protocol.mjs` строки 723–741 и 914–917: тот же вспомогательный вызов, флаги `usedCheckSection: true`, `inspectProjectAvoided: true`. `verify-worker-mode-probe-control.mjs` принимает `revisionMatch` этой пары. Evidence сам откладывает `inspectProject` на IMPLEMENTATION. Рабочий путь публикации графа — `pages/configure/page.js` строки 1167–1176: `inspectProject` и отказ при `outcome.revision !== targetRevision`.
- **Основание.** BASE-02.01: открыть контрольный проект, изменить существующий порт и сопоставить сообщения Worker с принятием результата. Шаг 0300: для `rail-stations-dispatcher` привязать реальный запрос анализа и его ответ к изменённому документу; `checkSection` сам по себе недостаточен.
- **Первый шаг.** В probe и в `workerProduction` после открытия rail изменить существующее поле, дождаться принятия, записать Worker, request/response `inspectProject` (или фактического сообщения Worker того же запроса), совпадение revision с изменённым документом и отказ при чужой revision. Оставить отдельную запись preload без Worker. Обновить отрицательный контроль: подмена revision ответа или отключение Worker должны краснеть. Сохранить прежний probe JSON под отдельным именем.
- **Как проверить.** Docker-команда probe из шага, но cwd/`-w` = `media/isolated-snapshot/tree`. В новом `worker-mode-probe.json`: документ изменён, есть request/response revision `inspectProject`, `revisionMatch` относится к этому ответу, preload без Worker. `verify-worker-mode-probe-control.json`: GREEN на годном журнале и RED на подмене revision/`workerCreated`.

### 2. Контрольный журнал и свежий probe не удовлетворяют изоляции и отсутствию конкуренции

- **Что и где сломано.** Переиспользованный `baseline-performance-protocol-control.json`: `runContext: "host-working-tree"`, `dockerPs.capturedAt` 2026-12-19T23:25:00.015Z, `source: host-artifact`. В `dockerPs.text` и `docker-ps-control-tests.txt` одновременно `Up` контейнеры `elastic_mahavira` и `elated_antonelli` (`f-logic-dev:1.56.1`, Chromium/1000 сетей). Evidence перезапускает probe командой `-v "$PWD:/workspace"`, не из `isolated-snapshot/tree`. Isolated `worker-mode-probe.json` sha256 `5a6b0faec1a3537297b208b9f9ec29e99e60135d5fc9b52ba2bd9568eacbe2ae`, `capturedAt` 2026-12-19T23:21:57.285Z — тот же файл, что `worker-mode-probe.pre-0300-tests.json`. Host probe от 2026-12-20T00:24:01.353Z в копию не попал. Скрипты методики в копии совпадают, JSON probe — нет.
- **Основание.** Шаг 0300: повторы в `media/isolated-snapshot/tree/`, сверка происхождения JSON, один тестовый контейнер, замеры без конкурирующей нагрузки. Совпадение sha256 драйвера не делает старый host-журнал годным контролем текущих условий.
- **Первый шаг.** Перед повтором убедиться, что нет второго `f-logic-dev`. Запускать probe и при необходимости control из isolated-копии. Сохранить прошлые JSON под отдельными именами. После прогона сверить `runContext`, `dockerPs` без чужих `f-logic-dev` и байтовое совпадение host/copy для probe и control.
- **Как проверить.** Isolated и host `worker-mode-probe.json` совпадают по sha256 и новее правки методики. Control: `runContext` указывает isolated-копию, `dockerPs` без `elastic_mahavira`/`elated_antonelli` и без второго тест-контейнера. `cmp` probe/control/verify между host `media/` и копией.

### 3. BASE-02.04 — ввод, debounce и публикация не разделены; пробел при 1000 мс не показывает ожидание

- **Что и где сломано.** `measurePortChange` / `measureSpaceChange` пишут только `inputMs` и общий `publicationWaitMs`. Отдельного фактического debounce и отдельной публикации нет. `waitForPortPublication` (`baseline-performance-protocol.mjs` строки 375–381) завершается при `revision > before` и пустом `pendingRevision`. Для пробела граф не меняется: `prepareEditorTopology` в `pages/configure/page.js` строки 1271–1275 при `needsHeavy === false` снимает `topologyDelay`. Control: space @390/1000 `publicationWaitMs: 2`, space @1440/1000 `publicationWaitMs: 4`, при этом `revision` 1→4. `validateSpaceJournal` и `verify-port-space-control.mjs` это принимают. `measureSpaceChange` пишет `topologyPendingAfter: false` без чтения planner. Восемь строк не содержат `workerCreated` / `noWorker`.
- **Основание.** BASE-02.04: отдельно измерить ввод, фактический debounce и публикацию; фиксированная пауза не доказывает готовность. Шаг требует показать фактическое состояние Worker в каждом профиле и проверить каждый режим отдельно.
- **Первый шаг.** В журнале порта и пробела писать `inputMs`, фактический интервал debounce (наблюдение `pendingTopology` / `topologyDelay` / момент старта heavy) и интервал публикации/`inspectProject`. Для пробела явно записать, вызывался ли heavy и чему равен фактический debounce; не подменять ожидание мгновенным `revision++` от трёх пробелов. В каждой из 8 строк записать режим Worker. Валидатор должен краснеть, если при debounce 1000 у порта нет наблюдённого ожидания порядка таймера, либо если интервалы слиты в одно поле без фактического debounce.
- **Как проверить.** Новый control из isolated-копии: 8 строк с раздельными полями; порт 1000 показывает фактический debounce около 1000 мс и отдельную публикацию; порт 0 — короткий debounce; пробел сохраняет рёбра и пишет фактический debounce/публикацию, а не только `publicationWaitMs: 2`. `verify-port-space-control.mjs` RED на слитых интервалах и на space без наблюдения debounce. Worker в каждой строке совпадает с профилем страницы.

## Рекомендации

- В probe читать фактический `TOPOLOGY_DEBOUNCE_MS` страницы, а не подставлять 1000 при `window.__topologyDebounceMs === undefined`.
- Расширить отрицательный контроль Worker: ложный `revisionMatch` и production с `noWorkerFlag: true`.
- `baseline-protocol-verify.mjs` `auditControl` сейчас требует только `workerCreated` и `revisionMatch`; после правки методики пусть краснеет на `inspectProjectAvoided` и на host `runContext` у контроля 0300.
- Не считать `legacyRed` из 9 issues (тик «—», старые метки scale, reps < 30) отрицательным контролем именно порта/пробела/Worker.

## Итог сверки конфликтов TESTS

Противоположных ожиданий у эквивалентных сценариев нет. Есть расхождение методики с критерием шага: положительный контроль BASE-02.01 опирается на `checkSection`, тогда как шаг требует привязку реального запроса анализа к изменённому rail-документу.

**CHANGES_REQUIRED.** Восемь строк control подтверждают `red_1→red_2`, связь на `red_2` и неизменность рёбер пробела; preload без Worker записан отдельно; sha256 текущего драйвера совпадает с переиспользованным control. Утвердить TESTS нельзя: принятие результата проекта не привязано к `inspectProject` изменённого документа, isolated-копия probe устарела, контрольный журнал снят на host при двух чужих `f-logic-dev`, debounce и публикация не измерены раздельно.

Следующий шаг Composer: закрыть блокеры 1→3, синхронизировать isolated-копию, повторить только недостающий контроль, не запускать 30 повторов и `test:full`.
