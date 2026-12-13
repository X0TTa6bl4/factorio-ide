# Проверка 0018/0007 — смена папки Google Диска

Дата: 2026-12-13

## Автоматические проверки

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test test/unit/google-drive-connection.test.mjs test/unit/drive-project-sync.test.mjs test/browser/drive-cloud-settings.test.mjs
```

| Команда | Результат |
|---|---|
| unit `google-drive-connection` | 9/9 pass |
| unit `drive-project-sync` (включая смену папки) | 11/11 pass |
| browser `drive-cloud-settings` | 6/6 pass |
| **Итого** | **26/26 pass** |

## Ручная интеграция

Полная проверка в двух папках тестового аккаунта — в рамках задачи 0006.