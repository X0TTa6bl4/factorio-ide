---
type: task
status: done
priority: medium
created: 2026-12-13
updated: 2026-12-13
parent: ../0000-google-drive-projects.md
---

# Настройка Google Cloud для GitHub Pages

## Цель

Подготовить OAuth и Google Picker для входа с опубликованного редактора под тестовым аккаунтом.

## План

- [x] В проекте Google Cloud включить Google Drive API и Google Picker API. Настроить экран согласия в режиме External / Testing для разрешений текущей реализации и добавить тестовый аккаунт пользователя.
- [x] Создать OAuth-клиент типа Web application и добавить `https://x0tta6bl4.github.io` в Authorized JavaScript origins.
- [x] Создать отдельный браузерный ключ Picker. Ограничить использование нужными API и сайтами `https://x0tta6bl4.github.io/*` и `https://docs.google.com/*`. Зафиксировать OAuth Client ID, номер проекта и способ передачи браузерного ключа для 0009.
- [x] Выполнить настройку в авторизованной сессии с правами на проект.

## Критерии приёмки

- [x] В консоли видны оба включённых API, тестовый пользователь, разрешённый origin и ограничения ключа. OAuth-клиент и App ID относятся к одному проекту.
- [x] Для публикации подготовлены только браузерные параметры. Пароли, OAuth client secret и пользовательские токены исключены из репозитория и отчётов.

## Выполнение и проверка

`work-orchestrator-ru`. Проверить параметры в Google Cloud Console. Изменений кода и прогона тестов приложения в этой задаче не требуется. [Настройка Google Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker) · [Режим Testing](https://support.google.com/cloud/answer/15549945).

## Результат

13.12.2026 в проекте `f-logic-517614` проверены включённые Drive API и Picker API, режим Testing и тестовый пользователь. Сохранены OAuth-клиент `f logic GitHub Pages` и ключ `f logic GitHub Pages Picker`, ограниченный Picker API и двумя указанными сайтами. Номер проекта — `1046847949746`. Биллинг отсутствует. Браузерные параметры для 0009 находятся в [pages/google-drive-config.js](../../../../pages/google-drive-config.js). [Учётные данные](https://console.cloud.google.com/apis/credentials?project=f-logic-517614) · [Аудитория OAuth](https://console.cloud.google.com/auth/audience?project=f-logic-517614).
