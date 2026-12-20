CHANGES_REQUIRED `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/grok-0100-tests-01.md`

# Grok: TESTS 01 — 0023/0001/0100

- **Задание:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0100-snapshot-integrity.md`
- **Родитель:** `.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/0000-pilot-baseline.md`
- **Этап:** tests
- **Индекс:** 01
- **Вердикт:** CHANGES_REQUIRED
- **Предыдущая сводка этого этапа:** нет (первое ревью шага 0100). Для сверки истории после самостоятельной проверки открыт `media/grok-0000-tests-05.md` корня 0001.
- **Проверенная версия:** снимок `contentSnapshotId` `efb78054888f9e1fc41c1d9709953332ea55ace416597660e128727b1a470514`, HEAD `956e151edc49f68f83ecf5fd90e39a3a689101fe`, `isolatedTreeSha256` `608b2d85d86a5f12b7dcfb973d78f0eddd8824d55bf6aef57b57ed760d4843b2`. Контроль хешей `verify-snapshot-manifest-control.json` (`capturedAt` 2026-12-19T23:38:34.922Z). Контроль изоляции `verify-isolation-host-control.json` (`capturedAt` 2026-12-19T23:39:24.941Z, `pass: true`).
- **Область diff:** артефакты TESTS шага 0100 в host `media/`: `0100-tests-evidence.md`, `verify-snapshot-manifest-control.json`, `verify-isolation-host-control.mjs` / `.json`, `tests-id-map.md`. Переиспользованы `snapshot-manifest.json`, `isolated-snapshot/copy-manifest.json`, `isolated-control-report.json`, `isolated-control-test.log`, `isolated-test-full-report.json`, журналы `isolated-snapshot/tree/dev/artifacts/`. Продуктовые тесты не добавлялись. Прогон `test` / `test:full` в этом ревью не повторялся. Read-only сверка хешей, mtime и маршрутов записи выполнена ревьюером.

На TESTS шаг обязан предъявить методику и контроли BASE-01.01 и BASE-01.03. Полный `test:full` не требуется. Критерии BASE-01.02 и BASE-02.x в этот перечень не входят.

## Полная проверка текущей версии

### BASE-01.01 — перечень, хеши значимых входов, среда, пропуск в контрольной копии списка

| Поле | Содержание |
|---|---|
| Утверждение | 77 dirty-focus путей есть в копии; байты копии совпадают с хостом; HEAD копии равен манифесту; `contentSnapshotId` соответствует зафиксированным входам; версии среды совпадают с baseline; пропуск одного пути в контрольной копии списка обнаруживается. |
| Что ловит | Потерянный или изменённый вход снимка, чужой HEAD, пропуск dirty-файла в перечне. |
| Источник | `snapshot-manifest.json`, `copy-manifest.json`, `verify-snapshot-manifest-control.mjs` / `.json`, `dev/versions.env`, `runtime-environment.json`. |
| Команда контроля | `docker run … f-logic-dev:1.56.1 node …/verify-snapshot-manifest-control.mjs` |
| Факт | JSON: `hashAligned: true`, `hashVerifiedCount: 77`, `headMatch: true`, `detectsFullPresent: true`, `omitted: "dev/commands.mjs"`, `detectsOmittedSkip: true`. Независимо: текущий HEAD и `HEAD^{tree}` совпали с манифестом; 77/77 dirty-focus host = copy; 387 tracked focus host = copy; пересчёт `contentSnapshotId` по методу манифеста дал тот же `efb78054…0514`. `dirtyEntryCount` сейчас 221 против 213 на съёмке: набор `dirtyFocusPaths` тот же, лишние записи — документация 0023 вне focus. |
| Отрицательный контроль | Скрипт исключает `dev/commands.mjs` из списка присутствующих и проверяет, что `missingFromCopy` возвращает этот путь. На текущем прогоне `detectsOmittedSkip: true`. Контроль пропуска в **списке** есть. Отдельной порчи байтов в контрольной копии файла нет: hash mismatch ловится тем же циклом `hashAligned`, на снимке mismatch нет. |
| Среда | В манифесте: образ `f-logic-dev:1.56.1`, Node `v22.20.0`, Playwright `1.56.1`, c8 `12.0.0`, Chromium 141, 4 vCPU. `dev/versions.env` host = copy. `runtime-environment.json` снят 2026-12-19T13:55:17.529Z. Образ на хосте существует (`sha256:061e75b5…`). Скрипт контроля хешей версии среды не утверждает. |
| Итог ID на TESTS | Хеши, HEAD, перечень и пропуск в списке подтверждены. Версии среды читаются из сохранённых артефактов, воспроизводимого контроля среды в скрипте нет — см. рекомендации. Для методики TESTS этого ID достаточно, если среда остаётся сверенной с манифестом. |

Ограничение контроля: при отсутствии файла в копии цикл хешей делает `continue`, затем `hashAligned` требует `hashVerified.length === dirty.length`. Пропуск файла всё же валит `hashAligned` и `detectsFullPresent`. Сравнение идёт с **текущим** хостом, не с сохранёнными пофайловыми хешами съёмки; сейчас хост всё ещё даёт исходный `contentSnapshotId`.

### BASE-01.03 — запись unit / browser / c8 только в копии

| Поле | Содержание |
|---|---|
| Утверждение | После unit, browser и c8 логи и покрытие появляются в копии. На хосте не меняются исторические media, покрытие и пользовательские файлы. Рабочее приложение остаётся доступным. Состояние путей записи снимается до и после. |
| Что ловит | Запись прогона в хостовое дерево, перезапись archive/0020 media, порчу покрытия хоста, недоступность рабочего приложения. |
| Источник | `isolated-control-report.json`, `isolated-control-test.log`, `isolated-test-full-report.json`, `isolated-snapshot/tree/dev/artifacts/pilot-baseline-0023-runs/test-full-isolated-final.log`, `run-isolated-control.mjs`, `run-isolated-test-full.mjs`, `verify-isolation-host-control.mjs` / `.json`. |
| Unit | Лог: `pass 844`, `fail 0`, `skipped 0`. Mount в отчёте — `isolated-snapshot/tree`. `workingTreeUntouched`: host lcov mtime до и после `1797688016517.0474`, `unchanged: true`. Unit-команда `node dev/commands.mjs test` c8 не запускает. |
| Full / browser / c8 | Журнал `test-full-isolated-final.log`: `pass 1160`, `fail 0`, `skipped 0`, затем таблица c8 и `coverage: unexecuted.js … html сохранён`. В копии есть `dev/artifacts/coverage/lcov.info` (619814 байт). Поздние серии `test-full-run1/2/3.log` тоже `pass 1160` / `skipped 0`; mtime lcov копии `2026-12-19T17:43:54Z` совпадает с окончанием run3, не с `isolated-test-full-report.runAt` 16:45:57Z. Размер lcov при этом тот же. |
| Host coverage | Сейчас host `dev/artifacts/coverage/lcov.info` mtime `1797688016.5170474` совпадает с unit-отчётом. Host editor-timing новее 2026-12-18T16:05:32Z не становился. |
| Browser media | Независимо: 217 host PNG исторических задач после съёмки копии не меняли mtime. В копии 127 PNG переписаны после 13:55Z, из них 51 отличаются по байтам от хоста. Пример: host `networks-1440-.png` mtime 13:42Z, copy 17:37Z, inode разные. `tree-head.txt` на хосте содержит HEAD, в копии — `unknown`. Это наблюдение ревьюера, в методике шага его нет. |
| Пользовательские файлы | `src/`, `pages/`, `ui/`, `test/`, `dev/` (без artifacts): host = copy, расхождений 0. |
| Mount | `run-isolated-control.mjs` и `run-isolated-test-full.mjs` монтируют `${isoTree}:/workspace`. Host control проверяет наличие подстроки mount и отсутствие `${root}:/workspace`. |
| Host control `pass` | Сейчас `true`: host lcov mtime = unit after, размер lcov копии = 619814, mount-строки совпали. В `pass` не входят skip, fail журнала, исторические media, пользовательские файлы, доступность приложения. Поле `hostLcovMatchesFullReport` вычисляется как `hostLcovMtime === hostLcovMtime && …` и в `pass` не входит. Сэмплы media только записывают текущий mtime, без пары «до/после» и без сравнения с копией. |
| Отрицательный контроль | `redWriteOutsideCopy.notExecutedOnTests: true`. Сценарий «mount хоста вместо копии» описан, не исполнен и не смоделирован на сохранённых путях. |
| Приложение | В журналах и host control нет проверки доступности. `./dev/f-logic serve` на 4173 сейчас не слушает; критерий этим не закрыт и не опровергнут, наблюдение отсутствует. |
| Итог ID на TESTS | Сохранённые логи подтверждают зелёный unit/full и появление c8 в копии. Изоляция browser/media и доступность приложения методикой шага не закрыты. До/после есть только у host lcov unit-прогона. |

Противоречие артефактов: `snapshot-manifest.json` → `isolatedControlRun.artifacts.coverageWrittenInCopy: false` (манифест 16:46Z). Текущий `isolated-control-report.json` (mtime 17:02Z, `runAt` всё ещё 13:56:17Z, unit-лог не обновлялся) пишет `coverageWrittenInCopy: true`. Для unit без c8 верно значение манифеста; текущий отчёт отражает уже появившийся позже lcov копии.

### Согласованность

Продуктовые тесты не добавлялись, новых ожиданий node:test нет. Конфликта утверждений при одинаковых входах, действии и режиме нет.

Совместимые различия условий:

- Unit `test` не пишет c8; `test:full` пишет `dev/artifacts/coverage` внутри mount.
- Preload `test:full` (no-worker, debounce 0, viewport 768×1024) — режим полного прогона, не рабочий UI-профиль BASE-02.
- Host lcov и исторические PNG относятся к рабочему дереву; те же относительные пути в копии — к изолированному mount.

`tests-id-map.md` для BASE-01.03 указывает `verify-isolation-host-control.mjs` и отчёты unit/full. Карта согласована с использованными скриптами. GREEN этапа не выполнен.

### Docker

`docker ps --no-trunc`: живы отладочные `elastic_mahavira` и `elated_antonelli` (`f-logic-dev:1.56.1`). На этом шаге новый тестовый контейнер не запускался. Для будущих прогонов изоляции эти контейнеры — конкурирующая нагрузка.

## Судьба прошлых замечаний

Сводка `grok-0000-tests-05.md` относится к корню 0001 и полному перечню BASE-01…03, не к счётчику шага 0100. Замечания BASE-02.06 и прочих ID корня в этот шаг не входят.

| Замечание 05, относящееся к 0100 | Судьба на текущей версии |
|---|---|
| BASE-01.01: JSON контроля GREEN, `hashAligned`, 77 файлов, HEAD совпадает | Подтверждено повторно. Независимый пересчёт `contentSnapshotId` совпал. Замечание 05 по этому ID на корне не открывало отдельный блокер. |
| BASE-01.03: переиспользование unit 844 и `hostLcovUnchanged`; на TESTS — ограничение | Ограничение сохраняется и для шага 0100 стало блокером методики. Добавлен read-only host control, но он не снимает до/после browser/media, не включает media в `pass` и не проверяет доступность приложения. |
| JSON контролей BASE-01.01 GREEN | Сохраняется. |
| Copy rsync методики корня | К перечню 0100 не относится как критерий; для 0100 существенно, что продуктовые входы копии совпадают с хостом. Новые файлы `verify-isolation-host-control.*` и `0100-tests-evidence.md` в копии отсутствуют — см. рекомендации. |

Закрытых замечаний предыдущего ревью **этого** шага нет: ревью 0100 первое.

## Блокеры

Порядок — по причине: сначала наблюдаемые маршруты записи browser/c8 и до/после, затем отрицательный контроль изоляции, затем доступность приложения и согласованность отчёта unit.

### 1. BASE-01.03 — нет до/после по маршрутам browser и c8, host control не ловит запись media

- **Место:** `0100-snapshot-integrity.md` таблица BASE-01.03 («Снять состояние путей записи до и после unit, browser и c8 в копии»; «На хосте не изменены исторические media, покрытие или пользовательские файлы»). `verify-isolation-host-control.mjs` строки 47–55 и 105–107: два host mtime без пары «до», без путей копии, без включения в `pass`. `isolated-test-full-report.json` хранит только `c8.hostLcovUnchanged` без mtime до/после. `isolated-control-report.json` → `workingTreeUntouched` смотрит только host lcov, который unit не пишет. `0100-tests-evidence.md` прямо фиксирует отсутствие парного снимка archive-media.
- **Основание:** критерий требует сравнить маршруты unit, browser и c8. Сохранённые логи дают pass/skip и факт c8 в копии, но не состояние media до и после browser. Текущий host control останется `pass: true`, даже если хостовый PNG перепишут: сэмплы не входят в `pass`. Независимое чтение сейчас показывает, что host PNG после съёмки не менялись, а 127 PNG копии переписаны — это как раз тот маршрут, который методика обязана фиксировать сама.
- **Первый шаг:** расширить read-only контроль (или отдельный сохранённый снимок путей) так, чтобы до и после unit, browser и c8 были перечислены пути записи: host и copy `dev/artifacts/coverage`, исторические `.cursor/tasks/**/media` (минимум PNG acceptance и 0020), пользовательские файлы focus. `pass` должен краснеть, если host media/coverage/focus изменились или если в копии после соответствующего прогона нет ожидаемой записи. Не запускать новый `test:full`, если достаточно сохранённых журналов плюс текущих mtime/хешей; если пары «до» в артефактах нет, восстановить её из неизменённых host mtime до съёмки копии и явно записать метод.
- **Проверка:** контроль падает на фикстуре, где host PNG или host lcov новее сохранённого «до», и проходит на текущем дереве, где host media/coverage не менялись, а в копии есть lcov и переписанные acceptance PNG. В JSON есть отдельные поля unit / browser / c8.

### 2. BASE-01.03 — отрицательный контроль записи вне копии не исполняется и не моделируется

- **Место:** `verify-isolation-host-control.mjs` строки 63–68 и JSON `redWriteOutsideCopy.notExecutedOnTests: true`. Проверка mount — поиск подстроки в `run-isolated-*.mjs`.
- **Основание:** TESTS требует контроль, который обнаруживает ошибку. Описание «если смонтировать хост, lcov обновится» не является наблюдением. Подстрочный mount не ловит запись browser в host media при ином виде `-v`. Для сохраняемого поведения нужен контроль на контрпримере: хотя бы симуляция на копии списка путей или проверка, что эталонный host-снимок отличается от состояния после гипотетической записи.
- **Первый шаг:** добавить отрицательный контроль без порчи рабочего дерева: например временно сравнить эталон host media/lcov с искусственно сдвинутым mtime/хешем в памяти контроля и потребовать `pass: false`; отдельно показать, что mount host-root не проходит инвариант скриптов. Не монтировать хост в `test:full`.
- **Проверка:** контроль зелёный на текущих артефактах и красный на контрпримере записи вне копии; JSON фиксирует оба исхода.

### 3. BASE-01.03 — доступность рабочего приложения не наблюдается

- **Место:** критерий BASE-01.03 «Рабочее приложение доступно»; `0100-tests-evidence.md` ограничение «хост-дерево не пересобиралось»; в `verify-isolation-host-control.mjs` проверки нет.
- **Основание:** шаг требует подтвердить доступность. Политика mount это не наблюдает. На момент ревью порт 4173 закрыт; без записанной проверки нельзя отличить «приложение доступно» от «сервер не запускали».
- **Первый шаг:** зафиксировать воспроизводимую проверку доступности хостового приложения после изолированных прогонов: хостовые `index.html` / `pages/` на месте и совпадают с копией по продуктовым входам, плюс ответ сервера хоста (`./dev/f-logic serve` или уже принятый в проекте вход) без пересборки продукта. Сохранить команду, код ответа и признак, что проверка шла по хосту, не по копии.
- **Проверка:** в артефакте BASE-01.03 есть явный исход availability; контроль краснеет, если хостовый вход приложения отсутствует или сервер хоста не отвечает.

### 4. BASE-01.03 — переиспользованный unit-отчёт противоречит манифесту по c8

- **Место:** `isolated-control-report.json` (`coverageWrittenInCopy: true`, mtime 17:02:41Z, `runAt` 13:56:17Z) против `snapshot-manifest.json` `isolatedControlRun.artifacts.coverageWrittenInCopy: false`. Unit-лог с тем же `duration_ms 17232.371757` не переснимался.
- **Основание:** unit `test` не вызывает c8. Флаг `true` описывает покрытие, появившееся в копии позже. Повторное использование такого отчёта смешивает маршруты unit и c8.
- **Первый шаг:** вернуть в отчёте unit фактическое наблюдение на момент unit-прогона (`coverageWrittenInCopy: false`, если lcov тогда не было) либо явно пометить поле как live-состояние после full. Не переписывать `runAt` без нового прогона. Согласовать `0100-tests-evidence.md` и `tests-id-map.md`.
- **Проверка:** unit-отчёт, лог и манифест не противоречат друг другу по c8; появление lcov относится к full/c8, не к unit.

## Рекомендации

- В контроль BASE-01.01 добавить сверку версий среды: `dev/versions.env` host/copy, поля `environment` манифеста, `runtime-environment.json`, при необходимости `node`/`playwright`/`c8` внутри `f-logic-dev:1.56.1`. Сейчас совпадение есть, отказ контроля при смене версии не показан.
- Хешировать не только 77 dirty-focus, но и tracked focus (независимо сейчас 387/387 совпали) либо пересчитывать `contentSnapshotId`.
- Отрицательный контроль пропуска списка сейчас всегда истинен, пока `missingFromCopy` реализован как разность множеств. Имеет смысл пропускать путь в фактической сверке присутствия/хеша, не только во вспомогательной функции.
- Перед любым новым docker-прогоном остановить `elastic_mahavira` и `elated_antonelli`.
- Новые скрипты 0100 в изолированную копию не попали; для исполнения контроля из корня копии их нужно синхронизировать отдельно от продуктовых входов.
- `isolatedTreeSha256` в copy-manifest относится к съёмке 13:55Z; после записей прогона дерево копии уже другое. Для 0100 опираться на хеши входов и журналы, не на повторное равенство tree hash.

## Итог

**CHANGES_REQUIRED.** BASE-01.01 на текущем снимке подтверждён: HEAD, 77 хешей, перечень, пропуск в контрольной копии списка, пересчитанный `contentSnapshotId`. BASE-01.03 сохранёнными логами закрывает зелёный unit/full и наличие c8 в копии, host lcov не сдвинут. Методику изоляции утвердить нельзя: нет до/после по browser/media, host control не краснеет на порче исторических media, отрицательный контроль записи вне копии не исполнен, доступность приложения не наблюдалась, unit-отчёт противоречит манифесту по c8. Полный `test:full` для закрытия этих пробелов на TESTS не обязателен.

Следующий шаг Composer: закрыть блокеры 1–4 read-only методикой и контролями, обновить JSON/`0100-tests-evidence.md`/`tests-id-map.md`, не добавлять продуктовые тесты и не запускать полный набор без необходимости.
