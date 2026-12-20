PASS `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0300-implementation-01.md`

# Grok: IMPLEMENTATION 01 — 0023/0001/0300

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0300-worker-and-input.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** implementation
- **Индекс:** 01
- **Вердикт:** PASS
- **Предыдущая сводка этого этапа:** нет (первое ревью IMPLEMENTATION 0300). Утверждённый состав TESTS: [grok-0300-tests-03.md](./grok-0300-tests-03.md).
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`. Probe [worker-mode-probe.json](./worker-mode-probe.json) `capturedAt` 2026-12-20T00:37:00.377Z sha256 `a9d14084d2091851ef6cc8966f34ed5cc4961598bde144fd2dacdc6d34d8a0fe`. Control [baseline-performance-protocol-control.json](./baseline-performance-protocol-control.json) `capturedAt` 2026-12-20T00:39:04.069Z sha256 `6e17f59a03c7af406e1f9e816bfcc3d55b4bab97771d3c3d3251793a7cc493ef`, `runContext: isolated-snapshot/tree`. Verify IMPLEMENTATION: [verify-worker-mode-probe-control.json](./verify-worker-mode-probe-control.json) 2026-12-20T00:41:43.720Z, [verify-port-space-control.json](./verify-port-space-control.json) 2026-12-20T00:41:43.762Z, [baseline-protocol-verify.json](./baseline-protocol-verify.json) 2026-12-20T00:41:43.797Z sha256 `97552472bca90ad5db3dba52a2ef4099d78909ccab57a1924d2d50c858f47da6`, `sha256Match: true`, `controlGreen.pass: true`. Отчёт [0300-implementation-report.md](./0300-implementation-report.md).
- **Область diff:** подтверждение GREEN BASE-02.01 и BASE-02.04 на утверждённой методике TESTS rev.03. Продуктовый код и утверждённые проверки не менялись. Probe/control JSON совпали с TESTS PASS по sha256; пересъёмка на IMPLEMENTATION не выполнялась, повторно записаны только verify JSON. Контрольные скрипты, которые перезаписывают JSON, ревьюер не запускал. Перед осмотром `docker ps --no-trunc`: тестового `f-logic-dev` нет, работают `app` и paused `rabbitmq`. Host `media/` и `isolated-snapshot/tree` совпали побайтно для методики и JSON probe/control/verify.

На IMPLEMENTATION шаг обязан подтвердить GREEN по BASE-02.01 и BASE-02.04 на версии TESTS PASS. 30 повторов и `test:full` не назначены. Родитель допускает переиспользование результата при том же снимке, составе и условиях. Текущие журналы закрывают оба ID: реальный Worker и одна ревизия rail, рабочий таймер порядка 1000 мс, preload без Worker, восемь случаев порта/пробела, раздельные ввод/debounce/публикация.

## Полная проверка текущей версии

Сначала сверка с нуля по шагу 0300, родителю 0001, `protocol.md`, probe, rail-evidence, драйверу, validation, verify, фикстурам, продуктовому пути Worker и предъявленным JSON. Хеши методики совпали с TESTS PASS и между host и isolated-копией:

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

Рабочий путь: `createConfigAnalysisHost` создаёт `new Worker(config-analysis-worker.js)`, `active` означает `worker != null`. При `__configAnalysisNoWorker === true` хост создаётся с `{ worker: false }`. `scheduleTopologyHeavy` при уже опубликованном графе ставит `setTimeout(runHeavy, TOPOLOGY_DEBOUNCE_MS)` (по умолчанию 1000). `inspectProject({ revision: targetRevision, snapshot })` при `active` уходит в Worker; страница отвергает `outcome.revision !== targetRevision`. `fast-analysis-hooks.mjs` ставит `__configAnalysisNoWorker = true` и `__topologyDebounceMs = 0`. Host и isolated `pages/configure/page.js`, `src/config-analysis-host.js`, `src/config-analysis-worker.js`, `test/browser/fast-analysis-hooks.mjs` совпали.

`request.revision` в rail — `sectionSourceKey(snapshot)`, строка снимка документа. В probe и `workerProduction` request и response побайтно равны и содержат `red_output: red_1_probe`. Это принятие изменённого документа, не `checkSection`.

Isolated probe mtime 2026-12-20T03:37:02+03 совпадает с `capturedAt` 00:37:00Z. Control `dockerPs.capturedAt` 2026-12-20T00:37:06.455Z без `f-logic-dev`. Isolated control mtime 03:39:04+03 совпадает с `capturedAt` 00:39:04Z.

### Покрытие по ID

| ID | Утверждение | Что должно ловить | Факт на IMPLEMENTATION 01 |
|---|---|---|---|
| BASE-02.01 | Рабочий Chromium: реальный Worker, запрос и ответ одной актуальной ревизии, таймер 1000 мс; отдельно legacy без Worker. Rail — реальный `inspectProject` изменённого документа | Ложный Worker; чужая ревизия; доказательство только через `checkSection`; пропуск рабочего таймера 1000 мс | Probe production: `red_1` → `red_1_probe`, `topologyPlannerBeforeEdit: true`, `usedInspectProject: true`, request=response с `red_1_probe`, `revisionMatch: true`, `workerCreated: true`, `noWorkerFlag: false`, `effectiveDebounceMs: 1000`, `debounceWaitMs: 1009`, `publicationWaitMs: 26`, `inspectDurationMs: 6.6`, `inspectProjectCount: 1`, revision 1→2. Preload: `workerCreated: false`, `noWorkerFlag: true`, `effectiveDebounceMs: 0`. Control `workerProduction`: debounce 1008, publication 28, inspect 3.5, тот же `red_1_probe`. `verify-worker-mode-probe-control.json`: `productionGreen: true`, `failures: []`, RED `detectsDisabledWorker`, `detectsBadRevision`, `detectsFastDebounce`. Независимая сверка JSON без записи файлов: расхождений нет. |
| BASE-02.04 | Порт `red_1→red_2` и связь; пробел сохраняет граф; восемь случаев 390/1440 × 0/1000; отдельно ввод, фактический debounce и публикация; пауза не доказывает готовность | Неизменённый порт; потерянная связь; смена рёбер от пробела; sleep вместо публикации; слитые интервалы; обнулённая публикация при ненулевом inspect | В control journal 8 строк port/space, `runContext` isolated, `mode: control`. Порт: `red_1→red_2`, `afterSilencePort: red_2`, revision 1→2, `acceptedLinkOnRed2: true`, `red2LinksAfter: 1`, `inspectProjectRevisionMatch: true`, `workerCreated: true`, `graphDigestAfter` содержит `red_2`. Порт 1000: debounce 1019/1021, publication 19/20, inspect ≈11.8/10.7, `inspectProjectCount: 1`. Порт 0: debounce 6/6, publication 26/45. Пробел: `connectionDigest` и `topologyStructural` до/после совпали, `graphUnchanged: true`, `heavyInvoked: false`, `debounceWaitMs: 0`, publication 2–4, revision 1→4, Worker true. `handlerMs` равен сумме `inputMs + debounceWaitMs + publicationWaitMs`. `pollPublicationTimings` ждёт `revision > before`, пустой pending и `kind === "ok"`. `verify-port-space-control.json`: `eightCasesGreen: true`, `caseCount: 8`, RED `detectsUnchangedPort`, `detectsMergedIntervals`, `detectsCollapsedPublication`. `validatePortJournal` / `validateSpaceJournal` на текущих 8 строках зелёные. |

Восемь строк control (isolated, 2026-12-20T00:39:04Z):

| Случай | Наблюдение |
|---|---|
| port 390 / 1000 | `red_1→red_2`, debounceWaitMs 1019, publicationWaitMs 19, inspect ≈11.8, workerCreated true, связь на red_2 |
| port 390 / 0 | debounceWaitMs 6, publicationWaitMs 26, inspectProjectCount 2, inspect ≈6.1 |
| port 1440 / 1000 | debounceWaitMs 1021, publicationWaitMs 20, inspect ≈10.7 |
| port 1440 / 0 | debounceWaitMs 6, publicationWaitMs 45, inspectProjectCount 2, inspect ≈4.8 |
| space 390 / 1000 | граф тот же, heavyInvoked false, debounceWaitMs 0, publicationWaitMs 3, revision 1→4, workerCreated true |
| space 390 / 0 | то же, publicationWaitMs 2 |
| space 1440 / 1000 | то же, publicationWaitMs 4 |
| space 1440 / 0 | то же, publicationWaitMs 2 |

Для пробела `needsHeavy === false` снимает `topologyDelay`; `debounceWaitMs: 0` и `heavyInvoked: false` согласуются с продуктом. Интервалы считаются от старта heavy: `debounceWaitMs = heavyStartWall - inputEndWall`, `publicationWaitMs = publishedWall - heavyStartWall`. Порт 1000 показывает публикацию 19/20 при inspect ≈11, не 0.

`baseline-protocol-verify.json`: `controlGreen.pass: true`, `sha256Match: true`. `legacyRed` ловит старые тики «—» и метки scale; это контроль устаревшей методики, не порт/Worker.

Переиспользование съёмок TESTS допустимо: хеши probe/control совпали с TESTS PASS, снимок тот же, методика та же, конкуренции `f-logic-dev` в `dockerPs` съёмки и в текущем `docker ps` нет. IMPLEMENTATION повторно прогнал три verify-скрипта; их JSON обновлены в 00:41:43Z и скопированы в isolated в 03:41:58+03.

### Согласованность ожиданий

Противоположных утверждений при одинаковых входе, режиме и моменте наблюдения нет.

- Production ждёт Worker и debounce 1000; preload ждёт отсутствие Worker и debounce 0. Разные профили, различие задаёт `fast-analysis-hooks.mjs`.
- Probe production `debounceWaitMs: 1009` и control `workerProduction` `1008` согласованы: оба rail после quiet, профиль 1000 мс.
- Порт требует `red_1→red_2` и новую связь; пробел требует прежний состав рёбер. Разные действия.
- Порт 1000 и порт 0 дают разный фактический debounce; условие различия — `debounceMs`.
- Rail меняет `red_1` → `red_1_probe`; восемь случаев порта меняют `red_1` → `red_2` на `schemePortChangeBase()`. Разные фикстуры, оба требуют принятия изменённого документа.

Совместимый дубль: host и isolated JSON совпали. Probe и `workerProduction` дублируют rail-наблюдение Worker.

Ослаблений, скрытых фильтров и подмены утверждённых проверок нет: хеши методики совпали с TESTS PASS, обязательный перечень выполнен, пропусков ID нет.

## Сверка прошлых замечаний

Прежних сводок IMPLEMENTATION 0300 нет. Замечания TESTS 01–03 к этому этапу не переносятся как открытые блокеры реализации: TESTS 03 закрыл их на той же версии журналов, которую IMPLEMENTATION подтвердил без изменения методики.

Рекомендации TESTS 03 остаются рекомендациями, не блокерами GREEN: `usedCheckSection: false` задан константой; probe-аудит пропускает отсутствие `debounceWaitMs`, если поле не число; `auditControl` для `workerProduction` не проверяет интервалы; `protocol.md` / `tests-id-map.md` всё ещё кратко описывают probe; `legacyRed` не контроль порта/Worker. Текущие JSON поля содержат, положительное доказательство rail — лог `inspectProject`.

## Блокеры

Нет.

## Рекомендации

- В отчёте IMPLEMENTATION время verify указано как 00:41:35Z; фактические `capturedAt` verify JSON — 00:41:43Z. На вердикт не влияет.
- Verify на IMPLEMENTATION запускался из host `media/`; isolated-копии совпали побайтно. Для следующих шагов сохранять правило корня isolated.
- `inspectProject` при сбое Worker может вернуть main-thread fallback с той же revision. Текущие журналы показывают `workerCreated: true` и совпавший снимок; отдельного поля «ответ пришёл из Worker» нет.
- Порт 0 при `inspectProjectCount: 2` берёт старт с первой записи лога; текущие publication 26/45 отделимы от debounce 6.
- Не считать `usedCheckSection: false` наблюдением.

## Ограничения

Ревьюер не переснимал probe/control и не запускал verify-скрипты, чтобы не перезаписать JSON. GREEN подтверждён чтением журналов, сверкой хешей с TESTS PASS, продуктовым путём Worker и независимым применением `validatePortJournal` / `validateSpaceJournal` к сохранённым строкам. 30 повторов относятся к 0500.

**PASS.** Утверждённая методика TESTS 03 не менялась. Isolated probe/control совпали, конкуренции `f-logic-dev` нет, rail привязан к `inspectProject` изменённого документа с одной ревизией, рабочий таймер порядка 1000 мс, preload без Worker записан отдельно, восемь строк подтверждают `red_1→red_2`, связь на `red_2`, неизменность рёбер пробела, раздельные ввод/debounce/публикацию и Worker в каждой строке. Отрицательные контроли ловят отключённый Worker, чужую revision, быстрый debounce, неизменённый порт, слитые интервалы и обнулённую публикацию.
