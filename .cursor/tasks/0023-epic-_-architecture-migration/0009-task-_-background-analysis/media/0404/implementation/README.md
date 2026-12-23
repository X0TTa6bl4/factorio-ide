# 0404 IMPLEMENTATION — обход test:full и E2E

Контракт: [0404-runner-discovery.md](../../0404-runner-discovery.md).

## Подтверждение GREEN

| Артефакт | Путь |
|---|---|
| JSON | [green.json](./green.json) |
| Журнал обязательной выборки (17/17) | [logs/green-0404.log](./logs/green-0404.log) |
| Журнал RUN-F7–F9 | [../runner-f7-f9-implementation.log](../runner-f7-f9-implementation.log) |

Манифест TESTS review 13: `test_manifest.py check` → **ok**, SHA256=`0005ac3819e703c5159d31060d3e2dbdd3bb712fe24ef4115c9319c879820f79`.

## Изменение продукта

`dev/commands.mjs`: необязательный отсутствующий `test/e2e`, диагностика ENOTDIR/отсутствия обязательных корней, отказ при пустом обязательном составе; без создания пустого каталога и без подавления произвольных ошибок FS.

SHA256 `dev/commands.mjs`: `09c85ad7351d3734a7eddaf2f60dfc6be5b3c1dbf1e654a475465b714d7667a7`.