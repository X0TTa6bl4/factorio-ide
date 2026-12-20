CHANGES_REQUIRED `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0000-tests-04.md`

# Grok: TESTS 04 — 0023/0001

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 04 (вне лимита 3/3 — по поручению пользователя продолжить волну)
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущая сводка:** [grok-0000-tests-03.md](./grok-0000-tests-03.md) (`CHANGES_REQUIRED`); ранее [grok-0000-tests-01.md](./grok-0000-tests-01.md), [grok-0000-tests-02.md](./grok-0000-tests-02.md)
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`; host control `baseline-performance-protocol-control.json` (`capturedAt` 2026-12-19T23:16:19.446Z, `runContext: host-working-tree`); host verify `baseline-protocol-verify.json` (`capturedAt` 2026-12-19T23:16:19.494Z, `controlGreen.pass: true`); probe `worker-mode-probe.json` (`capturedAt` 2026-12-19T23:14:59.450Z); wall `wall-time-isolated-series.json` (`capturedAt` 2026-12-19T23:14:52.170Z, `runTelemetry.metadataOnly: true`). Текущий `baseline-performance-protocol.mjs` на диске новее control (mtime 2026-12-20T02:16:36 vs control 02:16:19).
- **Область diff:** fix-up методики и контролей в host `media/` после ревью 03. Продуктовый код не проверялся как diff. Сверены host `media/` и `isolated-snapshot/tree/.cursor/.../media/`; `.agents` в копии — symlink на `.cursor`. Прогон контролей в этом ревью не повторялся: режим чтения артефактов.

На TESTS допустимо отложить 30 повторов и пересъёмку targeted run 1, если методика и контроли закрыты и IMPLEMENTATION может стартовать с зафиксированным перечнем. Копия теперь совпадает с host по байтам методики. К IMPLEMENTATION переходить нельзя: control JSON снят скриптом с `readPort` `\S+`, после прогона regex сменили на `red_\d+` без повторного control; credit-цикл включает прогрев и не пишет сырые выборки; тайм-аут как наблюдаемый отказ не показан; wall-строки серий по-прежнему без Chromium/контекстов, а пересъёмка без `--metadata-only` стирает годные targeted 2/3.

## Судьба замечаний ревью 03

| # | Блокер 03 | Статус |
|---|---|---|
| 1 | Изолированная копия без утверждаемой методики | Закрыт по байтам. sha256 22 файлов методики/контролей host = `.cursor` copy = `.agents` copy. Copy verify импортирует `validateTenByTenJournal` и `validateInvalidRepeatObservation`. Copy `protocol.md` совпадает с host (`workerCreated` + `revisionMatch`). Copy probe JSON `capturedAt` 23:14:59, `workerCreated`. Copy `baseline-protocol-verify.json` байт-в-байт равен host (`controlPass: true`) — это rsync выхода host, не независимый прогон; при совпадении скриптов этого достаточно, если control соответствует текущему исходнику. |
| 2 | BASE-02.05 живые контроли не наблюдают отказ | Частично. `validateInvalidRepeatObservation` есть. Control: `missing-port` `red_output: 1` → `invalid-port`, `portRejected: true`, `badNetworkLinks: 0`, `red1Links` 30→30; `unchanged-tick` `0`/`0`; `zero-channels-changed` тик `1→2`, `changedNetworkCount: 0`; `two-channels-changed` `green_1`/`green_2`; `step-click-blocked` `stepDisabled: true`, реальный клик, `clickRejected: true`. Не закрыт: control снят до правки regex; `unchanged-tick` пишет `tickAfterStep: tickBefore` без повторного чтения; отдельной пробы тайм-аута нет. |
| 3 | BASE-02.06 scale не копит credit-выборку | Частично. В исходнике есть `scaleStepSamples` и `creditSeriesSampling.scale[1440]`. Control `n: 0` объясним режимом `warmup: 0, reps: 1` и `collectJournal`. Не закрыт: прогрев попадает в выборку, журнальный повтор из `n` выкидывается, сырых времён и разброса нет. |
| 4 | BASE-02.07 методика wall-серий | Частично. Появился `runTelemetry` с `dockerPsBefore/After`. `chromiumDockerInvocations: {targeted:0, full:0}` при `metadataOnly: true`. Строки `fullSeries`/`targetedSeries` без интервалов и счётчиков. Запуск без `--metadata-only` обнуляет targeted 1–3. |
| — | JSON контролей 01.01/01.02 | Закрыт. `verify-snapshot-manifest-control.json`: `hashAligned: true`, 77/77, `detectsOmittedSkip: true`. `verify-discovery-name-control.json`: `fullAligned: true`, `detectsOmitted: true`, `reproMatch: true`. `verify-crosswalk-gap-control.json`: `detectsGap: true`, 239 строк. |

Ранее закрытые пункты сохраняются на host control: ten-by-ten 10/10, оба `listVisible: true` на 390 и 1440, `controlFound`/`ariaExpanded`; scale 1000 DOM-ключей, `null→9999`, один `green_1000`, `valuesSnapshot`; порт `red_1→red_2` и связь; пробел сохраняет digest рёбер; Worker `workerCreated`/`revisionMatch`; debounce 1000.

## Покрытие по ID

| ID | Утверждение | Что ловит | Факт на TESTS 04 |
|---|---|---|---|
| BASE-01.01 | Манифест, хеши копии, пропуск dirty-файла | Потерянный вход снимка | JSON контроля GREEN: `hashAligned`, 77 файлов, HEAD совпадает. |
| BASE-01.02 | Discovery двух чтений vs журнал; пропуск имени | Потерянный набор | JSON контроля GREEN: `fullAligned`, `detectsOmitted`, 1160 vs 1146, 23 runtime-имени. Skip: 0. |
| BASE-01.03 | Запись unit/browser/c8 только в копии | Запись вне копии | Переиспользование: unit 844, `hostLcovUnchanged`. На TESTS — ограничение. |
| BASE-02.01 | Worker, revision, 1000 мс; отдельно без Worker | Ложный Worker | Probe: production `workerCreated: true`, revision 1=1, debounce 1000; preload `workerCreated: false`. Probe по-прежнему вызывает `checkSection`. |
| BASE-02.02 | 10/10, оба раскрытия видимы | Скрытое раскрытие | Host control: 390 и 1440, `listVisible: true` у links и signal. Copy verify проверяет `validateTenByTenJournal`. |
| BASE-02.03 | 1000 ключей, один канал, MO, DOM | Ложный масштаб | Host: 1000 ключей, `null→9999`, `changedNetworks: ["green_1000"]`, fallback выключен, снимки значений есть. |
| BASE-02.04 | Порт и пробел, 0/1000, обе ширины | Пауза вместо готовности | Четыре port и четыре space годные; `inputMs`/`publicationWaitMs`; рёбра пробела совпали. |
| BASE-02.05 | Живые контроли отказа; исключение из выборки | Зачёт невалидного повтора | Наблюдения в control JSON лучше, чем на ревью 03. Текущий исходник control не аттестует. Тайм-аут не показан. |
| BASE-02.06 | ≥30 валидных повторов после прогрева; сырые выборки | Короткая или смешанная выборка | 30 reps отложены. Скрипт для IMPLEMENTATION ещё нельзя утвердить: прогрев в `n`, нет сырых массивов и разброса. |
| BASE-02.07 | 3× targeted/full, Chromium/контексты | Смешение нагрузки | Run1 — одна строка BG-01; run 2/3 — `pass 161`; full 3× — `pass 1160`. `runTelemetry` есть, счётчики серий — нет. Пересъёмка run 1 отложена, но текущий скрипт для неё небезопасен. |
| BASE-03.01 | Файл, имя, уровень, режим, свойство, владелец, судьба | Потерянная строка | 239 строк (`assignedCount` 153 включая потребителей + 86 outside). |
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

- Старый isolated журнал остаётся RED: 9 issues (`tick «—»`, `scale-1000-combinators`, 9 port reps).
- Host `controlGreen.pass: true` относится к JSON, снятому предыдущей версией `readPort` (`\S+`: `beforePort: "red_1,"`, `afterEditPort: "1,"`). Текущий `red_\d+` для `missing-port` даст `afterEditPort: null`. Verify эти поля не смотрит, поэтому GREEN на старом JSON не аттестует текущий скрипт.
- `creditSeriesSampling.*.n = 0` на control согласуется с `collectJournal` на единственном повторе; это не доказательство накопления 30 повторов.
- `docker-ps-control-tests.txt` и `runTelemetry.dockerPsBefore` показывают два отладочных контейнера `elastic_mahavira` и `elated_antonelli`. Для зачётных серий такая нагрузка недопустима.

Проверка пунктов поручения:

| Пункт | Результат |
|---|---|
| rsync копии | Байты host↔копия совпали по 22 файлам методики и контролей. |
| `invalidRepeatObservation` | Функция `validateInvalidRepeatObservation` подключена в verify. Наблюдения в текущем control JSON проходят её правила. Исходник после control изменён. |
| `creditSeriesSampling` | Поле есть; scale копит `stepApplyMs`. Выборка включает прогрев, сырых значений нет. |
| JSON контролей | `verify-snapshot-manifest-control.json`, `verify-discovery-name-control.json`, `verify-crosswalk-gap-control.json` на месте и GREEN. |
| copy verify `controlPass` | Copy JSON `controlGreen.pass: true`, байты равны host. |
| `runTelemetry` в wall JSON | Объект есть: `dockerPsBefore/After`, `chromiumDockerInvocations` 0/0, `metadataOnly: true`. |

## Блокеры

Порядок — по причинам: сначала аттестация текущего скрипта, затем выборка IMPLEMENTATION, затем наблюдаемые отказы и безопасная пересъёмка wall.

### 1. Control JSON не соответствует текущему `baseline-performance-protocol.mjs`

- **Место:** `media/baseline-performance-protocol.mjs` строка 485 (`readPort` = `red_\d+`); `media/baseline-performance-protocol-control.json` `invalidRepeatRuns[missing-port]` (`beforePort: "red_1,"`, `afterEditPort: "1,"`); mtime скрипта 02:16:36 после control 02:16:19. Тот же скрипт лежит в копии.
- **Основание:** TESTS утверждает методику по контрольному повтору. Журнал `missing-port` получен regex `\S+`. После прогона regex вернули к `red_\d+` и сделали rsync без повторного control/verify. Текущий скрипт для `red_output: 1` запишет `afterEditPort: null`. Команда задания из корня копии исполнит уже другой исходник, чем тот, что породил `controlPass: true`.
- **Первый шаг:** зафиксировать один `readPort` для missing-port; повторить `BASELINE_CONTROL_MODE=1` и `baseline-protocol-verify.mjs` на этом исходнике; синхронизировать копию; не править скрипт после control.
- **Проверка:** новый control JSON: поля missing-port совпадают с текущим regex; `capturedAt` control позже mtime скрипта; copy verify снова `controlPass: true` на этих байтах.

### 2. BASE-02.06 — credit-выборка включает прогрев и не хранит сырые времена

- **Место:** `baseline-performance-protocol.mjs` цикл `uiScenarios`: `collectJournal = rep === WARMUP`; в выборку идёт `!collectJournal && sample.valid`. При `WARMUP=3`, `REPS=30` в `expandSamples`/`scaleStepSamples` попадают reps 0–2 (прогрев) и 4–32, журнальный повтор 3 исключается. `summarize` пишет только `n/median/p95/max`. Verify требует лишь наличие `creditSeriesSampling.scale[1440]`.
- **Основание:** критерий и контракт требуют сырые выборки после прогрева, n, медиану, p95, максимум и разброс. Задание разрешает отложить 30 повторов, но IMPLEMENTATION не должен менять утверждённый скрипт. С текущим циклом зачётная серия смешает прогрев с измерением и не сохранит сырые массивы.
- **Первый шаг:** копить только повторы после прогрева, включая журнальный валидный повтор; невалидный sample не увеличивает `n`; в `creditSeriesSampling` писать массив сырых времён, n, медиану, p95, max и разброс; verify красный, если в credit-series нет сырого массива или n учитывает прогрев.
- **Проверка:** исходник исключает `rep < WARMUP`; control может оставить `n=0` при одном журнальном повторе; в credit-series JSON есть `values` и разброс; невалидный journal не попадает в массив.

### 3. BASE-02.05 — тайм-аут не виден; unchanged-tick не перечитывает тик

- **Место:** `runInvalidRepeatProbes`; `validateInvalidRepeatObservation`; `invalidRepeatRuns` в control JSON. Отдельного case тайм-аута нет. `unchanged-tick` кладёт `tickAfterStep: tickBefore` без второго чтения DOM. `step-click-blocked` показывает клик (`clickRejected: true` при `stepDisabled: true`) — эту часть ревью 03 можно считать закрытой после повторного control.
- **Основание:** критерий требует, чтобы ошибки клика и тайм-ауты были видны, а ошибочный повтор исключался из выборки. Клик теперь наблюдается. Тайм-аут ожидания тика/публикации в пробах не записан. Для неизменного тика журнал не доказывает повторное чтение после интервала измерения.
- **Первый шаг:** добавить живую пробу тайм-аута с измеренным отказом и `valid: false`; для `unchanged-tick` повторно прочитать тик и при необходимости scale-поля; verify красный без этих наблюдений. Повторить control после правок блокера 1.
- **Проверка:** в `invalidRepeatRuns` есть timeout-запись с наблюдаемым отказом; `unchanged-tick` содержит два чтения тика; искусственный `valid: true` валит verify.

### 4. BASE-02.07 — серии без Chromium/контекстов; пересъёмка run 1 уничтожит годные targeted 2/3

- **Место:** `wall-time-isolated-series.json` (`runTelemetry.chromiumDockerInvocations` 0/0; строки серий без `intervalStartedAt`/`chromiumDockerInvocations`); `wall-time-series-isolated.mjs` (`metadataOnly` сохраняет серии; иначе `targetedSeries = []` и цикл run 1..3); `validate-wall-targeted-series.mjs` GREEN при `integrity: damaged`.
- **Основание:** критерий требует в каждой серии состав, код выхода, wall time, запуски Chromium и контексты. `runTelemetry` фиксирует docker ps, но не заполняет поля серий. Пересъёмку run 1 можно отложить только если IMPLEMENTATION сможет переснять именно run 1 утверждённым скриптом. Сейчас любой запуск без `--metadata-only` перезапишет `targeted-run1/2/3.log` и JSON targeted. `--full` переснимет годные full 3×. Правка скрипта после PASS вернёт этап на TESTS.
- **Первый шаг:** добавить режим пересъёмки только targeted run 1; писать в каждую новую строку интервал, `docker ps`, число Chromium и контекстов; для сохранённых full/targeted 2/3 либо дописать счётчики из журналов/повторного чтения runner, либо явно ограничить IMPLEMENTATION пересъёмкой только run 1 с уже утверждёнными полями. Запретить скрытую перезапись годных серий.
- **Проверка:** исходник умеет `--targeted-run=1` (или эквивалент) без очистки run 2/3; dry-сверка сохраняет три full; run1 остаётся `damaged` до IMPLEMENTATION; после пересъёмки run 1 в JSON есть Chromium/контексты этой серии.

BASE-01.01/01.02/03.02 на JSON контролей закрыты. BASE-02.01–02.04 на текущем control закрыты с прежними ограничениями (`checkSection`, `portValueBefore: null` до появления `signal-A`). Копия по байтам синхронизирована.

## Рекомендации

- Перед control и сериями остановить `elastic_mahavira` и `elated_antonelli`.
- Probe BASE-02.01: после rail сменить порт и сопоставить revision `inspectProject`.
- `expandLinksMs.ok` ставить только вместе с `listVisible`.
- В `step-click-blocked` довести тик до числа, как в остальных scale-пробах.
- Copy verify после финального rsync лучше перезапускать, а не только копировать host JSON.
- Port/space credit-цикл тоже должен исключать прогрев, если для них вводится warmup.

## Итог

**CHANGES_REQUIRED.** Копия синхронизирована, JSON контролей BASE-01/03 на месте, copy verify `controlPass: true`, в wall JSON есть `runTelemetry`, наблюдения missing-port/клика в сохранённом control сильнее, чем на ревью 03. Targeted run 1 по-прежнему damaged; 30 повторов и пересъёмку run 1 задание разрешает отложить. Утвердить этап нельзя: текущий protocol-скрипт не аттестован последним control, credit-выборка включает прогрев и не пишет сырые времена, тайм-аут не показан, IMPLEMENTATION не может переснять только targeted run 1 утверждённым wall-скриптом.

Следующий шаг Composer: закрыть блокеры 1→4, повторить control/verify на неизменённом после прогона исходнике, синхронизировать копию, не запускать зачётные 30 повторов.
