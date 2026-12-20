# Проверка 0016/0005/0104 — безопасная сборка слоя переноса

## База

| Параметр | Значение |
|:---|:---|
| Ветка | `codex/editor-formatting-performance` |
| SHA до правки | `0c544b6` |
| SHA после правки | `73944ba` |
| Стенд | `harnessVersion` `0016-0001-3` |
| Образ | `f-logic-dev:1.56.1`, headless Chromium |

## Изменения

- `pages/code-paint.js` — `renderWrapped()` собирает слой через один `DocumentFragment` и `layer.replaceChildren(fragment)`; содержимое ряда — через фрагмент в `fillWrappedRow`. При сдвиге строк кэш `measureSource()` заполняется по индексам без `push(...rebuilt)`.
- `test/unit/editor/code-paint-wrap-layer.test.mjs` — регрессия на 100 000 строк с лимитом аргументов `replaceChildren`, порядок узлов, переиспользование DOM, сдвиг кэша.
- `export const codePaintWrapLayer` — точка входа для unit-регрессии.

## Команды

| Команда | Результат |
|:---|:---|
| `node --test test/unit/editor/code-paint-wrap-layer.test.mjs` (Docker) | exit 0, 4 теста |
| `node --test test/browser/code-paint-wrap-incremental.test.mjs` (Docker, `--ipc=host`) | exit 0, 6 тестов |
| `./dev/f-logic test:editor-timing -- --phase=code --sizes=200 --widths=1024,390 --reps=3 --ui-max=1200` | `run-2026-12-09T14-21-09-854Z.json` |
| `./dev/f-logic test:editor-timing -- --phase=code --sizes=800 --widths=1024 --reps=1 --ui-max=4800` | `run-2026-12-09T14-22-31-276Z.json` |

На `0c544b6` unit-регрессия падает с `RangeError` на 100 000 строках (spread в `renderWrapped` / `measureSource`).

## UI 1200 строк (200 комбинаторов), медиана синхронного обработчика (мс)

Метрики `input` / `paste` / `format`, поле `[0]` — handler, `[4]` — кадр отрисовки (индексы стенда).

| Ширина | Перенос | input handler | paste handler | format handler |
|---:|:---:|---:|---:|---:|
| 1024 | да | 249,8 | 272,3 | 194,0 |
| 390 | да | 293,7 | 267,7 | 203,6 |

Все три попытки матрицы завершены (`matrix.completed=3`).

## UI 4800 строк (800 комбинаторов), одна серия, wrap 1024

| Метрика | Значение |
|:---|---:|
| formatButton, attempted / completed | 2 / 2 |
| format, медиана handler | 1391,8 мс |
| format, max handler | до 22498,7 мс (разброс кадра) |
| input, медиана handler | 1643,1 мс |
| paste, max handler | до 34539,4 мс |
| Чистый форматтер (`pure.format.m`) | 23,9 мс |

Документ на 4800 строках собирается без `RangeError`; остаток — стоимость полной заливки и измерений.

## Вывод

Лимит аргументов `replaceChildren` на больших документах снят. Поведение переноса, инкрементальные измерения и переиспользование рядов сохранены по браузерным регрессиям.