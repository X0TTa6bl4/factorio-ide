# Проверка 0005 · синхронизация перед очисткой

Дата: 2026-12-13.

## Команды

```bash
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/drive-project-sync.test.mjs

docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/drive-clear-sync.test.mjs

docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/topbar-menu.test.mjs
```

## Результат

- Unit `drive-project-sync`: 10 тестов, 0 падений — в т.ч. `syncBeforeClear` (успех, stale, busy).
- Browser `drive-clear-sync`: 2 теста, 0 падений — запись на Диск без предупреждения о потере, сброс `driveFileId`; отказ сети и «Очистить без сохранения».
- Browser `topbar-menu`: 9 тестов, 0 падений (регрессия локальной очистки и квоты).

## Затронутые модули

- `src/drive-project-sync.js`, `pages/drive-clear-sync-dialog.js`, `pages/configure/page.js`, `pages/topbar-menu.js`
- Спека: `.cursor/docs/specs/workbench-project.md`

## Ручная проверка (браузер)

- Проект с синхронизацией: правки → «Очистить проект» → ожидание → пустой редактор без диалога потери; файл на Диске с последним текстом; повторное открытие из списка возвращает сохранённый снимок.
- Сбой записи / истёкший токен: проект не очищается до выбора; отмена сохраняет текст.