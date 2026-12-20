CHANGES_REQUIRED `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0000-tests-05.md`

# Grok: TESTS 05 — 0023/0001

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 05 (вне лимита 3/3 — по поручению пользователя продолжить волну)
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущая сводка:** [grok-0000-tests-04.md](./grok-0000-tests-04.md) (`CHANGES_REQUIRED`); ранее [grok-0000-tests-01.md](./grok-0000-tests-01.md), [grok-0000-tests-02.md](./grok-0000-tests-02.md), [grok-0000-tests-03.md](./grok-0000-tests-03.md)
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`; protocol sha256 `f3c08a91e1a98b8fa90ae91bb2b49cf0ce858682b06709dad1e978a5aca25a8a` (41447 байт); host control `baseline-performance-protocol-control.json` (`capturedAt` 2026-12-19T23:27:21.578Z, `runContext: host-working-tree`); host verify `baseline-protocol-verify.json` (`capturedAt` 2026-12-19T23:27:21.672Z, `methodologyAttestation.sha256Match: true`, `controlGreen.pass: true`); probe `worker-mode-probe.json` (`capturedAt` 2026-12-19T23:21:57.285Z); wall `wall-time-isolated-series.json` (`capturedAt` 2026-12-19T23:21:53.767Z, `runTelemetry.metadataOnly: true`, `retargetedRun: null`). Control снят после mtime текущего `baseline-performance-protocol.mjs`.
- **Область diff:** fix-up методики и контролей в host `media/` после ревью 04. Продуктовый код не проверялся как diff. Сверены host `media/` и `isolated-snapshot/tree/.cursor/.../media/`; `.agents` в копии — symlink на `.cursor`. Прогон контролей в этом ревью не повторялся: режим чтения артефактов. sha256 host = copy = agents по 21 файлу методики и контролей.

На TESTS допустимо отложить 30 повторов и пересъёмку targeted run 1, если методика и контроли закрыты. Пользователь явно разрешил пропуск retarget run 1 из‑за docker при готовой методике. Аттестация скрипта, UI credit, шесть проб отказа, флаг `--retargeted-run=1`, rsync копии и JSON контролей BASE-01/03 закрыты. К IMPLEMENTATION переходить нельзя: цикл порта/пробела при зачётных параметрах задания даёт 27 выборок после прогрева 3, а критерий требует не меньше 30 валидных повторов на сочетание.

## Судьба замечаний ревью 04

| # | Блокер 04 | Статус |
|---|---|---|
| 1 | Control JSON не соответствует текущему `baseline-performance-protocol.mjs` | Закрыт. Текущий sha256 скрипта `f3c08a91…25a8a` совпадает с `methodologyAttestation` в control и verify (`sha256Match: true`). `missing-port`: `beforePort: "red_1"`, `afterEditPort: null`, `afterEditLiteral: "1"`, `readPort` = `red_\d+`. Control `capturedAt` позже правки скрипта. Copy verify байт-в-байт равен host, `controlPass: true`. |
| 2 | BASE-02.06 credit включает прогрев и не хранит сырые времена | Закрыт для UI ten-by-ten и scale. Цикл `rep < WARMUP + REPS`, в выборку идёт `!isWarmupRep`. Control: `uiWarmup: 1`, `n: 1`, массивы `values`, `spread: 0`, `warmupExcluded: true` на 390/1440 и scale 1440. Журнальный повтор входит в `n`. Открыт соседний дефект порта/пробела — блокер 1 этой сводки. |
| 3 | BASE-02.05 тайм-аут не виден; unchanged-tick не перечитывает тик | Закрыт. Шесть live-проб: `missing-port`, `unchanged-tick` (`tickBefore`/`tickAfterStep` `"0"`, `tickRereadAfterMs: 250`), `zero-channels-changed` (тик `1→2`, `changedNetworkCount: 0`), `two-channels-changed` (`green_1`/`green_2`), `publication-timeout` (`timedOut: true`, `waitMs: 30028`, тик `"0"`/`"0"`), `step-click-blocked` (`stepDisabled: true`, `clickRejected: true`). Все `valid: false`, `liveProbe: true`, `synthetic: false`. Verify требует все шесть case и `validateInvalidRepeatObservation`. |
| 4 | BASE-02.07 серии без Chromium/контекстов; пересъёмка run 1 уничтожит targeted 2/3 | Закрыт для методики TESTS. В `wall-time-series-isolated.mjs` есть `--retargeted-run=1` / `--targeted-run=N`: переснимается только указанный run, остальные targeted сохраняются, `--full` по-прежнему отдельно. Строки серий содержат `chromiumDockerInvocations: 1`. `--metadata-only` сохранил full 3× (`pass 1160`) и targeted 2/3 (`pass 161`). Run 1 остаётся `integrity: damaged`, лог truncated. Пересъёмка run 1 отложена: в `docker-ps-control-tests.txt` живы `elastic_mahavira` и `elated_antonelli`. |
| — | JSON контролей 01.01/01.02/03.02 | Закрыт. `verify-snapshot-manifest-control.json`: `hashAligned: true`, 77/77, `detectsOmittedSkip: true`. `verify-discovery-name-control.json`: `fullAligned: true`, `detectsOmitted: true`, `reproMatch: true`. `verify-crosswalk-gap-control.json`: `detectsGap: true`, 239 строк. |
| — | rsync копии | Закрыт. Байты host = `.cursor` copy = `.agents` copy по методике, control, verify, wall, JSON контролей, `protocol.md`. |

Ранее закрытые пункты сохраняются на новом control: ten-by-ten 10/10, оба `listVisible: true` на 390 и 1440, `controlFound`/`ariaExpanded`; scale 1000 DOM-ключей, `null→9999`, один `green_1000`, `valuesSnapshot`; порт `red_1→red_2` и связь; пробел сохраняет digest рёбер; Worker `workerCreated`/`revisionMatch`; debounce 1000.

## Покрытие по ID

| ID | Утверждение | Что ловит | Факт на TESTS 05 |
|---|---|---|---|
| BASE-01.01 | Манифест, хеши копии, пропуск dirty-файла | Потерянный вход снимка | JSON контроля GREEN: `hashAligned`, 77 файлов, HEAD совпадает. |
| BASE-01.02 | Discovery двух чтений vs журнал; пропуск имени | Потерянный набор | JSON контроля GREEN: `fullAligned`, `detectsOmitted`, 1160 vs 1146, 23 runtime-имени. Skip: 0. |
| BASE-01.03 | Запись unit/browser/c8 только в копии | Запись вне копии | Переиспользование: unit 844, `hostLcovUnchanged`. На TESTS — ограничение. |
| BASE-02.01 | Worker, revision, 1000 мс; отдельно без Worker | Ложный Worker | Probe: production `workerCreated: true`, revision 1=1, debounce 1000; preload `workerCreated: false`. Probe по-прежнему вызывает `checkSection`. |
| BASE-02.02 | 10/10, оба раскрытия видимы | Скрытое раскрытие | Host control: 390 и 1440, `listVisible: true` у links и signal. Copy verify проверяет `validateTenByTenJournal`. |
| BASE-02.03 | 1000 ключей, один канал, MO, DOM | Ложный масштаб | Host: 1000 ключей, `null→9999`, `changedNetworks: ["green_1000"]`, fallback выключен, снимки значений есть. |
| BASE-02.04 | Порт и пробел, 0/1000, обе ширины | Пауза вместо готовности | Четыре port и четыре space годные; `inputMs`/`publicationWaitMs`; рёбра пробела совпали. |
| BASE-02.05 | Живые контроли отказа; исключение из выборки | Зачёт невалидного повтора | Шесть проб в control JSON, наблюдения проходят `validateInvalidRepeatObservation`. `invalidRepeatRuns` вне credit `n`. |
| BASE-02.06 | ≥30 валидных повторов после прогрева; сырые выборки | Короткая или смешанная выборка | 30 reps отложены. UI/scale копят `values` после прогрева. Порт/пробел при команде задания дадут `n: 27`. |
| BASE-02.07 | 3× targeted/full, Chromium/контексты | Смешение нагрузки | Run1 — damaged; run 2/3 — `pass 161`; full 3× — `pass 1160`. Флаг `--retargeted-run=1` готов. Пересъёмка run 1 отложена из‑за docker. |
| BASE-03.01 | Файл, имя, уровень, режим, свойство, владелец, судьба | Потерянная строка | 239 строк. |
| BASE-03.02 | Потребители; удаление строки карты | Неучтённый потребитель | JSON `detectsGap: true`. На TESTS достаточно. |

Обязательный перечень TESTS: BASE-01.01–03, BASE-02.01–07, BASE-03.01–02. GREEN этапа не выполнен. Перечень для IMPLEMENTATION в этой сводке не утверждается.

## Согласованность с действующими тестами

Конфликтующих ожиданий при одинаковых условиях нет.

- Рабочий профиль протокола (Worker, debounce 1000, 390/1440) и `test:full` / targeted (preload no-worker, 0 мс, 768×1024) — разные режимы.
- BG-02 требует один recalc на валидную смену порта; протокол пишет тайминги.
- Стенд `topology-debounce-timing.mjs` и baseline-протокол — разные стенды.
- Бюджет ввода 0020/0012 исключён (`excludes0020InputBudget: true`).
- Ten-by-ten 10/10 совпадает с 0020/0008.

Совместимых дублей, которые блокировали бы этап, нет.

## RED / контроль

- Старый isolated журнал остаётся RED: 6 issues (`tick «—»`, `scale-1000-combinators`, port reps=9).
- Host `controlGreen.pass: true` относится к текущему скрипту: sha256 совпал, `missing-port.afterEditPort: null`.
- UI credit на control: warmup 1 исключён, журнальный повтор дал `n: 1` с сырым `values`. Это контроль методики, не зачётные 30 повторов.
- Port/space на control: `portWarmup: 0`, `reps: 1`, `n: 1`. Этот режим скрывает зачётный цикл с `PORT_WARMUP=3` и `PORT_REPS=30`.
- `docker-ps-control-tests.txt` показывает `elastic_mahavira` и `elated_antonelli`. Для зачётных серий такая нагрузка недопустима; на TESTS пересъёмка run 1 из‑за этого отложена по поручению.

Проверка пунктов поручения:

| Пункт | Результат |
|---|---|
| `methodologyAttestation.sha256Match` | `true`; host sha256 скрипта = control = verify = copy. |
| credit warmup/values/spread | UI ten-by-ten и scale: warmup исключён, есть `values` и `spread`. Порт/пробел пишут те же поля, но зачётный цикл короче 30. |
| 6 invalid probes | Все шесть case в `invalidRepeatRuns`, наблюдения отказа записаны. |
| wall `--retargeted-run` | Флаг есть; без `--full` сохраняет targeted 2/3 и full 3×. Run 1 не переснимали. |
| copy rsync | 21 файл методики/контролей совпали по sha256; `.agents` → `.cursor`. |
| JSON контролей | BASE-01.01, BASE-01.02, BASE-03.02 GREEN; copy verify `controlPass: true`. |
| retarget run1 / docker | Пропуск допустим на TESTS. Методика пересъёмки есть; сам прогон отложен. |

## Блокеры

Порядок — по причине: сначала зачётный цикл порта/пробела, без которого IMPLEMENTATION не наберёт 30 повторов утверждённым скриптом.

### 1. BASE-02.06 — порт и пробел после прогрева дают 27 выборок вместо 30

- **Место:** `media/baseline-performance-protocol.mjs` строки 46–47 и 757–758: `PORT_REPS` по умолчанию 30, `PORT_WARMUP` вне control равен 3, цикл `for (let rep = 0; rep < PORT_REPS; rep += 1)` и `portCreditRep = rep >= PORT_WARMUP`. Команда задания для IMPLEMENTATION задаёт `BASELINE_PORT_DEBOUNCE_REPS=30` и не задаёт `BASELINE_PORT_WARMUP`. UI-цикл рядом корректен: `rep < WARMUP + REPS`. Control снимался с `portWarmup: 0`, поэтому `n: 1` этот дефект не показывает. `protocol.md` обещает **30** повторов порта/пробела на 390 и 1440. Verify проверяет сырой массив только у `creditSeriesSampling.scale[1440]`.
- **Основание:** критерий BASE-02.06 и контракт требуют не меньше 30 валидных повторов на сочетание после прогрева, плюс сырые выборки, n, медиану, p95, максимум и разброс. При параметрах задания цикл выполнит reps 0–29, в выборку войдут reps 3–29 — 27 значений на каждую ширину и каждый debounce 0/1000 для порта и пробела. Правка скрипта после PASS вернёт этап на TESTS. Обход через `BASELINE_PORT_WARMUP=0` снимет прогрев, который скрипт уже объявил для зачётной серии.
- **Первый шаг:** сделать число зачётных повторов порта/пробела равным `PORT_REPS` после `PORT_WARMUP` дополнительных прогонов (как `WARMUP + REPS` у UI) либо явно считать `PORT_REPS` зачётными и крутить цикл `PORT_WARMUP + PORT_REPS`. Verify должен краснеть, если в зачётном режиме `portDebounceByViewport[*].spaceHandlerMs/portHandlerMs` дают `n < 30` или нет `values`. Повторить `BASELINE_CONTROL_MODE=1` и `baseline-protocol-verify.mjs` на неизменённом после прогона исходнике; синхронизировать копию.
- **Проверка:** при `PORT_WARMUP=3` и `PORT_REPS=30` исходник копит 30 credit-значений на сочетание; control может оставить `n=1` при одном повторе; sha256 нового скрипта совпадает с новым control/verify; копия байт-в-байт равна host.

BASE-01.01/01.02/03.02 на JSON контролей закрыты. BASE-02.01–02.05 на текущем control закрыты с прежними ограничениями (`checkSection`, `portValueBefore: null` до появления `signal-A`, `step-click-blocked.tickBefore: "—"`). BASE-02.07: методика `--retargeted-run=1` готова, run 1 остаётся damaged до IMPLEMENTATION.

## Рекомендации

- Перед control и сериями остановить `elastic_mahavira` и `elated_antonelli`.
- Probe BASE-02.01: после rail сменить порт и сопоставить revision `inspectProject`.
- `expandLinksMs.ok` ставить только вместе с `listVisible`.
- В `step-click-blocked` довести тик до числа, как в остальных scale-пробах.
- Copy verify после финального rsync лучше перезапускать, а не только копировать host JSON.
- `page.waitForFunction(fn, { timeout })` в пробе `publication-timeout` и в `waitForEditorReady` передаёт options вторым аргументом; Playwright читает его как `arg`, фактический `waitMs: 30028` совпадает с тайм-аутом по умолчанию 30 с. Для живой пробы отказа этого достаточно; для загрузок 1000 сетей лучше передавать `null` и `{ timeout }` третьим аргументом.
- `tests-id-map.md` для BASE-02.05 всё ещё пишет «5 live пробы»; скрипт и verify уже требуют шесть.
- `protocol.md` для TESTS control пишет «1 rep, 0 warmup»; текущий control UI шёл с `warmup: 1`.
- Запуск `wall-time-series-isolated.mjs` без `--metadata-only` и без `--retargeted-run` по-прежнему переснимает targeted 1–3. На IMPLEMENTATION фиксировать команду с `--retargeted-run=1` и без `--full`.
- Исторические строки wall по-прежнему с `intervalStartedAt: null`; после пересъёмки run 1 новые поля интервала появятся у этой серии.
- `run-baseline-performance-isolated.mjs` всё ещё задаёт `BASELINE_PORT_DEBOUNCE_REPS=9` — для зачёта использовать команду задания с 30.

## Итог

**CHANGES_REQUIRED.** Аттестация текущего protocol-скрипта закрыта (`sha256Match: true`), UI credit исключает прогрев и пишет `values`/`spread`, шесть проб отказа наблюдают отказ, `--retargeted-run=1` сохраняет годные серии, копия синхронизирована, JSON контролей BASE-01/03 GREEN. Targeted run 1 по-прежнему damaged; 30 повторов и пересъёмку run 1 задание и поручение разрешают отложить. Утвердить этап нельзя: зачётный цикл порта и пробела при прогреве 3 и `PORT_REPS=30` даёт 27 выборок, поэтому перечень IMPLEMENTATION ещё нельзя зафиксировать.

Следующий шаг Composer: закрыть блокер 1, повторить control/verify на неизменённом после прогона исходнике, синхронизировать копию, не запускать зачётные 30 повторов и не переснимать targeted run 1, пока docker занят отладочными контейнерами.
