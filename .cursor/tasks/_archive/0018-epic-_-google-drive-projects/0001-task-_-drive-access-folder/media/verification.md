# Проверка 0018/0001 — авторизация Google и выбор папки

Дата: 2026-12-13

## Автоматические проверки

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/drive-binding.test.mjs test/unit/google-drive-connection.test.mjs

docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/browser/drive-cloud-settings.test.mjs
```

| Команда | Результат |
|---|---|
| unit `drive-binding` + `google-drive-connection` | 7/7 pass |
| browser `drive-cloud-settings` | 3/3 pass |

## Ручная интеграция (ещё не выполнялась)

Требуется Google Cloud project с OAuth Web Client ID, включёнными Drive API и Picker API, разрешёнными origins развёртывания и meta-тегами на HTML:

- `google-drive-client-id`
- `google-drive-api-key`
- `google-drive-app-id` (опционально)

Scopes: `drive.file` + `drive.readonly` (согласовано в эпике).

| Сценарий | Статус |
|---|---|
| Реальный вход Google и выбор папки | ожидает тестовый аккаунт |
| Видимость вручную добавленного файла в папке | ожидает 0004/0006 |
| Запись `drive.file` vs чтение `drive.readonly` | ожидает 0003/0006 |

## Заметки по реализации

- Привязка: `f-logic.drive-binding.v1:<deploymentId>` в `localStorage`.
- Токен только в памяти (`document.flGoogleDriveConnection`); после перезагрузки — «Переподключить».
- Браузерные тесты используют `window.__FL_GOOGLE_DRIVE_STUB__` вместо GIS/Picker.