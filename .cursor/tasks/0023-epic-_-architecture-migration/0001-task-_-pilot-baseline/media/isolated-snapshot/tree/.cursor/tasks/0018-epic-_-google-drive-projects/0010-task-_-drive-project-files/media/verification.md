# Проверка 0010 · Проекты в меню редактора

Дата: 2026-12-16.

**Ревью Grok:** `CHANGES_REQUIRED` — см. [grok-task-review.md](grok-task-review.md). Статус задачи до исправлений и повторного `PASS` — `in-progress`.

## Команды

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$(pwd):/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test \
    test/unit/drive-project-sync.test.mjs \
    test/unit/drive-project-open.test.mjs \
    test/browser/drive-cloud-settings.test.mjs \
    test/browser/drive-project-open.test.mjs
```

Дополнительно (регрессия меню): `node --test test/browser/topbar-menu.test.mjs` (фрагменты про «Проекты»).

## Результаты (факт)

| Набор | Результат |
|---|---|
| unit `drive-project-sync` | 11/11 pass |
| unit `drive-project-open` | 6/6 pass |
| browser `drive-cloud-settings` | 8/8 pass (без галочки синхронизации и списка «Открыть») |
| browser `drive-project-open` | 2/2 pass (список дублей, открытие, невалидный файл) |

## Ручная приёмка

- Живой Google / GitHub Pages: не прогонялось агентом; сценарии переподключения и создания файла в папке FLogic — по чеклисту пользователя после деплоя.
- Полный `test:full` и регрессия `draft-persistence` / `mobile-settings-acceptance` после смены пунктов меню — по необходимости перед релизом.

## Ограничения

- Очистка проекта с облачной синхронизацией по-прежнему использует `syncBeforeClear` (общая защита правок не убрана).
- Документация в `pages/docs/content.js` частично описывает старую галочку; обновление руководства — отдельным шагом при публикации.