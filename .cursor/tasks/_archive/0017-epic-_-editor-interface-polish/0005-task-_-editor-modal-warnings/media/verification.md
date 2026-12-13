# Проверка [0017/0005]

## Команды

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace --ipc=host f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
    test/browser/app-dialog.test.mjs \
    test/browser/topbar-menu.test.mjs \
    test/browser/draft-persistence.test.mjs \
    test/browser/storage-access.test.mjs \
    test/browser/docs-page.test.mjs
```

Результат: 41 тест, 0 падений (2026-12-13).

## Изменения

- `ui/scripts/app-dialog.js` — `showAppAlert`, `showAppConfirm`, общее сообщение ухода при несохранённом черновике.
- `pages/topbar-menu.js` — импорт, очистка и уведомления через модалки; снятие legacy-ключа sessionStorage после успешной очистки.
- `pages/configure/page.js`, `pages/event/page.js` — подтверждение ухода по ссылкам; `beforeunload` без изменений.
- `pages/event/index.html` — `data-topbar-owner`, чтобы не дублировать mount меню.
- `test/browser/app-dialog.test.mjs`, `test/browser/app-dialog-helpers.mjs` — узкая ширина, Escape, отмена/подтверждение; хелперы для Playwright.
- Обновлены browser-регрессии меню, черновика, storage и документации под модалки приложения.

## Исправления по ходу

- `pages/event/page.js` — `confirmLeaveStand` вызывал `stand.scenarioSnapshot()` у сессии черновика вместо `session.scenarioSnapshot()`.
- `test/browser/topbar-menu.test.mjs` — ожидание очистки legacy sessionStorage на странице networks после подтверждения.

## Fix-up после Grok-ревью (2026-12-13)

- `pages/event/page.js` — `standNeedsConfirm` по той же схеме, что `draftNeedsConfirm` на configure: сравнение с `savedSnapshot` и дефолтом, без флага `standEdited` и проверки textarea против `standScenario().source`. Сохранённый кастомный стенд не блокирует переход и `beforeunload`.
- `ui/scripts/app-dialog.js` — `aria-describedby` на alert/confirm для текста модалки.
- `test/browser/draft-persistence.test.mjs` — уход со страницы событий с записанным кастомным сценарием без модалки.
- `test/browser/app-dialog.test.mjs` — `aria-describedby` у подтверждения.