# Проверка fix-up 0016/0002/0006 — Redo при отменённом beforeinput

## Изменения

- `pages/event/session-ui.js` — сброс ветки `formatHistory` только на пришедшем `input`; на `beforeinput` остаётся подготовка `formatRedoFromRawPending` (сброс в начале каждого `beforeinput`, чтение только на `input`).
- `test/browser/event-page.test.mjs` — регрессия «формат → undo → поздняя отмена `insertText` на всплытии → redo с неполным текстом → repair до полного neat».

## Команды

| Команда | Результат |
|---|---|
| `node --test test/browser/event-page.test.mjs test/browser/events-editor-ui.test.mjs` (Docker, Headless Chromium Linux, `--ipc=host`) | exit 0, **25/25** |

## Платформа

| Сценарий | Окружение | Результат |
|---|---|---|
| Поздняя отмена `beforeinput` на всплытии + эмуляция неполного `historyRedo` | Headless Chromium Linux Docker | **pass** — тест `redo после отменённого на всплытии beforeinput восстанавливает полный формат` |
| Нативный Undo/Redo истории браузера после формата | Headless Chromium Linux Docker | **pass** — тесты `redo после формата без промежуточного ввода возвращает весь сценарий`, `нативная история сохраняет форматирование сценария` |
| ⌘Z / ⇧⌘Z на macOS | — | **не проверялось** |

Потери текста при имитации и нативном сценарии в Docker не воспроизведено.

## Коммит

База: `ae0682d`. SHA: `45785de`.