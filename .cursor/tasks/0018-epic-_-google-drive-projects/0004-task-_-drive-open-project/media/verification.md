# Проверка 0004 · открытие проекта из Google Диска

Дата: 2026-12-13.

## Команды

```bash
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/drive-project-open.test.mjs

docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/drive-project-sync.test.mjs

docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/drive-project-open.test.mjs

docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/drive-cloud-settings.test.mjs
```

## Результат

- Unit `drive-project-open`: 5 тестов, 0 падений — фильтр кандидатов, метки одноимённых файлов, пагинация списка, загрузка и invalid.
- Unit `drive-project-sync`: 7 тестов, 0 падений (регрессия 0003, ожидание `disabled` при выключенной синхронизации).
- Browser `drive-project-open`: 2 теста, 0 падений — список с дублями имён, открытие выбранного файла, невалидный файл не трогает черновик.
- Browser `drive-cloud-settings`: 4 теста, 0 падений.

## Затронутые модули

- `src/drive-files-api.js`, `src/drive-project-open.js`, `src/drive-project-sync.js`
- `pages/cloud-settings.js`, `pages/drive-project-open-browser.js`, `pages/drive-readonly-open-dialog.js`, `pages/configure/page.js`
- Спека: `.cursor/docs/specs/workbench-project.md`

## Ручная проверка (браузер)

- Отмена подтверждения замены при несохранённых правках.
- Повторный вход (переподключение) перед обновлением списка.
- Файл только для чтения: «Открыть без синхронизации» и «Сохранить копию на Диск».