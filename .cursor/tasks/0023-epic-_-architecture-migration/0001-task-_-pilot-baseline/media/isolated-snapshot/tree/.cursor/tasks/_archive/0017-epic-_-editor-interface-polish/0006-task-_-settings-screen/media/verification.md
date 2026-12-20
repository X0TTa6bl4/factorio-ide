# Проверка: отдельный экран настроек (0006)

Дата: 2026-12-13  
Окружение: Docker `f-logic-dev:1.56.1`, headless Chromium (Playwright 1.56.1)

## Прогон

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$(pwd):/workspace" -w /workspace --ipc=host f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
  test/unit/settings-screen.test.mjs \
  test/browser/display-settings.test.mjs \
  test/browser/format-preferences.test.mjs \
  test/browser/topbar-menu.test.mjs \
  test/browser/mobile-settings-acceptance.test.mjs \
  test/browser/docs-page.test.mjs
```

Результат fix-up final (2026-12-13): выборочный прогон с `docs-page.test.mjs` — тест «прямой #settings не ломает статью руководства» **pass**; ранее fix-up minor: `display-settings.test.mjs` **9/9 pass** (≈18 s), включая сценарий «после «Вперёд» кнопка «Назад» снова уходит history.back».

## Покрытие сценариев

| Область | Что проверено |
|---|---|
| Навигация | Меню → полноэкранный экран, «Назад», Escape (после закрытия списка типа), прямые `#settings` / `#settings/cloud`, префикс `/factorio-ide/`, браузерная «Назад» из `docs#editor`, «Вперёд» и снова кнопка «Назад» → `#editor` |
| Редактор | Размер кода, визуальный перенос, профили форматирования, единый сброс, сохранение `localStorage` |
| Облако | Вкладка-заглушка без действий Google |
| Черновик | Текст схемы, layout в `sessionStorage`, история правок при уходе в настройки и возврате |
| Руководство | `pages/docs/`, применение размера к примерам |
| Мобильная ширина | 390 px и сквозной сценарий в `mobile-settings-acceptance` |

## Заметки

- Fix-up (Grok blocker): при открытии с `pushState` `paintSection` не вызывает `replaceState` до push — исходный hash (например `#editor`) остаётся в предыдущей записи истории.
- Fix-up minor (Grok): после браузерной «Назад» и «Вперёд» на `#settings` флаг `pushed` восстанавливается из `history.state.flSettings`; кнопка «Назад» снова вызывает `history.back()`, а не `replaceState` без hash.
- Закрытие после push — `history.back()`; popstate закрывает экран. Прямой заход на `#settings` без push по-прежнему снимает hash через `replaceState`.
- Fix-up (Grok final): на `pages/docs/` hash `#settings` / `#settings/cloud` не считается статьёй (`parseSettingsHash` в `ui/scripts/docs.js`); после `replaceState` при закрытии без push вызывается `hashchange`, чтобы маршрут руководства не оставался на «Раздел не найден». Проверка: `docs-page.test.mjs` — «прямой #settings не ломает статью руководства».
- Фокус после закрытия возвращается на summary меню, если кнопка «Настройки» внутри закрытого `details`.