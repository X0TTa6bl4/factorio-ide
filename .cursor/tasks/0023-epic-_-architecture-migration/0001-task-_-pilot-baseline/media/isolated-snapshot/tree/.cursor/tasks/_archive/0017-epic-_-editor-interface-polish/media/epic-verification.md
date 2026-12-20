# Сквозная приёмка эпика 0017

Дата: 2026-12-13.

## Команды

Обязательный прогон:

```sh
./dev/f-logic test
./dev/f-logic test:full
```

Результат (2026-12-13): unit **678/678** pass; полный прогон **937/937** pass (unit + headless Chromium, c8 в `dev/artifacts/coverage/`).

Выборочный пакет по задачам 0001–0006:

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace --ipc=host f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
    test/browser/section-event-editor.test.mjs \
    test/browser/event-workbench.test.mjs \
    test/browser/docs-page.test.mjs \
    test/browser/section-navigation.test.mjs \
    test/browser/topbar-menu.test.mjs \
    test/browser/app-dialog.test.mjs \
    test/browser/draft-persistence.test.mjs \
    test/browser/display-settings.test.mjs \
    test/browser/mobile-settings-acceptance.test.mjs \
    test/browser/format-preferences.test.mjs \
    test/unit/settings-screen.test.mjs
```

Результат (до fix-up Grok): **63/63** pass.

Fix-up после сквозного Grok-ревью (2026-12-13):

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace --ipc=host f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
    test/browser/docs-page.test.mjs \
    test/browser/display-settings.test.mjs \
    test/unit/settings-screen.test.mjs
```

Результат fix-up: **27/27** pass (в т.ч. `закрытие настроек сохраняет прокрутку статьи`).

Правки: `ui/scripts/docs.js` — без принудительного `scrollIntoView` при том же якоре на `hashchange`/`popstate`; `pages/settings-screen.js` — сохранение `scrollY` до `hold()` и восстановление при закрытии на `pages/docs/`. Спека удаления раздела в дереве — без ввода имени (задача 0003).

## Документация

- [`.cursor/docs/specs/editor.md`](../../../docs/specs/editor.md) — подписи «Сохранить»/«Загрузить», модалки, экран настроек, подтверждение удаления в дереве без набора имени, фокус «Отмена» (сверено по задачам 0003–0006 и fix-up Grok).

## Сопутствующие правки приёмки

При `test:full` обновлены browser-тесты и `draftDirtyForMenu` в `pages/configure/page.js` (сравнение с `initialSnapshot()` для «Очистить проект»), хелперы `PAGE_HEADING` / `APP_TABLIST`, `confirmAppDialogIfOpen`, `aria-hidden` на закрытом экране настроек.

## Задачи

| Задача | verification.md |
|--------|-----------------|
| 0001 | [media/verification.md](../0001-task-_-event-editor-fill/media/verification.md) |
| 0002 | [media/verification.md](../0002-task-_-sticky-docs-sections/media/verification.md) |
| 0003 | [media/verification.md](../0003-task-_-tree-delete-confirmation/media/verification.md) |
| 0004 | [media/verification.md](../0004-task-_-save-load-labels/media/verification.md) |
| 0005 | [media/verification.md](../0005-task-_-editor-modal-warnings/media/verification.md) |
| 0006 | [media/verification.md](../0006-task-_-settings-screen/media/verification.md) |

Ручные сценарии на 390 и 831 px (замечания от 09.12, настройки, диалоги) покрыты перечисленными browser-тестами и задачами 0002/0005/0006; отдельный ручной чеклист в этот прогон не входил.