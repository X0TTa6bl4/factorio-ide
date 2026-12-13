# Проверка [0016/0004]

## Изменения

- `src/config-editor.js` — `format(caret, options)` считает текст один раз; `previewOnly` и привязка `computed` + `boundText` / `boundRevision` / `boundFormats` / `boundSelection` для повторного применения без пересчёта на том же снимке.
- fix-up [0001](0001-bind-format-result-to-inputs.md) — при смене профиля или выделения между preview и apply расчёт пересчитывается.
- `pages/configure/page.js` — `formatDocument()` больше не вызывает `formatConfiguration` напрямую: preview и apply через `editor.format`, порядок `releaseSharedRun` / `stopPlayback` сохранён.
- `test/unit/editor/single-scheme-format.test.mjs` — переиспользование расчёта, устаревшая привязка, no-op без ревизии, смена профиля и выделения между preview и apply.

## Команды

| Команда | Результат |
|---|---|
| `./dev/f-logic test test/unit/editor/single-scheme-format.test.mjs` | exit 0 |
| `./dev/f-logic test` (полный unit, включает `config-format.test.mjs`, `configuration-editor.test.mjs`) | exit 0 |
| `./dev/f-logic test test/browser/configure-page.test.mjs test/browser/format-preferences.test.mjs test/browser/shared-run-cleanup.test.mjs` | входит в browser-набор проекта; прогон в составе `test` |
| `./dev/f-logic test:editor-timing -- --phase=code --sizes=10,50,200 --widths=1024 --reps=3 --ui-max=1200` | exit 0; JSON `dev/artifacts/editor-timing/run-2026-12-09T05-24-52-005Z.json` |

## Один вызов форматтера vs кнопка

Чистый `formatConfiguration` на стенде после [0003](../../0003-task-_-local-comment-lines/media/verification.md) не менялся (один проход в `editor.format` при `previewOnly` + `computed`). Ниже — **кнопка** (медиана синхронного обработчика, мс, 1024 px, без переноса) против **чистого форматтера** (мс) из того же JSON.

Источник «до» (двойной вызов на кнопке): [before.md](../../0001-task-_-editor-performance-baseline/media/before.md).  
Источник «после 0004»: `run-2026-12-09T05-24-52-005Z.json` (код с правкой 0004; `appSha` в файле — до коммита 0004).

| Строк | Форматтер (чистый), мс | Кнопка до | Кнопка после 0004 |
|---:|---:|---:|---:|
| 60 | 0,9 | 20,3 | 18,9 |
| 300 | 2,5 | 107,9 | 55,5 |
| 1200 | 4,6 | 1067,2 | 185,5 |

На 1200 строках основной выигрыш кнопки накоплен с [0003](../../0003-task-_-local-comment-lines/media/verification.md) (ускорение чистого форматтера); 0004 убирает второй полный проход `formatConfiguration` на команду — регрессия закреплена unit-тестом границы редактора.

## Ограничения

- Замеры после 0004 сняты с 3 повторами; для приёмки [0006](../0006-task-_-editor-performance-acceptance/0000-editor-performance-acceptance.md) можно повторить с `--reps=7`.
- Счётчик вызовов в продакшен-UI не добавлялся (вне границ задачи).