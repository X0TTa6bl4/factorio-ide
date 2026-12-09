# Проверка fix-up 0016/0002-fix — redo после формата

## Изменения

- `pages/event/session-ui.js` — `neatText` в `formatHistory`; общий `replaceAllDocumentText()`; флаг `formatRedoFromRaw` в `beforeinput`; после `historyRedo` с исходного сырого текста — microtask: если нативный redo не дал полный `neatText`, атомарная подстановка и каретка (без `preventDefault`, чтобы не ломать redo следующих правок).
- `test/browser/event-page.test.mjs` — регрессия «формат → undo → redo» без `// tail` (клавиатура + `execCommand` undo/redo).

## Причина

Нативный redo после пакетного `insertText` с подавленными промежуточными `input` на части платформ может восстановить текст не полностью. Синхронное `setSelectionRange` в обработчике `historyRedo` усугубляет гонку. Восстановление текста и каретки переносится в microtask только для шага «redo с сырого текста форматирования».

## Команды

| Команда | Результат |
|---|---|
| `node --test test/browser/event-page.test.mjs test/browser/events-editor-ui.test.mjs` (Docker, Headless Chromium Linux) | exit 0, 22/22 |
| `./dev/f-logic test:editor-timing -- --phase=events --sizes=120 --widths=1024 --reps=3` | exit 0; JSON `dev/artifacts/editor-timing/run-2026-12-09T10-40-03-017Z.json` (кнопка 120 строк в матрице `skipped_matrix`; медиана синхронного обработчика ввода wrap off ~99 ms) |

## Клавиатура macOS

Ручной сценарий ⌘Z / ⇧⌘Z на `/pages/event/` в Desktop Chromium **не выполнялся** в этой сессии (среда прогона — Linux Docker). Автотест дополнительно гоняет `document.execCommand("undo"|"redo")` как эквивалент нативной истории textarea.

## Коммит

SHA: _ожидает отдельный коммит по поручению_ (база ветки `codex/editor-formatting-performance`).