PASS `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0300-tests-03.md`

# Grok: TESTS 03 — 0023/0001/0300

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0300-worker-and-input.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 03
- **Вердикт:** PASS
- **Предыдущая сводка этого этапа:** [grok-0300-tests-02.md](./grok-0300-tests-02.md) (открыта после самостоятельной проверки). Ранее: [grok-0300-tests-01.md](./grok-0300-tests-01.md).
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`. Evidence [0300-tests-evidence.md](./0300-tests-evidence.md) sha256 `999ecd2821272bc378314fd7935d3a971c6e3d9987897d2b4471fcfea491a57b`. Probe [worker-mode-probe.json](./worker-mode-probe.json) `capturedAt` 2026-12-20T00:37:00.377Z sha256 `a9d14084d2091851ef6cc8966f34ed5cc4961598bde144fd2dacdc6d34d8a0fe`. Control [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) `capturedAt` 2026-12-20T00:39:04.069Z sha256 `6e17f59a03c7af406e1f9e816bfcc3d55b4bab97771d3c3d3251793a7cc493ef`, `runContext: isolated-snapshot/tree`. Verify [baseline-protocol-verify.json](./baseline-protocol-verify.json) 2026-12-20T00:39:17.111Z, `sha256Match: true`, `controlGreen.pass: true`. Контроли [verify-worker-mode-probe-control.json](./verify-worker-mode-probe-control.json) 2026-12-20T00:39:16.977Z и [verify-port-space-control.json](./verify-port-space-control.json) 2026-12-20T00:39:17.048Z.
- **Область diff:** методика и контроли шага 0300 в `media/` задачи 0001 (rev.03). Продуктовый код и продуктовые тесты не менялись. Контрольные скрипты, которые перезаписывают JSON, ревьюер не запускал. Хеши, журналы и исходники сверены чтением. Перед осмотром `docker ps --no-trunc`: тестового `f-logic-dev` нет, работают только `app` и paused `rabbitmq`. Host `media/` и `isolated-snapshot/tree` совпали по sha256 для `protocol.md`, драйвера, probe, `baseline-rail-worker-evidence.mjs`, validation, verify, dom, fixtures, обоих verify-control и JSON probe/control/verify.

На TESTS шаг обязан предъявить методику BASE-02.01 и BASE-02.04 с положительным и отрицательным контролем. 30 повторов относятся к 0500. Готовая реализация не требуется. Текущая методика закрывает оба ID: rail привязан к `inspectProject` изменённого документа, probe после quiet показывает рабочий таймер порядка 1000 мс, debounce и публикация разделены от старта heavy, восемь случаев порта/пробела согласованы, isolated-происхождение подтверждено.

## Полная проверка текущей версии

Сначала сверка с нуля по шагу 0300, родителю 0001, `protocol.md`, probe, rail-evidence, драйверу, validation, verify, фикстурам и предъявленным JSON.

Хеши методики, совпадающие у host и isolated-копии:

| Файл | sha256 |
|---|---|
| `protocol.md` | `9d482e6e9388c3828c9c9d2507d15aee0aa4dec8bc01ab9f4198616d2d1bdd0d` |
| `baseline-performance-protocol.mjs` | `27ab7f817d7a0834f7a4d25df796e9875eaa4370ad929ecf173eadd5f562e2cc` |
| `worker-mode-probe.mjs` | `f179fbf0126728e6017e83bdd89d747862dfdc7dd3c8754f2ab25d015e0e07c6` |
| `baseline-rail-worker-evidence.mjs` | `cec85d8279a860810d528df62b48572a3954ca107a85fcb3a4ebd46a16dcd027` |
| `baseline-protocol-verify.mjs` | `99a32cca69dc25ae6e289a0627a240c89f4af0c699b301fc49cae19ae368b340` |
| `baseline-protocol-validation.mjs` | `8a1a2a1cd151fd2cba1c4e479ec0d07ab9755cd0c3c7b81a35504d8727220413` |
| `baseline-protocol-dom.mjs` | `c596a6bedc539848fcbc2115b28192d09195891fa29edae48a0888176b148790` |
| `baseline-protocol-fixtures.mjs` | `d9bde62113436ebd01332545933992e4ddedaa5cdfeff8fbabfa3522f974cf12` |
| `verify-worker-mode-probe-control.mjs` | `22f4f2df8446383bfe28e3c4dfed6162ef3cdafff559784602f9ee6ac9080e46` |
| `verify-port-space-control.mjs` | `8acee6191536b6b6da80f1d5df39dcaf10d72545a84b5fd8cdeedb3fae8f7c9f` |

Рабочий путь публикации топологии после правки документа — `pages/configure/page.js`: `scheduleTopologyHeavy` ставит `setTimeout(runHeavy, TOPOLOGY_DEBOUNCE_MS)`, если граф уже есть (`stale`); при `immediate || !stale` heavy стартует сразу. Затем `configAnalysis.inspectProject({ revision: targetRevision, snapshot })` и отказ при `outcome.revision !== targetRevision`. `document.__configAnalysis.active` означает `worker != null`. `checkSection` проверяет текст секции и сам граф не публикует. `"Код проверен"` относится к проверке документа и не означает, что `topologyPlanner.current` уже опубликован.

### Покрытие по ID

| ID | Утверждение | Что должно ловить | Факт на TESTS 03 |
|---|---|---|---|
| BASE-02.01 | Рабочий Chromium: реальный Worker, запрос и ответ одной актуальной ревизии, таймер 1000 мс; отдельно legacy без Worker. Для rail — реальный запрос анализа к изменённому документу | Ложный Worker; принятие чужой/старой ревизии; доказательство только через `checkSection`; пропуск рабочего таймера 1000 мс | Probe production после `waitForTopologyQuiet`: документ `red_1` → `red_1_probe`, `topologyPlannerBeforeEdit: true`, `usedInspectProject: true`, `usedCheckSection: false`, request/response содержат `red_1_probe`, `revisionMatch: true`, `workerCreated: true`, `effectiveDebounceMs: 1000`, `debounceWaitMs: 1009`, `publicationWaitMs: 26`, `inspectDurationMs: 6.6`, `inspectProjectCount: 1`, revision 1→2. Preload: `workerCreated: false`, `noWorkerFlag: true`, `effectiveDebounceMs: 0`. Control `workerProduction` того же rail: `debounceWaitMs: 1008`, `publicationWaitMs: 28`, inspect 3.5 мс. `verify-worker-mode-probe-control.mjs` GREEN; RED: `detectsDisabledWorker`, `detectsBadRevision`, `detectsFastDebounce` (подмена `debounceWaitMs: 79`). |
| BASE-02.04 | Порт `red_1→red_2` и связь; пробел сохраняет граф; восемь случаев 390/1440 × 0/1000; отдельно ввод, фактический debounce и публикация; пауза не доказывает готовность | Неизменённый порт; потерянная связь; смена рёбер от пробела; sleep вместо ожидания публикации; слитые интервалы; обнулённая публикация при ненулевом inspect | В control journal все 8 строк есть, `runContext` isolated. Порт: `red_1→red_2`, revision 1→2, `acceptedLinkOnRed2: true`, `red2LinksAfter: 1`, `workerCreated: true`. Порт 1000: `debounceWaitMs` 1019/1021, `publicationWaitMs` 19/20, inspect ≈11.8/10.7. Порт 0: `debounceWaitMs` 6/6, `publicationWaitMs` 26/45. Пробел: digest рёбер и структурный digest совпали, `heavyInvoked: false`, `debounceWaitMs: 0`, `publicationWaitMs` 2–4, revision 1→4. `pollPublicationTimings` ждёт `revision > before`, пустой pending и `kind === "ok"`. `validatePortJournal` краснеет при `publicationWaitMs: 0` и ненулевом inspect на порте 1000. `verify-port-space-control.mjs`: `eightCasesGreen`, RED `detectsUnchangedPort`, `detectsMergedIntervals`, `detectsCollapsedPublication`. |

Сохраняемое поведение: исходный GREEN контрольного журнала допустим вместе с контролем, который ловит ошибку. Текущие валидаторы зелёные на probe и на 8 строках; отрицательные контроли краснеют на отключённом Worker, чужой revision, быстром debounce, неизменённом порте, слитых интервалах и обнулённой публикации.

Восемь строк control (isolated, 2026-12-20T00:39:04Z):

| Случай | Наблюдение |
|---|---|
| port 390 / 1000 | `red_1→red_2`, debounceWaitMs 1019, publicationWaitMs 19, inspectDurationMs ≈11.8, workerCreated true, связь на red_2 |
| port 390 / 0 | debounceWaitMs 6, publicationWaitMs 26, inspectProjectCount 2, inspect ≈6.1 |
| port 1440 / 1000 | debounceWaitMs 1021, publicationWaitMs 20, inspect ≈10.7 |
| port 1440 / 0 | debounceWaitMs 6, publicationWaitMs 45, inspectProjectCount 2, inspect ≈4.8 |
| space 390 / 1000 | граф тот же, heavyInvoked false, debounceWaitMs 0, publicationWaitMs 3, revision 1→4, workerCreated true |
| space 390 / 0 | то же, publicationWaitMs 2 |
| space 1440 / 1000 | то же, publicationWaitMs 4 |
| space 1440 / 0 | то же, publicationWaitMs 2 |

Для пробела `needsHeavy === false` снимает `topologyDelay` в `prepareEditorTopology`; `debounceWaitMs: 0` и `heavyInvoked: false` согласуются с продуктом, если граф не менялся. Это другое действие, не порт.

Интервалы считаются от старта heavy: `installInspectProjectCapture` пишет `heavyStartWall` до `await original`; `debounceWaitMs = heavyStartWall - inputEndWall`; `publicationWaitMs = publishedWall - heavyStartWall`. Порт 1000 больше не показывает `publicationWaitMs: 0` при ненулевом inspect.

Изоляция: isolated `worker-mode-probe.json` mtime 2026-12-20T00:37:02Z совпадает с `capturedAt` 00:37:00Z; host-копия позже, sha256 тот же. Control `dockerPs.capturedAt` 2026-12-20T00:37:06.455Z, `source: host-artifact`, без `f-logic-dev`. Прежние выходы сохранены как `worker-mode-probe.pre-0300-tests-03.json` (sha256 `5df7b5bee1c1967d42b325099f20cc13d5ba23c507e7cf42c615c66782367c4b`, тот же файл, что ревью 02) и `baseline-performance-protocol-control.pre-0300-tests-03.json` (sha256 `1f05d67059873416150f7a9b2a8b16c356506b0e70e9cb9fce454541ccd57458`).

### Согласованность ожиданий

Противоположных утверждений при одинаковых входе, режиме и моменте наблюдения нет.

- Probe/protocol production ждут Worker и debounce 1000; preload ждёт отсутствие Worker и debounce 0. Разные профили, различие объяснено `fast-analysis-hooks.mjs`.
- Probe production `debounceWaitMs: 1009` и control `workerProduction` `debounceWaitMs: 1008` согласованы: оба rail-сценария после quiet топологии, один заявленный профиль 1000 мс.
- Порт требует смену `red_1→red_2` и новую связь; пробел требует прежний состав рёбер. Разные действия.
- Порт 1000 и порт 0 дают разный фактический debounce; условие различия — `debounceMs` / `effectiveDebounceMs`.
- Rail probe меняет `red_1` → `red_1_probe`; восемь случаев порта меняют `red_1` → `red_2` на `schemePortChangeBase()`. Разные фикстуры и ожидаемые порты, оба требуют принятия изменённого документа.
- `validatePortJournal` / `validateSpaceJournal` и `verify-port-space-control.mjs` согласованы между собой на текущих 8 строках.
- `legacyRed` ловит старые тики «—» и метки scale, не порт/Worker.

Совместимый дубль: host и isolated JSON probe/control/verify совпали побайтно. Probe и `workerProduction` дублируют rail-наблюдение Worker; значения debounce 1009 и 1008 совместимы.

## Сверка прошлых замечаний

### grok-0300-tests-01

1. **BASE-02.01 — `checkSection` после загрузки rail.** Закрыто. Probe и `workerProduction` меняют порт, пишут `inspectProject` request/response с `red_1_probe`, `usedCheckSection: false`, `inspectProjectAvoided: false`. Отрицательный контроль ловит `workerCreated: false` и подмену `revisionMatch`.
2. **Изоляция и конкуренция.** Закрыто. Control `runContext: isolated-snapshot/tree`. `dockerPs` без `f-logic-dev`. Host и isolated JSON совпали. Текущий `docker ps` ревьюера тоже без тестового `f-logic-dev`.
3. **BASE-02.04 — раздельные интервалы и Worker в 8 строках.** Закрыто на текущей версии: поля `debounceWaitMs` / `publicationWaitMs` есть, Worker записан в каждой строке, порт 1000 показывает ожидание порядка таймера и отдельную публикацию. Уточнение ревью 02 про старт inspect тоже закрыто (см. ниже).

Рекомендации 01: чтение фактического debounce — `window.__topologyDebounceMs` либо 1000; отрицательный контроль Worker расширен `detectsBadRevision` и `detectsFastDebounce`; `auditControl` краснеет на `inspectProjectAvoided` и host `runContext`; `legacyRed` по-прежнему не контроль именно порта/Worker.

### grok-0300-tests-02

1. **BASE-02.01 — probe принимает rail при фактическом debounce ≈ 0.** Закрыто. `worker-mode-probe.mjs` после `"Код проверен"` вызывает `waitForTopologyQuiet` (pending пуст, `kind === "ok"`, есть `topologyPlanner.current`). Probe production: `debounceWaitMs: 1009`, `topologyPlannerBeforeEdit: true`, inspect 6.6 мс. `auditProbe` краснеет при `effectiveDebounceMs === 1000` и `debounceWaitMs < 500`. `detectsFastDebounce: true` на подмене 79. Расхождение probe 79 мс / control 1030 мс с ревью 02 на текущих журналах отсутствует: 1009 и 1008.
2. **BASE-02.04 — debounce и публикация считались от завершения inspect.** Закрыто. `heavyStartWall` пишется до `await original`. Порт 1000: publication 19/20 при inspect ≈11. Rail: publication 26/28 при inspect 6.6/3.5. `validatePortJournal` краснеет на `publicationWaitMs: 0` при ненулевом inspect. `detectsCollapsedPublication: true`. Probe использует ту же `pollPublicationTimings`.

Рекомендации 02: `usedCheckSection: false` по-прежнему константа в `collectRailPortEditEvidence`; аудит не требует новый порт внутри request (в JSON порт есть); `protocol.md` и `tests-id-map.md` всё ещё описывают probe как `workerCreated` + `revisionMatch`; `legacyRed` не контроль порта/Worker.

## Блокеры

Нет.

## Рекомендации

- Не считать `usedCheckSection: false` наблюдением: флаг задан константой. Положительное доказательство — лог `inspectProject`.
- Probe-аудит сейчас пропускает отсутствие `debounceWaitMs` (`typeof === "number"`); имеет смысл краснеть, если поле не число. Текущий JSON поле содержит.
- `auditControl` для `workerProduction` не проверяет `debounceWaitMs` / `publicationWaitMs`; rail-таймер сейчас закрывает probe-аудит.
- Для rail писать в аудит наличие нового порта в request/response — сейчас это видно в JSON.
- Расширить отрицательный контроль Worker: production с `noWorkerFlag: true`.
- `protocol.md` и `tests-id-map.md` обновить до `inspectProject` и фактического debounce.
- `legacyRed` не использовать как отрицательный контроль порта/пробела/Worker.
- Порт 0 при `inspectProjectCount: 2` берёт старт с первой записи лога; текущие publication 26/45 отделимы от debounce 6.

## Итог сверки конфликтов TESTS

Противоположных ожиданий у эквивалентных сценариев нет. Прежнее расхождение rail probe 79 мс и control 1030 мс закрыто общим предусловием quiet: текущие 1009 и 1008. Порт и пробел различаются действием. Production и preload различаются профилем Worker.

**PASS.** Isolated probe/control совпали, конкуренции `f-logic-dev` нет, rail привязан к `inspectProject` изменённого документа, probe показывает рабочий таймер порядка 1000 мс, восемь строк подтверждают `red_1→red_2`, связь на `red_2`, неизменность рёбер пробела, раздельные ввод/debounce/публикацию и Worker в каждой строке, preload без Worker записан отдельно. Отрицательные контроли ловят отключённый Worker, чужую revision, быстрый debounce, неизменённый порт, слитые интервалы и обнулённую публикацию.

Утверждённый состав TESTS 0300: методика и контроли rev.03 с хешами таблицы выше; probe `capturedAt` 2026-12-20T00:37:00.377Z; control `capturedAt` 2026-12-20T00:39:04.069Z; verify/control JSON от 2026-12-20T00:39:16–17Z. Следующий этап — IMPLEMENTATION 0300: подтвердить GREEN по BASE-02.01 и BASE-02.04 на этой версии, без 30 повторов и `test:full`.
