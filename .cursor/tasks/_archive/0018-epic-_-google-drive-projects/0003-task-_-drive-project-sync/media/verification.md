# Проверка 0003 · запись проекта на Google Диск

Дата: 2026-12-13.

## Команды

```bash
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/drive-project-sync.test.mjs

docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/project/project-identity.test.mjs

docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/drive-cloud-settings.test.mjs
```

## Результат

- Unit `drive-project-sync`: 6 тестов, 0 падений — создание файла и `driveFileId`, коллизия имён, устаревший ответ, сетевая ошибка без обновления времени, ручная синхронизация, конфликт через копию.
- Unit `project-identity`: 7 тестов, 0 падений (регрессия 0002).
- Browser `drive-cloud-settings`: 4 теста, 0 падений — UI «Текущий проект», подключение папки.

## Затронутые модули

- `src/drive-files-api.js`, `src/drive-project-sync.js`
- `pages/drive-project-sync-browser.js`, `pages/drive-conflict-dialog.js`, `pages/cloud-settings.js`, `pages/configure/page.js`
- Спеки: `.cursor/docs/specs/workbench-project.md`, `.cursor/docs/specs/editor.md`