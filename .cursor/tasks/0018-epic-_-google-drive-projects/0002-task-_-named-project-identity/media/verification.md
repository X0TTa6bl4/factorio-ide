# Проверка 0002 · имя проекта и идентификаторы

Дата: 2026-12-13.

## Команды

```bash
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/project/project-identity.test.mjs

docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/drive-cloud-settings.test.mjs
```

## Результат

- Unit: 7 тестов, 0 падений — сериализация `f-logic-workbench-project`, чтение `f-logic-draft`, fork, имена файлов, миграция и защита повреждённой записи.
- Browser: 4 теста, 0 падений — поле имени проекта и переключатель синхронизации в «Настройки → Облако», сохранение в `f-logic.project-identity.v1` после перезагрузки.

## Затронутые модули

- `src/project-identity.js` — идентичность, сессия, кодек снимка.
- `pages/project-identity-browser.js`, `pages/cloud-settings.js`, `pages/configure/page.js`.
- Спецификация: `.cursor/docs/specs/workbench-project.md`.