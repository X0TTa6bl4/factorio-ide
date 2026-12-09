# Итоговая проверка эпика 0016 — финальный SHA `104ceac`

Предыдущие раунды: [review-recheck-round4.md](./review-recheck-round4.md). Fix-up отчёта 0106: [0106-fix-verification.md](../../0005-task-_-incremental-code-wrap/media/0106-fix-verification.md). Продуктовые коммиты после `c1b3fb7`: `f919988` (0107), `104ceac` (0002/0007).

## Ревизия и окружение

| Параметр | Значение |
|:---|:---|
| **Проверенный SHA приложения** | **`104ceac6c8578506f9e17bcb64dcdf653a88dc29`** |
| Ветка | `codex/editor-formatting-performance` |
| Стенд | `harnessVersion` **`0016-0001-3`** |
| Образ | `f-logic-dev:1.56.1`, headless Chromium |
| Дата прогонов | 2026-12-09 |

Все команды ниже выполнены на одном рабочем дереве `104ceac`; `appSha` в JSON стенда совпадает с HEAD.

## Команды и артефакты

| Команда | Результат | Лог / JSON |
|:---|:---|:---|
| `./dev/f-logic test` | exit **0**, **629** pass | [`dev/artifacts/test-0305-104ceac.log`](../../../../../dev/artifacts/test-0305-104ceac.log) |
| Профиль эпика (10 browser-файлов, один процесс, `--ipc=host`) | exit **0**, **60/60** pass | [`dev/artifacts/epic-profile-0305-104ceac.log`](../../../../../dev/artifacts/epic-profile-0305-104ceac.log) |
| `./dev/f-logic test:editor-timing -- --phase=code --sizes=200 --widths=1024,390 --reps=3 --ui-max=1200` | exit **0** | `dev/artifacts/editor-timing/run-2026-12-09T17-01-33-294Z.json` |
| `./dev/f-logic test:editor-timing -- --phase=events --sizes=20 --widths=1024,390 --reps=3 --ui-max=120` | exit **0** | `dev/artifacts/editor-timing/run-2026-12-09T17-01-49-610Z.json` |
| `./dev/f-logic test:editor-timing` (полная матрица) | exit **0**; idle median **33,1** мс; `skipped: 2` (UI 4800) | `dev/artifacts/editor-timing/run-2026-12-09T17-04-32-623Z.json`; [`editor-timing-full-0305-104ceac.log`](../../../../../dev/artifacts/editor-timing-full-0305-104ceac.log) |
| `./dev/f-logic test:full` | exit **0** (runner), **854** pass / **8** fail | [`dev/artifacts/test-full-0305-104ceac.log`](../../../../../dev/artifacts/test-full-0305-104ceac.log) |

Профиль эпика (тот же набор, что в [round 3](./review-recheck-round3.md)):

`events-editor-ui`, `code-paint-wrap-incremental`, `editor-analysis`, `display-settings`, `draft-persistence`, `event-page`, `section-navigation`, `config-format`, `single-scheme-format`, `format-preferences`.

На профиле зелёны сценарии нативной истории и отменённого `historyRedo` из [0007-fix-verification](../../0002-task-_-atomic-event-format/media/0007-fix-verification.md), включая `отменённый beforeinput historyRedo не переносит намерение на следующий input`.

## Сопоставимый стенд (ячейки 0106/0107)

Медианы кнопки «формат» с переносом, 1200 строк кода (`phase=code`, `ui-max=1200`):

| Ширина | handler `[0]` | до 2-го кадра `[1]` |
|---:|---:|---:|
| 1024 | 203,6 | 252,3 |
| 390 | 208,9 | 267,0 |

События, 120 строк с переносом (`phase=events`):

| Ширина | handler `[0]` | до 2-го кадра `[1]` | события input `[3]` |
|---:|---:|---:|---:|
| 1024 | 118,4 | 131,8 | 1 |
| 390 | 309,6 | 314,9 | 1 |

Порог 2× от `407ed8b` (~1403 / ~1622 мс handler) сохранён. Индекс `[3]` по-прежнему означает только число событий `input`, не `data-line-measures`.

## `test:full` и сверка с round 4

На `85aaa08` в round 4 зафиксировано **7** известных падений (база `407ed8b`); `draft-persistence` — **pass**. См. [таблицу round 4](./review-recheck-round4.md#testfull-сопоставимая-серия-один-образ).

На **`104ceac`**: **862** теста, **854** pass, **8** fail.

| Сценарий (имя в логе) | Файл (типично) | На `85aaa08` round 4 | На `104ceac` |
|:---|:---|:---|:---|
| клавиатура… без учёта регистра | `case-completion` | fail | fail |
| редактор подсвечивает слова… | `config-check` | fail | fail |
| crude-oil… | `configure-page` | fail | fail |
| perform и render… 200 и 1000 | `editor-revision` | fail | fail |
| корень, события и смешанная схема… | `revision-acceptance` | fail | fail |
| экраны держатся в окне… | `screen-layout` | fail | fail |
| первый вход показывает таймер… | `starter-clock` | fail | fail |
| **метки видны только во время прогона…** | **`combinator-run-index`** | **pass** | **fail** |

Семь строк сверху совпадают с базовым набором round 4 по названию и типу (шаблон `Constant({`, таймауты тяжёлых схем, раскладки). **`draft-persistence`** в полном прогоне на `104ceac` — **pass**.

**Восьмое падение:** `combinator-run-index.test.mjs` — после клика по метке `A1` фокус не на `#document` (`activeElement.id` — `''`). Воспроизводится **изолированно** на `104ceac` (один файл, Docker). На `85aaa08` этот сценарий в том же полном прогоне был **зелёным**. К эпику форматирования не привязано напрямую; до слияния — отдельная проверка (регрессия ветки vs флейк под нагрузкой).

## Вывод

- **Метрика в отчёте 0106** исправлена: `[3]` — события `input`; вывод о переиспользовании измерений — через `lastMeasureCalls` / `data-line-measures` (0105–0107).
- **`test`**, профиль эпика, полный стенд `test:editor-timing` и сопоставимые ячейки — **зелёные** на **`104ceac`**.
- **`test:full`**: семь базовых падений round 4 **на месте**; **одно дополнительное** (`combinator-run-index`) по сравнению с `85aaa08` — **слияние по строгому критерию «не больше семи» остаётся открытым** до разбора восьмого падения.
- Причина исторического таймаута `draft-persistence` на `5376e03` — **открыта** ([0304](../0304-correct-draft-timeout-conclusion.md)).