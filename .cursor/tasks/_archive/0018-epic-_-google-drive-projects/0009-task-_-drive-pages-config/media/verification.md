# Проверка 0018/0009 — конфигурация облака на GitHub Pages

Дата: 2026-12-13

## Публикация

| Шаг | Результат |
|---|---|
| Коммит с `GITHUB_PAGES_CONFIG` | `aa0c47b` — `feat(cloud): подготовить конфигурацию Google Drive для GitHub Pages` |
| Push в `origin/main` | успешно (`40b71e5..aa0c47b`) |
| Развёртывание GitHub Pages | после push модуль обновился на origin в течение ~45 с (опрос URL) |

Источник Pages в UI GitHub в этой сессии не открывался (`gh` недоступен, REST API — rate limit). Факт успешной публикации из ветки `main` подтверждён обновлением статического файла на `https://x0tta6bl4.github.io`.

## Модуль конфигурации

URL: [pages/google-drive-config.js](https://x0tta6bl4.github.io/factorio-ide/pages/google-drive-config.js)

| Проверка | Результат |
|---|---|
| HTTP | 200 |
| `GITHUB_PAGES_CONFIG` в теле | да |
| `clientId` / `apiKey` / `appId` (без secret) | совпадают с [pages/google-drive-config.js](../../../../pages/google-drive-config.js) |
| `Last-Modified` (UTC) | Sun, 13 Dec 2026 15:15:17 GMT |

## Интерфейс на опубликованном origin

Проверка в headless-браузере агента на `https://x0tta6bl4.github.io` (проект Google Cloud `f-logic-517614`, OAuth Testing):

| URL | Редактор | «Настройки → Облако» | «Синхронизировать с облаком» |
|---|---|---|---|
| [корень /factorio-ide/#settings/cloud](https://x0tta6bl4.github.io/factorio-ide/#settings/cloud) | открывается, локальная работа до Google | вкладка «Облако» | кнопка видна и не disabled |
| [pages/configure/#settings/cloud](https://x0tta6bl4.github.io/factorio-ide/pages/configure/#settings/cloud) | открывается | вкладка «Облако» | кнопка видна и не disabled |

Публикация остаётся статической: без подключения Google доступны редактор, дерево проекта и панели кода/сетей.

## Автотест модуля (Docker)

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/google-drive-config.test.mjs
```

| Результат |
|---|
| 2/2 pass |

## Ручная приёмка (пользователь)

Сохранение, загрузка, выбор папки и OAuth с тестовым аккаунтом из режима Testing — после публикации. Стартовая точка:

- [Настройки → Облако](https://x0tta6bl4.github.io/factorio-ide/#settings/cloud)

Чеклист сценариев с реальным Google — [0006/media/epic-verification.md](../../0006-task-_-drive-acceptance/media/epic-verification.md) (раздел «Ручная приёмка»).