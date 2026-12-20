CHANGES_REQUIRED `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0300-tests-02.md`

# Grok: TESTS 02 — 0023/0001/0300

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0300-worker-and-input.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 02
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущая сводка этого этапа:** [grok-0300-tests-01.md](./grok-0300-tests-01.md) (открыта после самостоятельной проверки)
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`. Evidence [0300-tests-evidence.md](./0300-tests-evidence.md) sha256 `54c09086088392659e423913b4674ad708ee912aad13025770ede29e169790c0`. Probe [worker-mode-probe.json](./worker-mode-probe.json) `capturedAt` 2026-12-20T00:30:01.092Z sha256 `5df7b5bee1c1967d42b325099f20cc13d5ba23c507e7cf42c615c66782367c4b`. Control [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) `capturedAt` 2026-12-20T00:32:11.926Z sha256 `1f05d67059873416150f7a9b2a8b16c356506b0e70e9cb9fce454541ccd57458`, `runContext: isolated-snapshot/tree`. Verify [baseline-protocol-verify.json](./baseline-protocol-verify.json) 2026-12-20T00:32:25.365Z, `sha256Match: true`, `controlGreen.pass: true`. Контроли [verify-worker-mode-probe-control.json](./verify-worker-mode-probe-control.json) и [verify-port-space-control.json](./verify-port-space-control.json) от 2026-12-20T00:32:25Z.
- **Область diff:** методика и контроли шага 0300 в `media/` задачи 0001 (rev.02). Продуктовый код и продуктовые тесты не менялись. Контрольные скрипты, которые перезаписывают JSON, ревьюер не запускал. Хеши, журналы и исходники сверены чтением. Перед осмотром `docker ps --no-trunc`: тестового `f-logic-dev` нет, работают только `app` и paused `rabbitmq`. Host `media/` и `isolated-snapshot/tree` совпали по sha256 для `protocol.md`, драйвера, probe, `baseline-rail-worker-evidence.mjs`, validation, verify, dom, fixtures, обоих verify-control и JSON probe/control.

На TESTS шаг обязан предъявить методику BASE-02.01 и BASE-02.04 с положительным и отрицательным контролем. 30 повторов относятся к 0500. Готовая реализация не требуется. Утвердить этап нельзя: probe BASE-02.01 принимает правку rail при фактическом старте `inspectProject` через ~3.5 мс, хотя заявлен рабочий таймер 1000 мс; интервалы debounce/публикации по-прежнему считаются от завершения `inspectProject`, а не от его старта.

## Полная проверка текущей версии

Сначала сверка с нуля по шагу 0300, родителю 0001, `protocol.md`, probe, rail-evidence, драйверу, validation, verify, фикстурам и предъявленным JSON.

Хеши методики, совпадающие у host и isolated-копии:

| Файл | sha256 |
|---|---|
| `protocol.md` | `9d482e6e9388c3828c9c9d2507d15aee0aa4dec8bc01ab9f4198616d2d1bdd0d` |
| `baseline-performance-protocol.mjs` | `3ed30f5cd734602ce819c7e1eb58b73994d0500e9d226d0ce5ab61e6d60a10c6` |
| `worker-mode-probe.mjs` | `f555c535d03d70a42933743e914e067a2418df50c38e158a09241dae3b07c8cf` |
| `baseline-rail-worker-evidence.mjs` | `ef0ebef5a7cb288d11be770af9149ebb1716daca5ccc92e7fb0db1de1a40a5f6` |
| `baseline-protocol-verify.mjs` | `99a32cca69dc25ae6e289a0627a240c89f4af0c699b301fc49cae19ae368b340` |
| `baseline-protocol-validation.mjs` | `5f38840247345dd43957e0c47457c82d4f2d1911b0c06cb69dbf755dc7ce1bb4` |
| `baseline-protocol-dom.mjs` | `c596a6bedc539848fcbc2115b28192d09195891fa29edae48a0888176b148790` |
| `baseline-protocol-fixtures.mjs` | `d9bde62113436ebd01332545933992e4ddedaa5cdfeff8fbabfa3522f974cf12` |
| `verify-worker-mode-probe-control.mjs` | `7f1367922eb787e0f016421a56ebd1f1c5cd23332381e719aa1e1e6b5827acf0` |
| `verify-port-space-control.mjs` | `4eb78969c88e93f93de6ee5230f1ce42d4706747a9090932a5ec204d187a946c` |

Рабочий путь публикации топологии после правки документа — `pages/configure/page.js`: `scheduleTopologyHeavy` ставит `setTimeout(runHeavy, TOPOLOGY_DEBOUNCE_MS)`, если граф уже есть (`stale`); при `immediate || !stale` heavy стартует сразу. Затем `configAnalysis.inspectProject({ revision: targetRevision, snapshot })` и отказ при `outcome.revision !== targetRevision`. `document.__configAnalysis.active` означает `worker != null`. `checkSection` проверяет текст секции и сам граф не публикует. `"Код проверен"` относится к проверке документа и не означает, что `topologyPlanner.current` уже опубликован.

### Покрытие по ID

| ID | Утверждение | Что должно ловить | Факт на TESTS 02 |
|---|---|---|---|
| BASE-02.01 | Рабочий Chromium: реальный Worker, запрос и ответ одной актуальной ревизии, таймер 1000 мс; отдельно legacy без Worker. Для rail — реальный запрос анализа к изменённому документу | Ложный Worker; принятие чужой/старой ревизии; доказательство только через `checkSection`; пропуск рабочего таймера 1000 мс | Probe production: документ изменён `red_1` → `red_1_probe`, `usedInspectProject: true`, request/response содержат `red_1_probe`, `revisionMatch: true`, `workerCreated: true`, `effectiveDebounceMs: 1000`. Preload: `workerCreated: false`, `noWorkerFlag: true`, `effectiveDebounceMs: 0`. При этом `debounceWaitMs: 79`, `inspectDurationMs: 75.5` → старт inspect ≈ 3.5 мс после ввода. Probe ждёт только `"Код проверен"`, без `waitForTopologyQuiet`. Control `workerProduction` того же rail после quiet: `debounceWaitMs: 1030`, inspect ≈ 6 мс, старт ≈ 1024 мс. `verify-worker-mode-probe-control.mjs` не читает `debounceWaitMs` и остаётся GREEN. |
| BASE-02.04 | Порт `red_1→red_2` и связь; пробел сохраняет граф; восемь случаев 390/1440 × 0/1000; отдельно ввод, фактический debounce и публикация; пауза не доказывает готовность | Неизменённый порт; потерянная связь; смена рёбер от пробела; sleep вместо ожидания публикации; слитые интервалы | В control journal все 8 строк есть, `runContext` isolated. Порт: `red_1→red_2`, revision 1→2, `acceptedLinkOnRed2: true`, `workerCreated: true`. Порт 1000: `debounceWaitMs` 1045/1053, `publicationWaitMs: 0`. Порт 0: `debounceWaitMs` 30/28. Пробел: digest рёбер и структурный digest совпали, `heavyInvoked: false`, `debounceWaitMs: 0`, `publicationWaitMs` 1–3, revision 1→4. Поля разделены, но `pollPublicationTimings` ставит `firstInspectAt` когда запись уже попала в лог после `await original`. `inspectStartedAt` в обёртке пишется и для интервала не используется. |

Сохраняемое поведение: исходный GREEN контрольного журнала допустим только вместе с контролем, который ловит ошибку. Текущие валидаторы зелёные на 8 строках порта/пробела и на probe, но probe-аудит не краснеет при фактическом debounce ≪ 1000 мс, а `publicationWaitMs: 0` у порта 1000 не отделяет публикацию/`inspectProject` от ожидания таймера.

Восемь строк control (isolated, 2026-12-20T00:32:11Z):

| Случай | Наблюдение |
|---|---|
| port 390 / 1000 | `red_1→red_2`, debounceWaitMs 1045, publicationWaitMs 0, workerCreated true, связь на red_2 |
| port 390 / 0 | debounceWaitMs 30, publicationWaitMs 0, inspectProjectCount 2 |
| port 1440 / 1000 | debounceWaitMs 1053, publicationWaitMs 0 |
| port 1440 / 0 | debounceWaitMs 28, publicationWaitMs 22 |
| space 390 / 1000 | граф тот же, heavyInvoked false, debounceWaitMs 0, publicationWaitMs 2, revision 1→4 |
| space 390 / 0 | то же, publicationWaitMs 2 |
| space 1440 / 1000 | то же, publicationWaitMs 3 |
| space 1440 / 0 | то же, publicationWaitMs 1 |

Для пробела `needsHeavy === false` снимает `topologyDelay` в `prepareEditorTopology`; `debounceWaitMs: 0` и `heavyInvoked: false` согласуются с продуктом, если граф не менялся. Это другое действие, не порт.

### Согласованность ожиданий

Противоположных утверждений у порта `red_1→red_2` и пробела нет: разные действия.

Есть расхождение двух наблюдений одного rail-сценария при заявленном production и `effectiveDebounceMs: 1000`:

| Место | Условия | `debounceWaitMs` | Старт inspect (оценка) |
|---|---|---|---|
| `worker-mode-probe.json` production-ui | rail, правка первого `red_output`, Worker, после `"Код проверен"` | 79 | ≈ 3.5 мс |
| control `workerProduction` | тот же rail и правка, после `waitForTopologyQuiet` | 1030 | ≈ 1024 мс |

Общие входы: fixture `rail-stations-dispatcher`, production без preload, правка существующего `red_output`. Разные результаты объясняются предусловием: probe не ждёт публикации текущей топологии, поэтому `scheduleTopologyHeavy(..., { immediate: !stale })` может запустить heavy сразу. Это не два теста с разными ожидаемыми портами, а методика BASE-02.01, которая закрывает «рабочий таймер 1000 мс» флагом `effectiveDebounceMs`, хотя фактический старт inspect на probe не равен 1000 мс. Control rail показывает, что после quiet таймер наблюдается. Probe-аудит этого не требует.

Probe/protocol production ждут Worker и debounce 1000; preload ждёт отсутствие Worker и debounce 0. Различие профилей объяснено `fast-analysis-hooks.mjs`.

`validatePortJournal` / `validateSpaceJournal` и `verify-port-space-control.mjs` согласованы между собой на текущих 8 строках. `legacyRed` по-прежнему ловит старые тики «—» и метки scale, не порт/Worker.

Совместимый дубль: host и isolated JSON probe/control совпали побайтно.

## Сверка прошлых замечаний

Сводка [grok-0300-tests-01.md](./grok-0300-tests-01.md). Судьба каждого блокера на текущей версии:

1. **BASE-02.01 — `checkSection` после загрузки rail.** Закрыто в части привязки к изменённому документу: probe и `workerProduction` меняют порт, пишут `inspectProject` request/response с `red_1_probe`, `usedCheckSection` больше не является положительным контролем, `inspectProjectAvoided: false`. Отрицательный контроль ловит `workerCreated: false` и подмену `revisionMatch`. Не закрыто требование «рабочий таймер 1000 мс» на самом probe: фактический старт inspect ≈ 3.5 мс, аудит GREEN. См. блокер 1 ниже.
2. **Изоляция и конкуренция.** Закрыто. Control `runContext: isolated-snapshot/tree`. `dockerPs` 2026-12-20T00:30:07.310Z без `f-logic-dev`, без `elastic_mahavira` / `elated_antonelli`. Host и isolated `worker-mode-probe.json` и control JSON совпали. Прежние выходы сохранены как `worker-mode-probe.pre-0300-tests-02.json` и `baseline-performance-protocol-control.pre-0300-tests-02.json`. Текущий `docker ps` ревьюера тоже без тестового `f-logic-dev`.
3. **BASE-02.04 — раздельные интервалы и Worker в 8 строках.** Частично закрыто. Появились `debounceWaitMs` / `publicationWaitMs`, `workerCreated` / `noWorkerFlag` в каждой из 8 строк, `validatePortJournal` требует `debounceWaitMs ≥ 500` при 1000 мс, RED ловит удаление `debounceWaitMs`. Порт 1000 показывает ожидание порядка таймера (1045/1053). Пробел явно пишет `heavyInvoked: false`. Не закрыто: интервал считается от завершения `inspectProject`, `publicationWaitMs` у порта 1000 равен 0, старт heavy не используется. См. блокер 2 ниже.

Рекомендации 01: чтение фактического debounce — частично (`window.__topologyDebounceMs` либо 1000); расширение отрицательного контроля Worker — не сделано; `auditControl` на `inspectProjectAvoided` и host `runContext` — сделано; `legacyRed` как контроль именно порта/Worker — по-прежнему нет.

## Блокеры

Порядок — по причине: сначала наблюдаемый рабочий таймер на probe BASE-02.01, затем раздельный старт heavy и публикация. Правка скриптов после возможного PASS вернула бы шаг на TESTS, поэтому методику нужно закрыть сейчас.

### 1. BASE-02.01 — probe принимает rail при фактическом debounce ≈ 0, аудит не краснеет

- **Что и где сломано.** `media/worker-mode-probe.mjs` строки 44–47: после `"Код проверен"` сразу вызывается `collectRailPortEditEvidence`, без ожидания `pendingRevision === ""`, `kind === "ok"` и `topologyPlanner.current`. В `worker-mode-probe.json` production-ui: `effectiveDebounceMs: 1000`, `debounceWaitMs: 79`, `inspectProject.inspectDurationMs: 75.5`. Старт inspect ≈ 3.5 мс. `hasTopologyPlanner: true` записан уже после публикации, не до правки. `verify-worker-mode-probe-control.mjs` `auditProbe` проверяет `effectiveDebounceMs === 1000` и не проверяет фактический `debounceWaitMs`. Тот же `collectRailPortEditEvidence` в control после `waitForTopologyQuiet` даёт `debounceWaitMs: 1030`. В продукте `pages/configure/page.js` строка 1233: `if (immediate || !stale) runHeavy(); else topologyDelay = setTimeout(..., TOPOLOGY_DEBOUNCE_MS)`. `"Код проверен"` не гарантирует `stale`.
- **Основание.** BASE-02.01: рабочий таймер 1000 мс. Шаг 0300: проверять каждый режим отдельно и показать фактическое состояние. Сопоставление сообщений Worker с принятием изменённого rail само по себе не заменяет наблюдение таймера. Два журнала одного rail при одном заявленном профиле дают 79 мс и 1030 мс.
- **Первый шаг.** В probe после `"Код проверен"` дождаться тишины топологии так же, как control (`waitForTopologyQuiet` / наличие `topologyPlanner.current` до правки). Повторить rail-edit. Записать `debounceWaitMs` и момент старта `inspectProject`. В `auditProbe` краснеть, если production `effectiveDebounceMs === 1000`, а фактический старт/ожидание не порядка 1000 мс (как `validatePortJournal`: порог не ниже 500). Сохранить текущий probe JSON под отдельным именем.
- **Как проверить.** Docker-команда probe из шага, cwd/`-w` = `media/isolated-snapshot/tree`. В новом `worker-mode-probe.json`: документ изменён, request/response `inspectProject` с новым портом, `revisionMatch`, Worker создан, preload без Worker, фактический debounce production порядка 1000 мс и согласован с control `workerProduction`. `verify-worker-mode-probe-control.json`: GREEN на годном журнале; RED на `workerCreated: false`, на подмене revision и на production с `debounceWaitMs` порядка десятков миллисекунд при заявленных 1000.

### 2. BASE-02.04 — debounce и публикация всё ещё считаются от завершения inspect, не от старта heavy

- **Что и где сломано.** `installInspectProjectCapture` пишет `inspectStartedAt`, но в лог кладёт запись только после `await original`. `pollPublicationTimings` (`baseline-rail-worker-evidence.mjs` строки 59–86) ставит `firstInspectAt = Date.now()` при `inspectCount > 0`, то есть после возврата `inspectProject`. `debounceWaitMs = firstInspectAt - inputEndedAt` включает длительность inspect; `publicationWaitMs = publishedAt - firstInspectAt`. Control: порт 390/1000 `debounceWaitMs: 1045`, `publicationWaitMs: 0`; порт 1440/1000 `1053` и `0`; rail `workerProduction` `1030` и `0` при `inspectDurationMs: 6`. В строках порта нет `inspectDurationMs` и нет времени старта. `validatePortJournal` принимает `publicationWaitMs >= 0`. RED `detectsMergedIntervals` ловит только отсутствие поля, не подмену старта завершением.
- **Основание.** BASE-02.04: отдельно измерить ввод, фактический debounce и публикацию; сохранить фактические значения. Шаг 0300: разделить время ввода, ожидание таймера и публикацию. Grok 01 требовал наблюдать момент старта heavy / `pendingTopology` / `topologyDelay` и интервал публикации/`inspectProject`. Поле `publicationWaitMs: 0` при том, что ответ Worker ещё не отделён от ожидания таймера, не закрывает это требование.
- **Первый шаг.** Логировать старт `inspectProject` до `await original`. `debounceWaitMs` считать до старта heavy (или до появления pending/timeout), `publicationWaitMs` — от старта inspect до принятия ревизии, включая длительность Worker/`inspectProject`. Записать эти величины в 8 строк и в rail-evidence. Валидатор должен краснеть, если при порте 1000 `publicationWaitMs` систематически 0 при ненулевой длительности inspect, либо если debounce помечен завершением inspect. Сохранить текущий control JSON под отдельным именем.
- **Как проверить.** Новый control из isolated-копии: порт 1000 показывает фактический debounce около 1000 мс до старта inspect и отдельную публикацию порядка длительности `inspectProject`, не `publicationWaitMs: 0` при свёртке Worker в debounce. Порт 0 — короткий debounce и отдельная публикация. Пробел сохраняет рёбра, `heavyInvoked: false`, фактический debounce 0. `verify-port-space-control.mjs` RED на слитых интервалах и на журнале, где `debounceWaitMs` включает inspect, а публикация обнулена. Probe после блокера 1 использует ту же схему интервалов.

## Рекомендации

- Не считать `usedCheckSection: false` наблюдением: флаг в `collectRailPortEditEvidence` задан константой.
- Расширить отрицательный контроль Worker: production с `noWorkerFlag: true`; расхождение request/response revision, не только флаг `revisionMatch`.
- Для rail писать в request/response не только совпадение ключей, но и наличие нового порта в запросе — сейчас это видно в JSON, аудит этого не требует.
- Evidence указывает probe `capturedAt` 2026-12-20T00:30:07Z; в JSON `2026-12-20T00:30:01.092Z`. Для сверки опираться на JSON и sha256.
- `legacyRed` не использовать как отрицательный контроль порта/пробела/Worker.
- `protocol.md` и `tests-id-map.md` всё ещё описывают probe как `workerCreated` + `revisionMatch` без `inspectProject` и без фактического debounce.

## Итог сверки конфликтов TESTS

Противоположных ожиданий у порта и пробела нет. Есть расхождение наблюдений одного rail-сценария: probe production `debounceWaitMs: 79` против control `workerProduction` `debounceWaitMs: 1030` при общем `effectiveDebounceMs: 1000`. Различие объясняется тем, что probe не ждёт quiet топологии. Probe-аудит закрывает BASE-02.01 флагом таймера и не требует фактического ожидания 1000 мс.

**CHANGES_REQUIRED.** Isolated probe/control совпали, конкуренции `f-logic-dev` нет, rail привязан к `inspectProject` изменённого документа, восемь строк подтверждают `red_1→red_2`, связь на `red_2`, неизменность рёбер пробела и Worker в каждой строке, preload без Worker записан отдельно. Утвердить TESTS нельзя: probe не показывает рабочий таймер 1000 мс, а раздельные интервалы BASE-02.04 всё ещё отмечают завершение `inspectProject`, оставляя публикацию порта 1000 равной 0.

Следующий шаг Composer: закрыть блокеры 1→2, синхронизировать isolated-копию, сохранить текущие JSON под отдельными именами, повторить только probe и control, не запускать 30 повторов и `test:full`.
