# Итоговая проверка эпика 0016 — финальный SHA `b303396`

Предыдущие раунды: [review-recheck-round4.md](./review-recheck-round4.md). Fix-up отчёта 0106: [0106-fix-verification.md](../../0005-task-_-incremental-code-wrap/media/0106-fix-verification.md). Фокус метки A1: [0306-focus-verification.md](./0306-focus-verification.md). Полный прогон и два внебазовых падения: [0308-full-suite-verification.md](./0308-full-suite-verification.md). Продуктовые коммиты после `c1b3fb7`: `f919988` (0107), `104ceac` (0002/0007), `d7ef3be` (0108), `7b76977` (0306), `b303396` (0308).

## Ревизия и окружение

| Параметр | Значение |
|:---|:---|
| **Проверенный SHA приложения** | **`b303396ca7ed8fa2efcc65c9616d592d83e4e59d`** |
| Ветка | `codex/editor-formatting-performance` |
| Стенд | `harnessVersion` **`0016-0001-3`** |
| Образ | `f-logic-dev:1.56.1`, headless Chromium |
| Дата прогонов | 2026-12-09 (UTC) |

Проверки 0307 — на `7b76977`; повторная приёмка 0308 — на `b303396`. Код выхода снимался с команды Docker/`node dev/commands.mjs` без `tee` в конвейере.

## Команды и артефакты (`b303396`, 0308)

| Команда | Результат | Лог / JSON |
|:---|:---|:---|
| `node dev/commands.mjs test` (Docker) | exit **0**, **630** pass | прогон 0308 на `b303396` |
| Профиль эпика (10 browser-файлов, один процесс, `--ipc=host`) | **58–60** / 60 pass | эпизодический fail `event-page` в пакете; см. [0308](./0308-full-suite-verification.md) |
| `./dev/f-logic test:editor-timing -- --phase=code --sizes=200 --widths=1024,390 --reps=3 --ui-max=1200` | exit **0** | `dev/artifacts/editor-timing/run-2026-12-10T08-31-11-454Z.json` |
| `./dev/f-logic test:editor-timing -- --phase=events --sizes=20 --widths=1024,390 --reps=3 --ui-max=120` | exit **0** | `dev/artifacts/editor-timing/run-2026-12-10T08-32-01-681Z.json` |
| `node dev/commands.mjs test:full` | exit **1**, **856** pass / **7** fail | семь базовых round 4; `circuit-page` и `storage-access` — **pass** (см. [0308](./0308-full-suite-verification.md)) |

### Архив 0307 (`7b76977`)

| Команда | Результат | Лог |
|:---|:---|:---|
| `./dev/f-logic test` | exit **0**, **630** pass | [`test-0307-7b76977.log`](../../../../../dev/artifacts/test-0307-7b76977.log) |
| `test:full` | exit **1**, **854** pass / **9** fail | [`test-full-0307-7b76977.log`](../../../../../dev/artifacts/test-full-0307-7b76977.log) |

Профиль эпика (тот же набор, что в [round 3](./review-recheck-round3.md)):

`events-editor-ui`, `code-paint-wrap-incremental`, `editor-analysis`, `display-settings`, `draft-persistence`, `event-page`, `section-navigation`, `config-format`, `single-scheme-format`, `format-preferences`.

На профиле зелёны сценарии нативной истории и отменённого `historyRedo` из [0007-fix-verification](../../0002-task-_-atomic-event-format/media/0007-fix-verification.md), включая `отменённый beforeinput historyRedo не переносит намерение на следующий input`.

## Сопоставимый стенд (ячейки 0106/0107)

Медианы кнопки «формат» с переносом, 1200 строк кода (`phase=code`, `ui-max=1200`):

| Ширина | handler `[0]` | до 2-го кадра `[1]` |
|---:|---:|---:|
| 1024 | 201,3 | 253,3 |
| 390 | 218,3 | 267,8 |

События, 120 строк с переносом (`phase=events`):

| Ширина | handler `[0]` | до 2-го кадра `[1]` | события input `[3]` |
|---:|---:|---:|---:|
| 1024 | 75,6 | 85,0 | 1 |
| 390 | 314,5 | 333,6 | 1 |

Порог 2× от `407ed8b` (~1403 / ~1622 мс handler) сохранён. Индекс `[3]` — число событий `input`, не `data-line-measures`.

## `test:full` на `7b76977` и сверка с round 4

На `85aaa08` в round 4 зафиксировано **7** известных падений (база `407ed8b`); `draft-persistence` — **pass**. См. [таблицу round 4](./review-recheck-round4.md#testfull-сопоставимая-серия-один-образ).

На **`7b76977`**: **863** теста, **854** pass, **9** fail; код выхода `./dev/f-logic test:full` — **1**.

| Сценарий (имя в логе) | Файл (типично) | База round 4 (`85aaa08`) | На `7b76977` |
|:---|:---|:---|:---|
| клавиатура… без учёта регистра | `case-completion` | fail | fail |
| редактор подсвечивает слова… | `config-check` | fail | fail |
| crude-oil… | `configure-page` | fail | fail |
| perform и render… 200 и 1000 | `editor-revision` | fail | fail |
| корень, события и смешанная схема… | `revision-acceptance` | fail | fail |
| экраны держатся в окне… | `screen-layout` | fail | fail |
| первый вход показывает таймер… | `starter-clock` | fail | fail |
| зависание Worker… B | `circuit-page` | *(не в базе)* | **fail** |
| SecurityError геттеров… | `storage-access` | *(не в базе)* | **fail** |
| метки видны только во время прогона… | `combinator-run-index` | pass | **pass** |

Семь строк базового набора совпадают с round 4 по названию и типу (шаблон `Constant({`, таймауты тяжёлых схем, раскладки). **`draft-persistence`** в полном прогоне — **pass**. **`combinator-run-index`** после [0306](../0306-investigate-index-badge-focus.md) — **pass** (восьмое падение на `104ceac` снято).

**Два дополнительных падения** на `7b76977` сняты в [0308](./0308-full-suite-verification.md) на **`b303396`**. Контрольный `test:full` даёт **7** fail = база round 4.

## Исторический прогон `104ceac` (0305)

Сводка 0305 сохранена для сравнения; исправлена только запись статуса `test:full`.

| Команда | Результат | Лог |
|:---|:---|:---|
| `./dev/f-logic test` | exit **0**, **629** pass | [`test-0305-104ceac.log`](../../../../../dev/artifacts/test-0305-104ceac.log) |
| Профиль эпика | exit **0**, **60/60** pass | [`epic-profile-0305-104ceac.log`](../../../../../dev/artifacts/epic-profile-0305-104ceac.log) |
| `./dev/f-logic test:full` | **854** pass / **8** fail — прогон **красный** | [`test-full-0305-104ceac.log`](../../../../../dev/artifacts/test-full-0305-104ceac.log) |

Лог `test-full-0305-104ceac.log` содержит `ℹ fail 8` и список падений; отчёт 0305 ошибочно указал exit **0** (оболочка). Точный числовой код выхода `node dev/commands.mjs test:full` при записи лога **не зафиксирован** (вероятная запись через конвейер с подменой статуса). По [commands.mjs](../../../../dev/commands.mjs) при ненулевом статусе дочернего `node --test` ожидается ненулевой выход всей команды.

На `104ceac` восьмое падение — `combinator-run-index` (метка A1); остальные семь — как в таблице базы выше.

## Вывод

- **Метрика в отчёте 0106** исправлена: `[3]` — события `input`; вывод о переиспользовании измерений — через `lastMeasureCalls` / `data-line-measures` (0105–0107).
- **`test`** и короткий `test:editor-timing` — **зелёные** на **`b303396`**.
- **`combinator-run-index`**, **`circuit-page`**, **`storage-access`** в контрольном `test:full` на **`b303396`** — **pass** (0306, 0308).
- **`test:full`**: exit **1**; **7** fail = известная база round 4; строгий критерий «≤7 известных» на контрольном прогоне — **выполнен**.
- Причина исторического таймаута `draft-persistence` на `5376e03` — **открыта** ([0304](../0304-correct-draft-timeout-conclusion.md)).