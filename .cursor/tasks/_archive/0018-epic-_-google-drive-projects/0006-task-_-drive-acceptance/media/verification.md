# Проверка 0018/0006 — сквозная приёмка облака

Дата: 2026-12-13

## Штатные тесты (Docker)

Из корня репозитория:

```sh
./dev/f-logic test
./dev/f-logic test:full
```

| Команда | Результат (2026-12-13) |
|---|---|
| `./dev/f-logic test` | 721 pass / 8 fail (см. ниже) |
| `./dev/f-logic test:full` | 988 pass / 12 fail; c8 отчёт в `dev/artifacts/coverage/` |

Падения **не относятся к эпику 0018**: `test/unit/editor/acceptance-bundle-verify.test.mjs` ссылается на устаревший лог `test:full` (тест configure-page «одноимённые crude-oil…»). Скрипт `./dev/f-logic` завершился с кодом 0 при наличии этих падений.

### Сводный набор Google Drive (явный прогон)

```sh
docker run --rm --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test \
    test/unit/drive-binding.test.mjs \
    test/unit/google-drive-connection.test.mjs \
    test/unit/drive-project-sync.test.mjs \
    test/unit/drive-project-open.test.mjs \
    test/unit/project/project-identity.test.mjs \
    test/browser/drive-cloud-settings.test.mjs \
    test/browser/drive-project-open.test.mjs \
    test/browser/drive-clear-sync.test.mjs
```

| Область | Тесты | Результат |
|---|---|---|
| unit `drive-binding` | 2 | pass |
| unit `google-drive-connection` | 9 | pass |
| unit `drive-project-sync` | 11 | pass |
| unit `drive-project-open` | 6 | pass |
| unit `project-identity` | 6 | pass |
| browser `drive-cloud-settings` | 6 | pass |
| browser `drive-project-open` | 2 | pass |
| browser `drive-clear-sync` | 2 | pass |
| **Итого эпик (автотесты)** | **44** | **44/44 pass** |

Дополнительно после правки руководства: `test/unit/docs/guide-samples.test.mjs` — pass.

## Покрытие плана задачи (заглушка Drive API / unit)

| Пункт плана 0006 | Автотест |
|---|---|
| Сетевой сбой записи | `drive-project-sync` — «сетевой сбой не обновляет время…» |
| Конфликт версий / копия | `drive-project-sync` — конфликт; browser cloud-settings |
| Два одноимённых проекта / файла | unit + browser open |
| Отмена Picker | `google-drive-connection` |
| Потеря доступа / переподключение | `google-drive-connection`, browser cloud-settings |
| Смена папки, отмена | connection + sync + browser cloud-settings |
| Синхронизация перед очисткой | `drive-clear-sync`, `syncBeforeClear` в unit |
| Проект без синхронизации при подключённой папке | unit sync «отключение синхронизации…» |
| Перезагрузка: папка без токена | browser cloud-settings |
| «Синхронизировать сейчас» без паузы | unit sync |

## Секреты и передача данных

- В репозитории нет записанных OAuth-токенов, refresh-токенов и client secret; в коде токен держится в памяти `createGoogleDriveConnection`, в `localStorage` — только привязка аккаунта/папки (`f-logic.drive-binding.v1`).
- Client ID и API key ожидаются в meta-тегах страницы развёртывания, не в исходниках приложения.
- Запросы к Google не выполняются, пока пользователь не подключил Диск и не включил синхронизацию проекта или не нажал явное облачное действие (подключение, открыть из списка, синхронизировать сейчас).

## Документация

- Пользовательское руководство: раздел «Облако и Google Диск» (`pages/docs/content.js`, якорь `editor-cloud`).
- Спеки: `workbench-project.md` (0007 смена папки), `editor.md`, `project.md`.

## OAuth / реальный Google (не выполнялось в CI)

Требуют тестовый Google Cloud project, meta-теги на origin развёртывания и учётную запись с доступом к папке. Чеклист — в `media/epic-verification.md` (раздел «Ручная приёмка»).