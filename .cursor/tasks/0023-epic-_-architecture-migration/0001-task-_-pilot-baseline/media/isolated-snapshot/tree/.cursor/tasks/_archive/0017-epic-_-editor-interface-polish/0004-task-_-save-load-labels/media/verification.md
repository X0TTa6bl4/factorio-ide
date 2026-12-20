# Проверка [0017/0004]

Дата: 2026-12-12.

## Изменения

- `pages/topbar-menu.js` — пункты меню «Сохранить» и «Загрузить» (прежние скачивание/загрузка `f-logic-draft.json`).
- `.cursor/docs/specs/editor.md`, `pages/docs/content.js`, `ui/README.md`, `pages/examples/page.js` — согласованные подписи.
- Browser-тесты: обновлены ожидания; в `topbar-menu.test.mjs` проверка ограничена `[data-topbar-menu]` (на `/pages/project/` есть отдельная кнопка «Сохранить» схемы).

## Команды

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace --ipc=host f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
    test/browser/topbar-menu.test.mjs \
    test/browser/docs-page.test.mjs \
    test/browser/draft-persistence.test.mjs
```

Результат: 33 теста, 0 падений (включая «руководство называет пункты меню Сохранить и Загрузить» и «файл копии возвращает тексты и не запускает код»).

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace --ipc=host f-logic-dev:1.56.1 \
  node --test --test-reporter=spec \
    test/browser/storage-access.test.mjs \
    test/browser/mobile-settings-acceptance.test.mjs \
    test/browser/review-acceptance.test.mjs
```

Результат: `storage-access` и `mobile-settings-acceptance` — 9 тестов, 0 падений; `review-acceptance` — 2 теста, 0 падений.