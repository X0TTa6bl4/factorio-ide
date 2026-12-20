PASS `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0100-tests-02.md`

# Grok: TESTS 02 — 0023/0001/0100

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0100-snapshot-integrity.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 02
- **Вердикт:** PASS
- **Предыдущая сводка этого этапа:** [grok-0100-tests-01.md](./grok-0100-tests-01.md) (`CHANGES_REQUIRED`). Открыта после самостоятельной проверки текущей версии.
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`, `isolatedTreeSha256` съёмки `608b2d85d86a5f12b7dcfb973d78f0eddd8824d55bf6aef57b57ed760d4843b2`. Контроль хешей `verify-snapshot-manifest-control.json` (`capturedAt` 2026-12-19T23:38:34.922Z). Изоляция rev.02: `isolation-write-path-baseline.json` (`frozenAt` 2026-12-19T23:46:25.166Z), `verify-isolation-write-paths.json` (23:46:48.617Z), `verify-host-app-availability.json` (23:46:51.116Z), `verify-isolation-host-control.json` (23:46:51.126Z, `pass: true`). Unit-отчёт `isolated-control-report.json` (`runAt` 2026-12-19T13:56:17.727Z).
- **Область diff:** артефакты TESTS шага 0100 в host `media/`: `0100-tests-evidence.md` rev.02, `isolation-write-path-baseline.json`, `collect-isolation-write-baseline.mjs`, `verify-isolation-write-paths.mjs` / `.json`, `verify-host-app-availability.mjs` / `.json`, обновлённые `verify-isolation-host-control.mjs` / `.json`, `isolated-control-report.json`, `tests-id-map.md`. Переиспользованы `snapshot-manifest.json`, `isolated-snapshot/copy-manifest.json`, `verify-snapshot-manifest-control.json`, журналы unit/full и `isolated-snapshot/tree/dev/artifacts/`. Продуктовые тесты не добавлялись. `test` / `test:full` в этом ревью не повторялись. Read-only сверка хешей, mtime, журналов и скриптов выполнена ревьюером. Контрольные скрипты, которые перезаписывают JSON, повторно не запускались.

На TESTS шаг обязан предъявить методику и контроли BASE-01.01 и BASE-01.03. Полный `test:full` не требуется. Критерии BASE-01.02 и BASE-02.x в этот перечень не входят.

## Полная проверка текущей версии

### BASE-01.01 — перечень, хеши значимых входов, среда, пропуск в контрольной копии списка

| Поле | Содержание |
|---|---|
| Утверждение | 77 dirty-focus путей есть в копии; HEAD копии равен манифесту; `contentSnapshotId` соответствует зафиксированным входам копии; версии среды совпадают с baseline; пропуск одного пути в контрольной копии списка обнаруживается. |
| Что ловит | Потерянный или изменённый вход снимка, чужой HEAD, пропуск dirty-файла в перечне. |
| Источник | `snapshot-manifest.json`, `copy-manifest.json`, `verify-snapshot-manifest-control.mjs` / `.json`, `dev/versions.env`, `runtime-environment.json`. |
| Команда контроля | `docker run … f-logic-dev:1.56.1 node …/verify-snapshot-manifest-control.mjs` |
| Факт | Принятый JSON: `hashAligned: true`, `hashVerifiedCount: 77`, `headMatch: true`, `detectsFullPresent: true`, `omitted: "dev/commands.mjs"`, `detectsOmittedSkip: true`. Независимо: текущий HEAD и `HEAD^{tree}` совпали с манифестом; все 77 dirty-focus путей есть в копии; пересчёт `contentSnapshotId` по методу манифеста **из байтов копии** дал тот же `efb78054…0514`. В перечень входят 0020/PAINT/BG: `pages/code-paint.js`, `src/incremental-topology.js`, `test/browser/global-sections-acceptance.test.mjs`, `test/browser/background-project-analysis.test.mjs` и соседние dirty-focus пути. `dirtyEntryCount` сейчас 225 против 213 на съёмке: к focus добавились host `dev/f-logic` и untracked `test/unit/test-select.test.mjs`; в копии этих новых входов нет. |
| Отрицательный контроль | Скрипт исключает `dev/commands.mjs` из списка присутствующих и проверяет, что `missingFromCopy` возвращает этот путь. На принятом прогоне `detectsOmittedSkip: true`. Hash mismatch ловится циклом `hashAligned`. |
| Среда | Манифест: образ `f-logic-dev:1.56.1`, Node `v22.20.0`, npm `10.9.3`, Playwright `1.56.1`, c8 `12.0.0`, Chromium 141, 4 vCPU. `dev/versions.env` host = copy и совпадает с полями манифеста. `runtime-environment.json` снят 2026-12-19T13:55:17.529Z, Node и Chromium совпадают. Скрипт контроля хешей версии среды не утверждает. |
| Итог ID на TESTS | Копия сохраняет идентичность снимка: HEAD, 77 dirty-focus, пересчитанный `contentSnapshotId`, перечень 0020 и версии среды. Пропуск в контрольной копии списка обнаруживается. Живой host больше не равен снимку по tracked `dev/f-logic` — см. ограничения. Для методики TESTS этого ID достаточно: шаг сверяет исходный снимок, а не пересобирает его из изменившегося рабочего дерева. |

Ограничение контроля: сравнение dirty-focus идёт с **текущим** хостом, не с сохранёнными пофайловыми хешами съёмки. На момент ревью 77/77 dirty-focus host = copy, поэтому повтор контроля dirty-focus мог бы снова стать GREEN, хотя host `contentSnapshotId` уже другой из‑за `dev/f-logic`. Идентичность снимка подтверждается байтами копии.

### BASE-01.03 — запись unit / browser / c8 только в копии

| Поле | Содержание |
|---|---|
| Утверждение | После unit, browser и c8 логи и покрытие появляются в копии. На хосте не меняются исторические media, покрытие и пользовательские файлы. Рабочее приложение остаётся доступным. Состояние путей записи снимается до и после. |
| Что ловит | Запись прогона в хостовое дерево, перезапись archive/0020 media, порчу покрытия хоста, недоступность рабочего приложения. |
| Источник | `isolation-write-path-baseline.json`, `verify-isolation-write-paths.mjs` / `.json`, `verify-host-app-availability.mjs` / `.json`, `verify-isolation-host-control.mjs` / `.json`, `isolated-control-report.json`, `isolated-control-test.log`, `isolated-test-full-report.json`, журналы в `isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/`. |
| Метод «до» | Пара «до» host coverage/media восстановлена из текущего host после прогонов: если mtime/sha256 совпадают с эталоном, host «до» = «после». Независимо: host lcov mtime `2026-12-19T13:46:56.517Z`, host media `13:41–13:43Z` — всё раньше съёмки копии `13:55:06.278Z`, unit `13:56:17.727Z` и full `16:45:57.317Z`. Метод записан в baseline. |
| Unit | Лог: `pass 844`, `fail 0`, `skipped 0`. Mount — `isolated-snapshot/tree`. `workingTreeUntouched`: host lcov mtime до и после `1797688016517.0474`. `coverageWrittenInCopy: false`, `coveragePresentInCopyBeforeUnit/AfterUnit: false`. Команда `node dev/commands.mjs test` в снимке c8 не вызывает. Фаза `unit.pass: true`: host coverage = эталон, продуктовые `pages/`/`src/` host = copy. |
| Browser | Host historical media (0009 `editor-1440/390.png`, 0020 `networks-1440/390-.png`, `tree-head.txt`) совпали с эталоном по mtime и sha256. В копии acceptance PNG переписаны после `preparedAt`; mtime копии `17:37–17:38Z`. Host `tree-head.txt` содержит HEAD, в копии — `unknown`. `browser.pass: true`. |
| c8 / full | `test-full-isolated-final.log` в копии: `pass 1160`, `fail 0`, `skipped 0`, mtime `16:45:57.158Z`. В копии есть `dev/artifacts/coverage/lcov.info` (619814 байт). Текущий lcov копии mtime `17:43:54.408Z` совпадает с окончанием `test-full-run3.log`, не с `isolated-test-full-report.runAt`. Появление покрытия в копии этим подтверждается; конкретный текущий файл относится к поздней серии на той же копии. Host lcov не сдвинут. `c8.pass: true`. |
| Пользовательские файлы | Focus `pages/configure/index.html`, `pages/configure/page.js`, `src/config-editor.js`: host sha256 = copy. На момент ревью `dev/commands.mjs` host = copy (`2753f575…`). |
| Mount | `run-isolated-control.mjs`, `run-isolated-test-full.mjs` и `wall-time-series-isolated.mjs` монтируют `${isoTree}:/workspace`. Контроль ищет `isoTree}:/workspace` и отсутствие `root}:/workspace`. |
| Доступность | `verify-host-app-availability.mjs` монтирует host repo, не копию. HTTP `200` на `http://127.0.0.1:4178/factorio-ide/pages/configure/` и `/ui/`. `pages/configure|event|networks/index.html` host = copy. `pass: true`. |
| Отрицательный контроль | In-memory: сдвиг mtime host media → `browser.pass === false`; сдвиг host lcov → `unit` и `c8` false; отсутствие lcov в копии → `c8` false; mount только `isoTree`. `allNegativeSelfTestsPass: true`. Рабочее дерево не портилось. |
| Агрегатор | `verify-isolation-host-control.json`: фазы, negative controls, availability, `unitReportCoverageWrittenInCopy: false`, `pass: true`. |
| Итог ID на TESTS | Методика закрывает до/после unit, browser и c8, включает media и availability в наблюдаемый исход, краснеет на контрпримере записи вне копии. Сохранённые логи подтверждают зелёный unit/full, skip 0 и c8 в копии. Host media/coverage/focus не изменены изолированными прогонами. Рабочее приложение на host наблюдалось как доступное. |

Какой снимок что подтверждает:

- идентичность входов — копия `isolated-snapshot/tree` и `contentSnapshotId` `efb78054…0514`;
- unit 844 — `isolated-control-report.json` + `isolated-control-test.log`, mount копии;
- full 1160 / первый c8-журнал — `isolated-test-full-report.json` + `test-full-isolated-final.log` в копии, `runAt` 16:45:57Z;
- текущие байты lcov и acceptance PNG в копии — поздние серии `test-full-run1/2/3` на той же копии; host при этом не менялся.

### Согласованность

Продуктовые тесты не добавлялись, новых ожиданий node:test нет. Конфликта утверждений при одинаковых входах, действии и режиме нет.

Совместимые различия условий:

- Unit `test` не пишет c8; `test:full` пишет `dev/artifacts/coverage` внутри mount.
- Поле `coverageWrittenInCopy: false` в unit-отчёте описывает момент unit; текущий lcov копии относится к full/c8. `liveCopyStateNote` это разделяет.
- Host lcov и исторические PNG относятся к рабочему дереву; те же относительные пути в копии — к изолированному mount.
- Preload `test:full` не является рабочим UI-профилем BASE-02 и в перечень 0100 не входит.

`tests-id-map.md` для BASE-01.03 указывает новые скрипты rev.02 и артефакты baseline/verify. Карта согласована с методикой. Для обязательного перечня TESTS шага 0100 методика и контроли достаточны.

### Docker

Новый тестовый контейнер в этом ревью не запускался. Сохранённый `docker-ps-control-tests.txt` по-прежнему показывает отладочные `elastic_mahavira` и `elated_antonelli`. Для будущих прогонов изоляции это конкурирующая нагрузка; на утверждение методики TESTS 0100 не влияет.

## Судьба прошлых замечаний

Сводка [grok-0100-tests-01.md](./grok-0100-tests-01.md). Замечания корня 0001 по BASE-02.x в этот шаг не входят.

| # | Блокер 01 | Судьба на rev.02 |
|---|---|---|
| 1 | Нет до/после по маршрутам browser и c8, host control не ловит запись media | Закрыт. Появились baseline путей, фазы `unit` / `browser` / `c8`, сравнение host media/coverage/focus с эталоном, проверка записи в копии, включение этих полей в `pass`. Независимо подтверждены неизменные host mtime до съёмки копии и перепись media/lcov только в копии. |
| 2 | Отрицательный контроль записи вне копии не исполняется и не моделируется | Закрыт. In-memory tamper host media, host coverage и отсутствия lcov в копии даёт `pass: false` нужной фазы; JSON фиксирует `detected: true`. Mount-инвариант сохранён. |
| 3 | Доступность рабочего приложения не наблюдается | Закрыт. Host-mount, HTTP 200 на входах приложения, совпадение `index.html` с копией, исход в `verify-host-app-availability.json` и агрегаторе. |
| 4 | Unit-отчёт противоречит манифесту по c8 | Закрыт. `isolated-control-report.json`: `coverageWrittenInCopy: false` плюс before/after false; манифест тоже `false`. Появление lcov отнесено к full/c8 через `liveCopyStateNote`. |

Рекомендации 01 про сверку среды, пересчёт `contentSnapshotId` и debug-контейнеры остаются рекомендациями: совпадение среды и идентичность копии подтверждены независимо, отказ контроля при смене версии по-прежнему не показан.

Закрыты все четыре блокера ревью 01. Новых блокеров на текущей версии нет.

## Блокеры

Нет.

## Рекомендации

- Фаза unit в `verify-isolation-write-paths.mjs` берёт `copyCoverageNotWrittenByUnit` из поля baseline `coverageLcovPresent: false`, а collector задаёт это поле константой и не читает `coveragePresentInCopyAfterUnit` из unit-отчёта. Имеет смысл связать фазу с фактическим unit-отчётом.
- Для availability нет отдельного контрпримера «вход отсутствует / сервер не отвечает». Скрипт завершится ошибкой, но JSON отрицательного исхода не показывает.
- В контроль BASE-01.01 добавить сверку версий среды и пересчёт `contentSnapshotId` либо хеш tracked focus, включая `dev/f-logic`. Сейчас host `dev/f-logic` уже не равен копии (`63377bdc…` vs `1d226d7e…`), dirty-focus контроль этого не видит.
- В `0100-tests-evidence.md` явно указать, что текущие mtime lcov и acceptance PNG копии относятся к `test-full-run3`, а не к `isolated-test-full-report.runAt` 16:45:57Z.
- Перед любым новым docker-прогоном остановить `elastic_mahavira` и `elated_antonelli`.
- `isolatedTreeSha256` в copy-manifest относится к съёмке 13:55Z; после записей прогона дерево копии уже другое. Для 0100 опираться на хеши входов и журналы.

## Итог

**PASS.** BASE-01.01 на копии подтверждён: HEAD, 77 dirty-focus, перечень 0020, версии среды, пропуск в контрольной копии списка, пересчитанный `contentSnapshotId` `efb78054…0514`. BASE-01.03 на rev.02 закрывает до/после unit/browser/c8, изоляцию host media/coverage/focus, отрицательный контроль записи вне копии, доступность host-приложения и согласованность unit-отчёта по c8. Полный `test:full` для этого вердикта не требовался.

Перечень, принимаемый для IMPLEMENTATION шага 0100: BASE-01.01 (`verify-snapshot-manifest-control.mjs` + манифест/копия) и BASE-01.03 (`collect-isolation-write-baseline.mjs`, `verify-isolation-write-paths.mjs`, `verify-host-app-availability.mjs`, `verify-isolation-host-control.mjs`, сохранённые unit/full журналы). Версия контролей — артефакты rev.02 с `capturedAt`/`frozenAt` 2026-12-19T23:46Z и принятый hash-control 23:38:34Z.
