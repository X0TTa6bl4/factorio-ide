# Проверка fix-up 0016/0002/0005 — Redo после пользовательской замены

## Изменения

- `pages/event/session-ui.js` — служебная публикация формата помечается через `WeakSet` на конкретном `InputEvent`; пользовательский `insertReplacementText` больше не считается публикацией форматтера; отменённый `beforeinput` не инвалидирует ветку redo формата.
- `test/browser/event-page.test.mjs` — регрессия «формат → undo → `insertReplacementText` → undo → redo» с эмуляцией `beforeinput`/`input` (меню правописания в headless не автоматизировано).

## Команды

| Команда | Результат |
|---|---|
| `node --test test/browser/event-page.test.mjs test/browser/events-editor-ui.test.mjs` (Docker, Headless Chromium Linux) | exit 0, 24/24 |
| `./dev/f-logic test:editor-timing -- --phase=events --sizes=120 --widths=1024 --reps=3` | exit 0; `dev/artifacts/editor-timing/run-2026-12-09T14-17-44-849Z.json` (`formatButton.status=skipped_matrix`, UI input median ~113 ms при wrap off) |

## Платформа

Автопроверки — Headless Chromium в Linux Docker. Сценарий замены — эмуляция цепочки `insertReplacementText` / `historyUndo` / `historyRedo` на реальном монтировании сессии; нативное меню правописания не проверялось. Контроль ветки `execCommand("insertText")` — тест «redo после правки из отменённого формата».

## Коммит

База: `ba2cc47`. SHA: `c02642a`.