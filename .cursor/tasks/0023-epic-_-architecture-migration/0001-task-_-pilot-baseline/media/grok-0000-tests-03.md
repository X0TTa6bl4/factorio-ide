# Grok: TESTS 03 — 0023/0001

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 03
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущие сводки:** [grok-0000-tests-01.md](./grok-0000-tests-01.md), [grok-0000-tests-02.md](./grok-0000-tests-02.md) (оба `CHANGES_REQUIRED`)
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`; host control `baseline-performance-protocol-control.json` (`capturedAt` 2026-12-19T23:08:52.022Z); host verify `baseline-protocol-verify.json` (`capturedAt` 2026-12-19T23:08:52.060Z, `controlGreen.pass: true`); probe host `worker-mode-probe.json` (`capturedAt` 2026-12-19T20:20:24.999Z).
- **Область diff:** fix-up методики и контролей в host `media/` после ревью 02. Продуктовый код не проверялся как diff. Команды задания выполняются из корня изолированной копии; сверены host `media/` и `isolated-snapshot/tree/.cursor/.../media/` плюс `.agents/.../media/`.

На TESTS допустимо отложить полные 30 повторов и пересъёмку targeted run 1, если методика и контроли закрыты. Host control закрыл видимость раскрытия сигнала и digest рёбер пробела. К IMPLEMENTATION переходить нельзя: копия исполнит устаревшие `protocol.md`, `baseline-protocol-verify.mjs` и probe JSON; живые контрпримеры BASE-02.05 не наблюдают заявленный отказ; scale в credit-цикле не копит выборку.

Прогон контролей в этом ревью не повторялся: режим чтения артефактов. Выводы по host control/verify опираются на сохранённые JSON и исходники скриптов.

## Судьба замечаний ревью 02

| # | Блокер 02 | Статус |
|---|---|---|
| 1 | BASE-02.02 раскрытие сигнала при `listVisible: false` | Закрыт на host control. На 390 и 1440: клик `[data-signal-disclosure]`, `expandSignalMs.listVisible: true`, `controlFound: true`, `ariaExpanded: true`; `expandLinksMs.listVisible: true`; состав 10/10. Host `auditControl` вызывает `validateTenByTenJournal`. В копии verify проверяет только `ok`. |
| 2 | BASE-02.05 / 02.06 отбраковка выборки | Не закрыт. Пять `invalidRepeatRuns`. `missing-port` принял `red_99` (`revisionAfter: 2`, `red99Links: 1`). `step-click-blocked`: `stepDisabled: false`, `clickRejected: true` без клика. `unchanged-tick` и `zero-channels-changed` сняты при тике `«—»`. Scale в credit-цикле не копит время. |
| 3 | BASE-02.04 пробел без рёбер графа | Закрыт на host control. Четыре space-журнала: совпали digest рёбер и структурный digest, `graphUnchanged: true`, есть `inputMs` и `publicationWaitMs`. Порт: `red_1→red_2`, связь на `red_2`. |
| 4 | BASE-02.07 targeted run 1 | Повреждение подтверждено: run1 — одна строка BG-01; run 2/3 — `pass 161`; full 3× — `pass 1160`. Пересъёмка run 1 на TESTS отложена. Методика серий без Chromium/контекстов и `docker ps`. |
| 5 | BASE-01.02 `fullAligned` | Скрипт требует `fullAligned && detectsOmitted`. JSON прогона контроля нет; `verification.md` заявляет GREEN. |
| 6 | BASE-01.01 хеши копии | Скрипт считает sha256 dirty host↔копия и требует `hashAligned`. JSON прогона контроля нет; `verification.md` заявляет GREEN по 77 dirty. |

Ранее закрытые пункты 01 на host сохраняются: scale `green_1000` `null→9999`, один канал, `valuesSnapshot`; production `workerCreated`/`revisionMatch`; crosswalk 239 строк (151 assigned + 86 outside + 2 consumer).

## Покрытие по ID

| ID | Утверждение | Что ловит | Факт на TESTS 03 |
|---|---|---|---|
| BASE-01.01 | Манифест, хеши копии, пропуск dirty-файла | Потерянный вход снимка | Скрипт закрывает sha256 и пропуск. 77 dirty, HEAD совпадает. JSON контроля нет. |
| BASE-01.02 | Discovery двух чтений vs журнал; пропуск имени | Потерянный набор | `reproMatch: true`; 1146 vs 1160; 23 runtime-имени объяснены. Контроль требует `fullAligned`. JSON контроля нет. Skip: 0. |
| BASE-01.03 | Запись unit/browser/c8 только в копии | Запись вне копии | Unit 844, `hostLcovUnchanged`; c8 в копии. На TESTS — ограничение. |
| BASE-02.01 | Worker, revision, 1000 мс; отдельно без Worker | Ложный Worker | Host probe/control: production Worker, revision 1=1, debounce 1000; preload `workerCreated: false`. Probe вызывает `checkSection`. В копии `worker-mode-probe.json` от 13:37 всё ещё `workerCheckLogDelta`. |
| BASE-02.02 | 10/10, оба раскрытия видимы | Скрытое раскрытие | Host control закрыт. Copy verify не проверяет `listVisible`. |
| BASE-02.03 | 1000 ключей, один канал, MO, DOM | Ложный масштаб | Host: 1000 DOM-ключей, `null→9999`, `changedNetworks: ["green_1000"]`, fallback выключен. |
| BASE-02.04 | Порт и пробел, 0/1000, обе ширины | Пауза вместо готовности | Host: четыре port и четыре space годные; пробел сохраняет рёбра. |
| BASE-02.05 | Живые контроли отказа; исключение из выборки | Зачёт невалидного повтора | Не закрыт. См. блокер 2. |
| BASE-02.06 | ≥30 валидных повторов | Короткая выборка | 30 reps отложены. Scale credit не копит выборку — методику нельзя утвердить. |
| BASE-02.07 | 3× targeted/full, Chromium/контексты | Смешение нагрузки | Run1 damaged подтверждён. Пересъёмка отложена. Счётчиков Chromium/контекстов нет. `validate-wall-targeted-series.mjs` GREEN означает «run1 повреждён», не готовность серий. |
| BASE-03.01 | Файл, имя, уровень, режим, свойство, владелец, судьба | Потерянная строка | 239 строк. Закрыт. |
| BASE-03.02 | Потребители; удаление строки карты | Неучтённый потребитель | Контроль стенда `topology-debounce-timing.mjs`. На TESTS достаточно. |

Обязательный перечень TESTS: BASE-01.01–03, BASE-02.01–07, BASE-03.01–02. GREEN этапа не выполнен.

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
- Host `controlGreen.pass: true` не закрывает этап: copy verify не смотрит `listVisible`; invalid-пробы проходят `validateInvalidRepeatEntry` по флагам, без проверки наблюдаемого отказа.
- `docker-ps-control-tests.txt` показывает два отладочных контейнера `elastic_mahavira` и `elated_antonelli`. Для зачётных серий такая нагрузка недопустима.

## Блокеры

Порядок — по причинам: сначала копия, из которой задание велит запускать команды, затем живая отбраковка и накопление выборки, затем поля wall-серий.

### 1. Изолированная копия не содержит утверждаемую методику проверки

- **Место:** `media/isolated-snapshot/tree/.cursor/tasks/.../media/baseline-protocol-verify.mjs` (нет `validateTenByTenJournal`, нет `creditExclusionPolicy`, required invalid без `step-click-blocked`); тот же файл в `.agents/.../media/`; copy `protocol.md` (старые стенды `baseline-ui-timing.mjs`, 9 повторов debounce, схема ~800 комбинаторов); copy `worker-mode-probe.json` (`capturedAt` 2026-12-19T13:37:05.803Z, `workerCheckLogDelta: 1`). Host verify/protocol/probe обновлены. Copy `baseline-protocol-verify.json` скопирован с host (`capturedAt` 23:08:52) при старом скрипте verify.
- **Основание:** задание требует команды из корня изолированной копии. Copy verify снова зачтёт ten-by-ten по `ok` без `listVisible`. Copy `protocol.md` описывает другую методику. Ревью 01 уже блокировало старый скрипт в копии.
- **Первый шаг:** скопировать в оба дерева копии актуальные host-файлы методики: `baseline-protocol-verify.mjs`, `protocol.md`, `worker-mode-probe.json`, `worker-mode-probe.mjs` и остальные изменённые скрипты; сверить байты host↔`.cursor`↔`.agents`.
- **Проверка:** copy verify импортирует `validateTenByTenJournal` и требует `listVisible`; copy `protocol.md` совпадает с host; copy probe JSON содержит `workerCreated` без опоры на `workerCheckLogDelta`.

### 2. BASE-02.05 — живые контроли не наблюдают заявленный отказ

- **Место:** `runInvalidRepeatProbes` в `media/baseline-performance-protocol.mjs`; записи `invalidRepeatRuns` в host control JSON; `validateInvalidRepeatEntry` проверяет флаги `liveProbe`/`observed`/`synthetic`/`valid`/`reason`.
- **Основание:** критерий требует контрольные прогоны с отсутствующим портом, неизменным тиком, нулём или двумя изменёнными каналами; ошибки клика и тайм-ауты должны быть видны. Факты control:
  - `missing-port`: текст `red_1→red_99`, затем `validatePortJournal` с заранее `acceptedLinkOnRed2: false`. Журнал: `revisionAfter: 2`, `red99Links: 1`. Правило в JSON говорит «не публикуется», наблюдение показывает публикацию и связь.
  - `unchanged-tick`: `tickBefore=tickAfter=«—»` без попытки шага на готовом прогоне.
  - `zero-channels-changed`: DOM прочитан без шага, тик `«—»`, целевое значение `null`.
  - `two-channels-changed`: живой шаг, `green_1` 1→1112, `green_2` 2→2224 — годный контрпример.
  - `step-click-blocked`: код ставит `clickRejected = !stepDisabled`; в журнале `stepDisabled: false`, `clickRejected: true`, клик не выполнялся. Тайм-аута как отдельной пробы нет.
- **Первый шаг:** для missing-port выбрать имя, которое продукт отвергает, дождаться публикации и записать отсутствие связи; для unchanged-tick и zero-channels довести редактор до числового тика и измерить scale-журнал; для клика кликнуть disabled `#step` либо зафиксировать фактический отказ Playwright; добавить наблюдаемый timeout; verify должен краснеть, если `red99Links > 0` или `clickRejected` при `stepDisabled: false`.
- **Проверка:** пять RED-записей с измеренными полями отказа; two-channel оставить как сейчас; искусственный `valid: true` валит verify.

### 3. BASE-02.06 — scale не копит credit-выборку

- **Место:** цикл `uiScenarios` в `baseline-performance-protocol.mjs`: для ten-by-ten `expandSamples.push` при `sample.valid === true`; для scale только `if (collectJournal) visibleJournal.push(...)`. `measureScaleStep` в credit-режиме возвращает `{ valid }`, цикл это значение не читает.
- **Основание:** критерий требует ≥30 валидных повторов на действие. 30 повторов можно отложить только если скрипт умеет копить и отбраковывать выборку. Сейчас IMPLEMENTATION получит scale без `n`/медианы/p95.
- **Первый шаг:** копить валидные scale-повторы так же, как ten-by-ten; невалидный sample не увеличивает `n`; писать сырые времена и статистику в выход credit-series.
- **Проверка:** control может оставить `n=1` в журнале; в исходнике credit-ветки scale есть массив выборок и `summarize`; невалидный journal не попадает в массив.

### 4. BASE-02.07 — методика wall-серий не пишет обязательные поля

- **Место:** `wall-time-series-isolated.mjs` (нет `docker ps`, интервалов, Chromium/контекстов); `wall-time-isolated-series.json` (`concurrencyNote`: параллельные контейнеры не логировались); `validate-wall-targeted-series.mjs` принимает GREEN при `integrity: damaged`.
- **Основание:** критерий требует состав, коды, wall time, запуски Chromium и контексты, исключение пересечений. Пересъёмку run 1 можно отложить. Утвердить методику без полей, которые IMPLEMENTATION обязан заполнить, нельзя: правка скрипта после PASS вернёт этап на TESTS. Запуск текущего скрипта без `--full` перезапишет 3× full одним historical fallback.
- **Первый шаг:** дописать в скрипт серий `docker ps` до/после, интервалы, счётчики Chromium/контекстов; запретить перезапись годных full 3×; пересъёмку только targeted run 1 оставить на IMPLEMENTATION после `docker ps` без второго тест-контейнера.
- **Проверка:** исходник серий пишет новые поля; dry-сверка JSON сохраняет три full; run1 остаётся `damaged` до пересъёмки IMPLEMENTATION.

BASE-01.01/01.02: скрипты требуют `hashAligned`/`fullAligned`. Сохранить JSON прогона контроля в `media/` при следующем проходе. BASE-02.01 на host достаточен с ограничением `checkSection`. BASE-02.02–02.04 на host control закрыты. BASE-03 закрыт.

Перечень для IMPLEMENTATION в этой сводке не утверждается.

## Рекомендации

- Host `auditControl` проверять `workerProduction.workerCreated` и `revisionMatch`.
- Обновить host `protocol.md`: там всё ещё `workerCheckLogDelta>0`.
- Probe BASE-02.01: после rail сменить порт и сопоставить revision `inspectProject`.
- `expandLinksMs.ok` ставить только вместе с `listVisible`.
- Перед control и сериями остановить отладочные контейнеры scale-probe.
- Писать JSON выходов `verify-snapshot-manifest-control.mjs` и `verify-discovery-name-control.mjs`.

## Итог

**CHANGES_REQUIRED.** На host закрыты expandSignal `listVisible`, digest рёбер пробела, скрипты `hashAligned`/`fullAligned`. Targeted run 1 по-прежнему damaged; пересъёмку и 30 повторов задание разрешает отложить. Утвердить этап нельзя: копия содержит старые verify/`protocol.md`/probe JSON, BASE-02.05 не даёт живой отказ missing-port/клика/тика, scale не копит credit-выборку, wall-скрипт не пишет Chromium/контексты.

Следующий шаг Composer: закрыть блокеры 1→4, синхронизировать копию, повторить control/verify и контрпримеры, не запускать зачётные 30 повторов. Это было ревью TESTS 3/3.
