# Проверка fix-up 0016/0002-fix — undo на отдельной странице событий

## Изменения

- `pages/event/session-ui.js` — форматирование через `execCommand("insertText")` с подавлением пакета сырых `input` и одной публикацией `insertReplacementText`; восстановление каретки при `historyUndo`/`historyRedo` на отдельной странице.
- `pages/configure/page.js` — игнор промежуточных `input` во время пакета форматирования.
- `test/browser/event-page.test.mjs` — регрессия нативной истории (формат → правка → undo/redo).

## Команды

| Команда | Результат |
|---|---|
| `node --test test/browser/event-page.test.mjs test/browser/events-editor-ui.test.mjs` (Docker) | exit 0, 21/21 |
| `./dev/f-logic test:editor-timing -- --phase=events --sizes=120 --widths=1024 --reps=3` | exit 0; JSON `dev/artifacts/editor-timing/run-2026-12-09T07-12-02-888Z.json` |

## Замер кнопки (120 строк, 1024 px, wrap off)

Медиана синхронного обработчика кнопки: **116,1 ms** (3 повтора, wrap off). Принятых `input` при форматировании: **1** (медиана 4-го столбца в JSON).