# Проверка fix-up 0016/0002/0007 — сброс намерения Redo

## Изменения

- `pages/event/session-ui.js` — ожидание redo с сырого текста привязано к паре `beforeinput` + снимок `formatHistory`; сброс на каждом `input` и при новом формате.
- `test/browser/event-page.test.mjs` — регрессия «отменённый `historyRedo` → undo/redo без `beforeinput`»; контроль пары `beforeinput`/`input` для восстановления neat.

## Команды

| Команда | Результат |
|---|---|
| `node --test test/browser/event-page.test.mjs test/browser/events-editor-ui.test.mjs` (Docker, Headless Chromium Linux, `--ipc=host`) | exit 0, **27/27** |

База реализации: `f919988`.

## Платформа

| Сценарий | Окружение | Результат |
|---|---|---|
| Отменённый `beforeinput: historyRedo`, затем `input` undo/redo без `beforeinput` | Headless Chromium Linux Docker, имитация | **pass** — тест `отменённый beforeinput historyRedo не переносит намерение на следующий input` |
| Пара `beforeinput` + `input` для `historyRedo` с сырого | Headless Chromium Linux Docker, имитация | **pass** — тест `пара beforeinput и input historyRedo восстанавливает формат с сырого` |
| Нативный Undo/Redo после формата | Headless Chromium Linux Docker | **pass** — тесты `redo после формата без промежуточного ввода…`, `нативная история сохраняет форматирование сценария` |
| ⌘Z / ⇧⌘Z на macOS | — | **не проверялось** |

Потери текста при имитации и нативном сценарии в Docker не воспроизведено. Точная последовательность «отменённый `historyRedo` → промежуточные `input` без `beforeinput`» в нативной клавиатуре не подтверждена.

## Коммит

База: `f919988`. SHA: `bf6cdd0`.