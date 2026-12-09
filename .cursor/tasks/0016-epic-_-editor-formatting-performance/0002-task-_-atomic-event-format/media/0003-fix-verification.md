# Проверка fix-up 0016/0002/0003 — ветка redo после правки

## Изменения

- `pages/event/session-ui.js` — флаг `formatUndoBranchActive` после undo к сырому снимку; инвалидация `formatHistory` и отложенного repair при новой правке на этой ветке (в т.ч. когда `beforeinput` нет, только `input`); проверка ссылочной идентичности снимка в microtask.
- `test/browser/event-page.test.mjs` — регрессия «формат → undo → правка `// tail` → undo → redo» для Arrival.

## Команды

| Команда | Результат |
|---|---|
| `node --test test/browser/event-page.test.mjs test/browser/events-editor-ui.test.mjs` (Docker, Headless Chromium Linux) | exit 0, 23/23 |
| `./dev/f-logic test:editor-timing -- --phase=events --sizes=120 --widths=1024 --reps=3` | exit 0; `dev/artifacts/editor-timing/run-2026-12-09T12-20-02-053Z.json` (кнопка 120 строк: `formatButton.status=skipped_matrix`, медиана синхр. ввода wrap off ~166 ms) |

## Платформа

Автопроверки — Headless Chromium в Linux Docker. Ручной macOS Chromium для этой ветки не запускался; сценарий покрыт клавиатурой (`Control+z` / `Control+Shift+z`) и `execCommand("insertText")`.

## Коммит

SHA: _после коммита по поручению_.