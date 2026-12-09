# Проверка 0016/0002/0004 — скорость кнопки форматирования событий

## База

| Параметр | Значение |
|:---|:---|
| Ветка | `codex/editor-formatting-performance` |
| SHA после `0003` | `b222355803f75c411aaefa3a1e359351ce57276a` |
| Стенд | `harnessVersion` `0016-0001-3` |
| Образ | `f-logic-dev:1.56.1`, headless Chromium |

## Шаг 1 — повторный замер после исправления истории (`0003`)

Исправление ветки redo (`4cba6d1`) **не** снимает регрессию кнопки на встроенном редакторе схемы.

Команды:

```sh
./dev/f-logic test:editor-timing -- --phase=events --sizes=2,5,10,20 --widths=1024,390 --reps=7
./dev/f-logic test:editor-timing -- --phase=events --sizes=20 --widths=1024 --reps=7
```

Сырой JSON (локально): `dev/artifacts/editor-timing/run-2026-12-09T12-24-14-182Z.json` (матрица), `run-2026-12-09T12-24-34-609Z.json` (вторая серия nowrap 120).

Медиана синхронного обработчика кнопки (мс), столбец «Кнопка» = первый элемент `format.median`; `formatButton.completed` — фактические нажатия (для 120 строк политика стенда изолирует **3** нажатия в отдельном контексте).

| Строк | 1024 nowrap | 1024 wrap | 390 wrap |
|---:|---:|---:|---:|
| 12 | 17,3 (7/7) | 21,9 (7/7) | 25,7 (7/7) |
| 60 | 18,7 (7/7) | 114,7 (7/7) | 136,9 (7/7) |
| 120 | **173,4** (3/3) + **158,9** (3/3)† | 247,5 (3/3) | 313,8 (3/3) |

†Две независимые серии только nowrap 120.

### Сопоставление с быстрым SHA эпика

Исторические числа [review-recheck-round2.md](../../0006-task-_-editor-performance-acceptance/media/review-recheck-round2.md), тот же стенд `0016-0001-3`, nowrap 120:

| `appSha` | Медиана nowrap 120, мс |
|:---|---:|
| `bdc1405` | **27,4** |
| `95e2a8c` | **181,4** |
| `b222355` (после `0003`) | **173,4** / **158,9** |

**Локализация:** в `bdc1405` `formatSource()` на странице схемы (embedded) использует `setRangeText`. С коммита `5073f42` (`[0016/0002-fix] undo форматирования…`) замена всего документа идёт через `document.execCommand("insertText", …)` в `replaceAllDocumentText`, в том числе для embedded-режима, где нативная история не требуется. Чистый `formatEventSource` на 120 строках ~1 мс (`pure.format.m` в JSON).

---

## Шаг 2 — исправление

В `replaceAllDocumentText` для `embedded: true` (вкладка «События» на `pages/configure/`) снова используется один `setRangeText` по всему полю; `execCommand("insertText")` остаётся только на отдельной странице `/pages/event/` для нативного undo/redo.

| Команда | Результат |
|:---|:---|
| `./dev/f-logic test -- test/browser/events-editor-ui.test.mjs test/browser/event-page.test.mjs test/browser/draft-persistence.test.mjs` | 23/23 pass |
| `./dev/f-logic test:editor-timing -- --phase=events --sizes=2,5,10,20 --widths=1024,390 --reps=7` | exit 0; `dev/artifacts/editor-timing/run-2026-12-09T12-26-27-813Z.json` |

### Кнопка после правки (`appSha` на момент прогона — незакоммиченный HEAD)

| Строк | 1024 nowrap | 1024 wrap | 390 wrap |
|---:|---:|---:|---:|
| 12 | 15,0 (7/7) | 24,4 (7/7) | 22,7 (7/7) |
| 60 | 18,1 (7/7) | 76,9 (7/7) | 104,5 (7/7) |
| 120 | **26,5** (3/3) | 274,8 (3/3) | 259,1 (3/3) |

Критерий nowrap 120 ≤ 50 мс (медиана) **выполнен** (~26,5 мс, сопоставимо с `bdc1405`). Задержки с переносом на 120 строках по-прежнему dominated раскладкой переноса (вне объёма чистого форматтера); относительно шага 1 nowrap ускорен примерно в 6–7 раз.

## Коммиты

| Шаг | SHA |
|:---|:---|
| Замер после `0003` | `2f2f34f` |
| Ускорение embedded-замены | *(текущий коммит)* |